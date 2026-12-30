import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { DEFAULT_WEIGHTS, scoreLead, segmentForScore, type FactorKey } from "./scoring";
import { getSettings } from "@/features/settings/service";

export type DiscoverySourceStatus = {
  id: string;
  label: string;
  available: boolean;
  reason?: string;
};

export function discoverySourceStatuses(): DiscoverySourceStatus[] {
  const placesKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  const approved = process.env.PLACES_PERSISTENCE_APPROVED === "true";
  return [
    {
      id: "GOOGLE_PLACES",
      label: "Google Places",
      available: !!placesKey && approved,
      reason: placesKey && !approved ? "Places database import paused pending source and retention approval; use first-party website research." : placesKey
        ? "API key detected; availability and billing must still be verified by running a test search."
        : "GOOGLE_PLACES_API_KEY is not configured. Add it in environment settings to enable Places discovery.",
    },
    {
      id: "WEB_URL",
      label: "Website URL research",
      available: true,
    },
    {
      id: "INBOUND",
      label: "Inbound applications",
      available: true,
    },
    {
      id: "REFERRAL",
      label: "Referrals",
      available: true,
    },
    {
      id: "DIRECTORY",
      label: "Public business directories",
      available: false,
      reason: "No approved directory provider credentials configured.",
    },
    {
      id: "INSTAGRAM",
      label: "Instagram / Facebook",
      available: false,
      reason: "Meta Graph API credentials not configured. Unauthorized scraping is not supported.",
    },
    {
      id: "TIKTOK",
      label: "TikTok",
      available: false,
      reason: "TikTok research API credentials not configured.",
    },
    {
      id: "MARKETPLACE_SELLERS",
      label: "Other marketplace sellers",
      available: false,
      reason: "No licensed marketplace seller data provider configured.",
    },
  ];
}

export const placesSearchSchema = z.object({
  country: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  neighborhood: z.string().trim().max(80).optional(),
  category: z.string().trim().min(2).max(80),
  keywords: z.string().trim().max(120).optional(),
  maxResults: z.number().int().min(1).max(60).default(10),
});

type PlacesCandidate = {
  externalKey: string;
  businessName: string;
  address?: string;
  websiteUri?: string;
  phone?: string;
  mapsUri?: string;
  types?: string[];
};

/**
 * Google Places (New) TextNearby / TextText adapter.
 * Stores only permitted display fields; does not scrape Maps or build prohibited permanent exports.
 */
async function fetchPlacesCandidates(query: z.infer<typeof placesSearchSchema>): Promise<PlacesCandidate[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) throw new AppError("INTEGRATION_UNAVAILABLE", "GOOGLE_PLACES_API_KEY is not configured");

  const textQuery = [query.keywords, query.category, query.neighborhood, query.city, query.region, query.country]
    .filter(Boolean)
    .join(" ");

  const items: PlacesCandidate[] = [];
  const seen = new Set<string>();
  let nextPageToken: string | undefined;
  for (let page = 0; page < Math.ceil(query.maxResults / 20); page++) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.websiteUri,places.nationalPhoneNumber,places.googleMapsUri,places.types,nextPageToken",
      },
      body: JSON.stringify({ textQuery, pageSize: Math.min(20, query.maxResults - items.length), ...(nextPageToken ? { pageToken: nextPageToken } : {}) }),
    });
    if (!res.ok) {
      logger.warn("places_search_failed", { status: res.status });
      throw new AppError("INTEGRATION_UNAVAILABLE", `Google Places request failed (HTTP ${res.status})`);
    }
    const json = (await res.json()) as {
      nextPageToken?: string;
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        websiteUri?: string;
        nationalPhoneNumber?: string;
        googleMapsUri?: string;
        types?: string[];
      }>;
    };
    for (const p of json.places ?? []) {
      const externalKey = p.id ?? p.googleMapsUri ?? `${p.displayName?.text ?? ""}:${p.formattedAddress ?? ""}`;
      if (!externalKey || seen.has(externalKey)) continue;
      seen.add(externalKey);
      items.push({
        externalKey,
        businessName: p.displayName?.text ?? "Unknown business",
        address: p.formattedAddress,
        websiteUri: p.websiteUri,
        phone: p.nationalPhoneNumber,
        mapsUri: p.googleMapsUri,
        types: p.types,
      });
      if (items.length >= query.maxResults) break;
    }
    nextPageToken = json.nextPageToken;
    if (!nextPageToken || items.length >= query.maxResults) break;
  }
  return items;
}

