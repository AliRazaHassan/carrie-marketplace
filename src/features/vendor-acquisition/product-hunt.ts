import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { DEFAULT_WEIGHTS, scoreLead, segmentForScore, type FactorKey } from "./scoring";
import { getSettings } from "@/features/settings/service";

export const productHuntSchema = z.object({
  category: z.string().trim().min(2).max(80),
  keywords: z.string().trim().max(120).optional(),
  targetRetailPriceCents: z.number().int().min(0).optional(),
  targetSupplierPriceCents: z.number().int().min(0).optional(),
  minimumMarginBps: z.number().int().min(0).max(10_000).optional(),
  shippingRegions: z.array(z.string().trim().max(40)).max(20).optional(),
  fulfillmentHours: z.number().int().min(1).max(720).optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
  createLeadsFromMatches: z.boolean().default(false),
});

/**
 * Product-first supplier hunt against existing leads + catalog imports.
 * Does not invent demand; search popularity is never presented as verified sales.
 */
export async function findSuppliersForProduct(actor: Actor | null, input: z.infer<typeof productHuntSchema>) {
  const admin = requireAdmin(actor);
  const data = productHuntSchema.parse(input);
  const settings = await getSettings();
  const needle = `${data.category} ${data.keywords ?? ""}`.toLowerCase();

  const leads = await db.vendorLead.findMany({
    where: {
      OR: [
        { category: { contains: data.category, mode: "insensitive" } },
        { description: { contains: data.keywords || data.category, mode: "insensitive" } },
        { businessName: { contains: data.keywords || data.category, mode: "insensitive" } },
        ...(data.country ? [{ country: data.country }] : []),
      ],
      status: { notIn: ["REJECTED", "DO_NOT_CONTACT"] },
    },
    take: 50,
    orderBy: { score: "desc" },
  });

  const imports = await db.catalogImport.findMany({
    where: { status: { in: ["NEEDS_REVIEW", "APPROVED", "IMPORTED"] } },
    take: 50,
    orderBy: { createdAt: "desc" },
  });

  const catalogHits: { importId: string; leadId: string | null; title: string; costCents?: number; priceCents?: number; estimated: boolean }[] = [];
  for (const imp of imports) {
    const rows = (imp.parsedJson as { title?: string; costCents?: number; suggestedPriceCents?: number }[]) ?? [];
    for (const r of rows) {
      if (!r.title) continue;
      if (!`${r.title}`.toLowerCase().includes(data.keywords?.toLowerCase() || data.category.toLowerCase().split(" ")[0])) continue;
      catalogHits.push({
        importId: imp.id,
        leadId: imp.leadId,
        title: r.title,
        costCents: r.costCents,
        priceCents: r.suggestedPriceCents,
        estimated: r.costCents == null || r.suggestedPriceCents == null,
      });
    }
  }

  const cats = await db.category.findMany({
    where: { isActive: true },
    select: { name: true, _count: { select: { products: { where: { status: "PUBLISHED" } } } } },
  });
  const publishedInCategory = cats.find((c) => c.name.toLowerCase().includes(data.category.toLowerCase()));

  const ranked = leads.map((lead) => {
    const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Partial<Record<FactorKey, number>>) };
    const sc = scoreLead(
      {
        text: `${lead.businessName} ${lead.description ?? ""} ${lead.category ?? ""} ${needle}`,
        leadCategory: data.category,
        leadLocation: lead.location,
        targetCategories: [data.category, ...(settings.recruitmentCategories ?? [])],
        targetLocation: settings.recruitmentTargetLocation,
        marketplaceCategories: cats.map((c) => ({ name: c.name, productCount: c._count.products })),
        https: !!lead.websiteUrl?.startsWith("https"),
        hasTitle: true,
        hasDescription: !!lead.description,
        hasViewport: false,
        ecommerceMarkers: [],
        priceMentions: 0,
        hasEmail: !!lead.contactEmail,
        hasContactPage: !!lead.contactPageUrl,
        hasPhone: !!lead.phone,
        fetched: !!lead.websiteUrl,
        hasPricingEvidence: false,
      },
      weights,
    );
    let marginNote = "Supplier price unknown — margin not estimated.";
    let marginOk: boolean | null = null;
    if (data.targetRetailPriceCents != null && data.targetSupplierPriceCents != null) {
      const marginBps = Math.round(((data.targetRetailPriceCents - data.targetSupplierPriceCents) * 10_000) / data.targetRetailPriceCents);
      marginOk = data.minimumMarginBps != null ? marginBps >= data.minimumMarginBps : null;
      marginNote = `Target margin ${marginBps} bps (inputs are planning estimates, not verified offers).`;
    }
    return {
      leadId: lead.id,
      businessName: lead.businessName,
      status: lead.status,
      score: sc.total,
      segment: segmentForScore(sc.total),
      factors: sc.factors,
      marginNote,
      marginOk,
      offerKind: "ESTIMATE" as const,
    };
  });

  ranked.sort((a, b) => b.score - a.score);

  const createdLeadIds: string[] = [];
  if (data.createLeadsFromMatches && ranked.length === 0) {
    // Create a research placeholder lead for the hunt — not a fake business claim.
    const lead = await db.vendorLead.create({
      data: {
        businessName: `Supplier hunt: ${data.category}`,
        sourceUrl: "/admin/acquisition/product-hunt",
        sourceType: "PRODUCT_HUNT",
        category: data.category,
        country: data.country,
        description: `Admin product-first hunt for keywords “${data.keywords ?? data.category}”. No supplier verified yet.`,
        evidence: [
          {
            field: "product_hunt",
            value: JSON.stringify({
              category: data.category,
              keywords: data.keywords,
              note: "Search popularity is not verified sales.",
              publishedProductsInSimilarCategory: publishedInCategory?._count.products ?? 0,
            }),
            sourceUrl: "/admin/acquisition/product-hunt",
          },
        ] as unknown as Prisma.InputJsonValue,
        score: 0,
        scoreBreakdown: [],
        segment: "TIER_D",
        status: "RESEARCHING",
        createdById: admin.userId,
        activities: {
          create: {
            type: "PRODUCT_HUNT",
            body: "Product-first hunt created a research placeholder (no invented suppliers).",
            createdById: admin.userId,
          },
        },
      },
    });
    createdLeadIds.push(lead.id);
  }

  await audit(db, admin, "acquisition.product_hunt", "VendorLead", "batch", {
    category: data.category,
    matches: ranked.length,
    catalogHits: catalogHits.length,
  });

  return {
    demandEvidence: {
      kind: "CATALOG_COUNT" as const,
      publishedProductsInSimilarCategory: publishedInCategory?._count.products ?? 0,
      note: "Category listing counts are not verified customer demand or sales.",
    },
    candidates: ranked,
    catalogHits,
    createdLeadIds,
    shippingRegions: data.shippingRegions ?? [],
    fulfillmentHours: data.fulfillmentHours ?? null,
  };
}