export async function startPlacesDiscovery(actor: Actor | null, input: z.infer<typeof placesSearchSchema>) {
  const admin = requireAdmin(actor);
  const data = placesSearchSchema.parse(input);
  const sources = discoverySourceStatuses();
  const places = sources.find((s) => s.id === "GOOGLE_PLACES");
  if (!places?.available) {
    throw new AppError("INTEGRATION_UNAVAILABLE", places?.reason ?? "Places discovery unavailable");
  }

  const job = await db.discoveryJob.create({
    data: {
      source: "GOOGLE_PLACES",
      status: "RUNNING",
      query: data as unknown as Prisma.InputJsonValue,
      createdById: admin.userId,
      startedAt: new Date(),
      progressJson: { phase: "searching" },
    },
  });

  try {
    const candidates = await fetchPlacesCandidates(data);
    const settings = await getSettings();
    const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Partial<Record<FactorKey, number>>) };
    const cats = (settings.recruitmentCategories ?? []).map((name) => ({ name, productCount: 0 }));

    let created = 0;
    let duplicates = 0;

    for (const c of candidates) {
      let domain: string | null = null;
      if (c.websiteUri) {
        try {
          domain = new URL(c.websiteUri).hostname.replace(/^www\./, "").toLowerCase();
        } catch {
          domain = null;
        }
      }
      const existing = domain
        ? await db.vendorLead.findUnique({ where: { domain } })
        : c.phone ? await db.vendorLead.findFirst({ where: { phone: c.phone, businessName: { equals: c.businessName, mode: "insensitive" } } }) : null;
      if (existing) {
        duplicates += 1;
        await db.discoveryResult.create({
          data: {
            jobId: job.id,
            leadId: existing.id,
            externalKey: c.externalKey,
            businessName: c.businessName,
            payload: { placeId: c.externalKey },
            duplicate: true,
          },
        });
        continue;
      }

      const sc = scoreLead(
        {
          text: `${c.businessName} ${data.category} ${c.types?.join(" ") ?? ""} ${c.address ?? ""}`,
          leadCategory: data.category,
          leadLocation: [data.city, data.region, data.country].filter(Boolean).join(", ") || null,
          targetCategories: settings.recruitmentCategories,
          targetLocation: settings.recruitmentTargetLocation,
          marketplaceCategories: cats,
          https: !!c.websiteUri?.startsWith("https"),
          hasTitle: true,
          hasDescription: false,
          hasViewport: false,
          ecommerceMarkers: [],
          priceMentions: 0,
          hasEmail: false,
          hasContactPage: false,
          hasPhone: !!c.phone,
          fetched: false,
        },
        weights,
      );

      const lead = await db.vendorLead.create({
        data: {
          businessName: c.businessName.slice(0, 120),
          websiteUrl: c.websiteUri,
          domain,
          sourceUrl: c.mapsUri ?? c.websiteUri ?? `places://${c.externalKey}`,
          sourceType: "GOOGLE_PLACES",
          category: data.category,
          location: c.address ?? [data.city, data.region, data.country].filter(Boolean).join(", "),
          country: data.country?.slice(0, 2).toUpperCase(),
          city: data.city,
          phone: c.phone,
          evidence: [
            {
              field: "places_result",
              value: c.businessName,
              sourceUrl: c.mapsUri ?? "https://developers.google.com/maps/documentation/places/web-service",
              snippet: c.address,
            },
          ] as unknown as Prisma.InputJsonValue,
          score: sc.total,
          scoreBreakdown: sc.factors as unknown as Prisma.InputJsonValue,
          segment: segmentForScore(sc.total),
          status: "DISCOVERED",
          createdById: admin.userId,
          activities: {
            create: {
              type: "DISCOVERED",
              body: `Discovered via Google Places query “${data.category}”`,
              createdById: admin.userId,
            },
          },
        },
      });
      created += 1;
      await db.discoveryResult.create({
        data: {
          jobId: job.id,
          leadId: lead.id,
          externalKey: c.externalKey,
          businessName: c.businessName,
          payload: { placeId: c.externalKey },
          duplicate: false,
        },
      });
    }

    const done = await db.discoveryJob.update({
      where: { id: job.id },
      data: {
        status: "COMPLETED",
        finishedAt: new Date(),
        progressJson: { created, duplicates, total: candidates.length, attribution: "Powered by Google" },
      },
    });
    await audit(db, admin, "acquisition.places_discovery", "DiscoveryJob", job.id, { created, duplicates });
    // Avoid unused env import if tree-shaken oddly
    return done;
  } catch (err) {
    const message = err instanceof AppError ? err.message : err instanceof Error ? err.message : "Discovery failed";
    await db.discoveryJob.update({
      where: { id: job.id },
      data: { status: "FAILED", error: message.slice(0, 500), finishedAt: new Date() },
    });
    throw err;
  }
}

export async function listDiscoveryJobs(actor: Actor | null) {
  requireAdmin(actor);
  return db.discoveryJob.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { _count: { select: { results: true } } } });
}

export async function getDiscoveryJob(actor: Actor | null, id: string) {
  requireAdmin(actor);
  const job = await db.discoveryJob.findUnique({ where: { id }, include: { results: { orderBy: { createdAt: "desc" }, take: 100 } } });
  if (!job) throw notFound("Discovery job");
  return job;
}

export async function cancelDiscoveryJob(actor: Actor | null, id: string) {
  const admin = requireAdmin(actor);
  const r = await db.discoveryJob.updateMany({
    where: { id, status: { in: ["QUEUED", "RUNNING", "PAUSED"] } },
    data: { status: "CANCELLED", finishedAt: new Date() },
  });
  if (r.count !== 1) throw new AppError("CONFLICT", "Job cannot be cancelled in its current state");
  await audit(db, admin, "acquisition.discovery_cancel", "DiscoveryJob", id);
}
