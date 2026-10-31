/**
 * Standalone recruitment helpers (URL research + outreach drafts).
 * Adapted from Carrie marketplace without product/order coupling.
 */
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { hashToken, randomToken } from "@/lib/auth/tokens";
import { aiConfigured, chatCompletion } from "@/lib/ai/openai";
import { audit } from "@/lib/audit";
import { getEmailProvider } from "@/lib/email";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { safeFetchText } from "@/lib/net/safe-fetch";
import { appUrl } from "@/lib/env";
import { getSettings } from "@/features/settings/service";
import { domainOf, extractSignals, type Evidence, type PageSignals } from "./extract";
import { DEFAULT_WEIGHTS, scoreLead, segmentForScore, type FactorKey } from "@/features/vendor-acquisition/scoring";
import { assertLeadTransition, normalizeLeadStatus } from "@/features/vendor-acquisition/pipeline";
import { assertOutreachAllowed } from "@/features/vendor-acquisition/compliance";

const httpUrl = z.string().trim().url().max(500).refine((u) => /^https?:\/\//i.test(u), "Use an http(s) URL");

export const researchSchema = z.object({
  urls: z.array(httpUrl).min(1).max(10),
  category: z.string().trim().max(60).optional(),
  location: z.string().trim().max(120).optional(),
});

export const manualLeadSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  websiteUrl: httpUrl.optional().or(z.literal("").transform(() => undefined)),
  sourceUrl: httpUrl,
  category: z.string().trim().max(60).optional(),
  location: z.string().trim().max(120).optional(),
  contactEmail: z.string().trim().email().optional().or(z.literal("").transform(() => undefined)),
  phone: z.string().trim().max(30).optional(),
  description: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

async function scoringContext() {
  const settings = await getSettings();
  const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Partial<Record<FactorKey, number>>) };
  return {
    settings,
    weights,
    marketplaceCategories: (settings.recruitmentCategories ?? []).map((name) => ({ name, productCount: 0 })),
  };
}

function score(
  ctx: Awaited<ReturnType<typeof scoringContext>>,
  s: PageSignals | null,
  lead: {
    category?: string | null;
    location?: string | null;
    email?: string | null;
    phone?: string | null;
    description?: string | null;
    name: string;
    inbound?: boolean;
  },
) {
  return scoreLead(
    {
      text: [s?.title, s?.description, s?.textSample, lead.description, lead.name].filter(Boolean).join(" "),
      leadCategory: lead.category ?? null,
      leadLocation: lead.location ?? null,
      targetCategories: ctx.settings.recruitmentCategories,
      targetLocation: ctx.settings.recruitmentTargetLocation,
      marketplaceCategories: ctx.marketplaceCategories,
      https: s?.https ?? false,
      hasTitle: !!s?.title,
      hasDescription: !!s?.description,
      hasViewport: s?.hasViewport ?? false,
      ecommerceMarkers: s?.ecommerceMarkers ?? [],
      priceMentions: s?.priceMentions ?? 0,
      hasEmail: !!(lead.email ?? s?.emails[0]),
      hasContactPage: !!s?.contactPageUrl,
      hasPhone: !!(lead.phone ?? s?.phones[0]),
      fetched: !!s,
      hasPricingEvidence: (s?.priceMentions ?? 0) > 0,
      websiteSellsOnline: (s?.ecommerceMarkers.length ?? 0) > 0,
      inboundApplication: !!lead.inbound,
    },
    ctx.weights,
  );
}

export type ResearchResult = { url: string; status: "created" | "duplicate" | "failed"; leadId?: string; error?: string };

export async function researchWebsites(actor: Actor | null, input: z.infer<typeof researchSchema>): Promise<ResearchResult[]> {
  const admin = requireAdmin(actor);
  const data = researchSchema.parse(input);
  const ctx = await scoringContext();
  const results: ResearchResult[] = [];
  for (const url of data.urls) {
    let domain: string;
    try {
      domain = domainOf(url);
    } catch {
      results.push({ url, status: "failed", error: "Invalid URL" });
      continue;
    }
    const existing = await db.vendorLead.findUnique({ where: { domain } });
    if (existing) {
      results.push({ url, status: "duplicate", leadId: existing.id });
      continue;
    }
    try {
      const page = await safeFetchText(url);
      if (page.status >= 400) throw new AppError("BAD_REQUEST", `Website responded with HTTP ${page.status}`);
      if (!/html/i.test(page.contentType)) throw new AppError("BAD_REQUEST", "URL did not return a web page");
      const s = extractSignals(page.text, page.finalUrl);
      const name = (s.siteName ?? s.title?.split(/[|\-–—:]/)[0] ?? domain).trim().slice(0, 120) || domain;
      const sc = score(ctx, s, { name, category: data.category, location: data.location, description: s.description });
      const lead = await db.vendorLead.create({
        data: {
          businessName: name,
          websiteUrl: page.finalUrl,
          domain,
          sourceUrl: page.finalUrl,
          sourceType: "WEB_FETCH",
          category: data.category,
          location: data.location,
          contactEmail: s.emails[0] ?? null,
          contactPageUrl: s.contactPageUrl,
          phone: s.phones[0] ?? null,
          description: s.description?.slice(0, 1000) ?? null,
          evidence: s.evidence as unknown as Prisma.InputJsonValue,
          score: sc.total,
          scoreBreakdown: sc.factors as unknown as Prisma.InputJsonValue,
          segment: segmentForScore(sc.total),
          status: "DISCOVERED",
          createdById: admin.userId,
          activities: {
            create: {
              type: "RESEARCHED",
              body: `Fetched ${page.finalUrl}; ${s.evidence.length} evidence items extracted.`,
              createdById: admin.userId,
            },
          },
        },
      });
      results.push({ url, status: "created", leadId: lead.id });
    } catch (err) {
      if (isUniqueViolation(err)) {
        results.push({ url, status: "duplicate" });
        continue;
      }
      const message = err instanceof Error ? err.message.slice(0, 200) : "Fetch failed";
      logger.warn("vendor_research_failed", { url, message });
      results.push({ url, status: "failed", error: message });
    }
  }
  await audit(db, admin, "recruitment.research", "VendorLead", "batch", {
    urls: data.urls.length,
    created: results.filter((r) => r.status === "created").length,
  });
  return results;
}

export async function addManualLead(actor: Actor | null, input: z.infer<typeof manualLeadSchema>) {
  const admin = requireAdmin(actor);
  const data = manualLeadSchema.parse(input);
  const ctx = await scoringContext();
  const domain = data.websiteUrl ? domainOf(data.websiteUrl) : null;
  const sc = score(ctx, null, {
    name: data.businessName,
    category: data.category,
    location: data.location,
    email: data.contactEmail,
    phone: data.phone,
    description: data.description,
  });
  const evidence: Evidence[] = [{ field: "manual_entry", value: `Entered by admin from ${data.sourceUrl}`, sourceUrl: data.sourceUrl }];
  try {
    const lead = await db.vendorLead.create({
      data: {
        ...data,
        domain,
        sourceType: "MANUAL",
        evidence: evidence as unknown as Prisma.InputJsonValue,
        score: sc.total,
        scoreBreakdown: sc.factors as unknown as Prisma.InputJsonValue,
        segment: segmentForScore(sc.total),
        status: "DISCOVERED",
        createdById: admin.userId,
        activities: { create: { type: "CREATED", body: "Lead added manually", createdById: admin.userId } },
      },
    });
    await audit(db, admin, "recruitment.lead_manual", "VendorLead", lead.id);
    return lead;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "A lead for this website already exists");
    throw err;
  }
}

export const leadUpdateSchema = z.object({
  status: z
    .enum([
      "DISCOVERED",
      "RESEARCHING",
      "QUALIFIED",
      "OUTREACH_ELIGIBLE",
      "CONTACTED",
      "REPLIED",
      "INTERESTED",
      "NEGOTIATING",
      "CATALOG_REQUESTED",
      "CATALOG_RECEIVED",
      "VERIFICATION",
      "AGREEMENT_PENDING",
      "APPROVED",
      "ONBOARDING",
      "ACTIVE",
      "REJECTED",
      "DO_NOT_CONTACT",
    ])
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  contactEmail: z.string().trim().email().nullable().optional().or(z.literal("").transform(() => null)),
  followUpAt: z.string().datetime().nullable().optional(),
});

export async function updateLead(actor: Actor | null, leadId: string, input: z.infer<typeof leadUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = leadUpdateSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  if (data.status && data.status !== lead.status) assertLeadTransition(lead.status, data.status);
  const updated = await db.vendorLead.update({
    where: { id: leadId },
    data: {
      ...data,
      followUpAt: data.followUpAt === undefined ? undefined : data.followUpAt ? new Date(data.followUpAt) : null,
    },
  });
  const changes = [
    data.status && data.status !== lead.status
      ? `Status ${normalizeLeadStatus(lead.status)} → ${normalizeLeadStatus(data.status)}`
      : null,
    data.followUpAt ? `Follow-up scheduled for ${data.followUpAt.slice(0, 10)}` : null,
    data.contactEmail !== undefined ? "Contact email updated" : null,
  ].filter(Boolean);
  if (changes.length) {
    await db.outreachActivity.create({
      data: {
        leadId,
        type: data.followUpAt ? "FOLLOW_UP_SCHEDULED" : "UPDATED",
        body: changes.join("; "),
        createdById: admin.userId,
      },
    });
  }
  await audit(db, admin, "recruitment.lead_update", "VendorLead", leadId, data as Prisma.InputJsonValue);
  return updated;
}

export async function logReply(actor: Actor | null, leadId: string, body: string) {
  const { logClassifiedReply } = await import("@/features/vendor-acquisition/crm");
  return logClassifiedReply(actor, leadId, body);
}

function templateDraft(lead: { businessName: string; category: string | null; description: string | null }, marketplace: string) {
  const what = lead.category ? `${lead.category.toLowerCase()} products` : "products";
  return {
    subject: `Selling ${what} on ${marketplace}?`,
    body: `Hi ${lead.businessName} team,

We're launching ${marketplace} and inviting selected businesses to become Founding Sellers.

We're offering eligible early partners free product onboarding and special introductory seller benefits.

You can continue selling through your existing channels while reaching potential customers through our new marketplace.

Would you like to receive details about the Founding Seller Program?

Best regards,
[Your name]
${marketplace}

If you'd prefer not to hear from us again, just reply and let me know.`,
  };
}

export async function generateDraft(actor: Actor | null, leadId: string) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  const settings = await getSettings();
  let draft = templateDraft(lead, settings.marketplaceName);
  let generatedBy = "TEMPLATE";
  if (aiConfigured()) {
    try {
      const res = await chatCompletion({
        messages: [
          {
            role: "system",
            content:
              'You write short, warm, honest B2B outreach emails. Use ONLY provided facts. Never invent metrics or guarantees. Sign as "[Your name]". Include opt-out. Respond as JSON: {"subject": string, "body": string}.',
          },
          {
            role: "user",
            content: JSON.stringify({
              marketplace: settings.marketplaceName,
              business: lead.businessName,
              category: lead.category,
              website: lead.websiteUrl,
              public_description: lead.description,
              location: lead.location,
            }),
          },
        ],
        temperature: 0.5,
        maxTokens: 600,
      });
      const parsed = z
        .object({ subject: z.string().min(5).max(150), body: z.string().min(80).max(4000) })
        .safeParse(JSON.parse((res.content ?? "").replace(/^```json|```$/g, "").trim()));
      if (parsed.success) {
        draft = parsed.data;
        generatedBy = "AI";
      }
    } catch (err) {
      logger.warn("outreach_ai_failed", { message: err instanceof Error ? err.message : String(err) });
    }
  }
  const created = await db.outreachDraft.create({ data: { leadId, subject: draft.subject, body: draft.body, generatedBy } });
  await db.outreachActivity.create({
    data: {
      leadId,
      type: "DRAFTED",
      body: `Draft created (${generatedBy === "AI" ? "AI-generated" : "template"}) — awaiting human review`,
      createdById: admin.userId,
    },
  });
  return created;
}

export const draftUpdateSchema = z.object({ subject: z.string().trim().min(3).max(150), body: z.string().trim().min(20).max(6000) });

export async function updateDraft(actor: Actor | null, draftId: string, input: z.infer<typeof draftUpdateSchema>) {
  requireAdmin(actor);
  const data = draftUpdateSchema.parse(input);
  const r = await db.outreachDraft.updateMany({ where: { id: draftId, status: "DRAFT" }, data });
  if (r.count !== 1) throw new AppError("CONFLICT", "Only unapproved drafts can be edited");
}

export const draftActionSchema = z.object({ action: z.enum(["approve", "reject", "send", "mark_sent_manually"]) });

export async function actOnDraft(actor: Actor | null, draftId: string, input: z.infer<typeof draftActionSchema>) {
  const admin = requireAdmin(actor);
  const { action } = draftActionSchema.parse(input);
  const draft = await db.outreachDraft.findUnique({ where: { id: draftId }, include: { lead: true } });
  if (!draft) throw notFound("Draft");
  const log = (type: string, body: string) =>
    db.outreachActivity.create({ data: { leadId: draft.leadId, type, body, createdById: admin.userId } });

  if (action === "approve" || action === "reject") {
    const r = await db.outreachDraft.updateMany({
      where: { id: draftId, status: "DRAFT" },
      data: action === "approve" ? { status: "APPROVED", approvedById: admin.userId, approvedAt: new Date() } : { status: "REJECTED" },
    });
    if (r.count !== 1) throw new AppError("CONFLICT", "Draft was already reviewed");
    await log(action === "approve" ? "APPROVED" : "DRAFT_REJECTED", `Draft “${draft.subject}” ${action === "approve" ? "approved" : "rejected"}`);
    await audit(db, admin, `outreach.${action}`, "OutreachDraft", draftId);
    return;
  }
  if (draft.status !== "APPROVED") throw new AppError("CONFLICT", "Approve the draft before sending");
  if (draft.lead.status === "DO_NOT_CONTACT" || draft.lead.status === "REJECTED") {
    throw new AppError("FORBIDDEN", "This lead is marked do-not-contact or rejected");
  }
  if (action === "send") {
    await assertOutreachAllowed(draft.lead, draft.channel ?? "EMAIL");
    if (!draft.lead.contactEmail) throw new AppError("VALIDATION_FAILED", "This lead has no contact email");
    const provider = getEmailProvider();
    if (!provider.configured) {
      throw new AppError(
        "INTEGRATION_UNAVAILABLE",
        "No email provider configured. Send manually, then use Mark as sent manually.",
      );
    }
    const claim = await db.outreachDraft.updateMany({
      where: { id: draftId, status: "APPROVED", sentAt: null },
      data: { sentAt: new Date() },
    });
    if (claim.count !== 1) throw new AppError("CONFLICT", "This draft is already being sent");
    try {
      await provider.send({
        to: draft.lead.contactEmail,
        subject: draft.subject,
        text: draft.body,
        idempotencyKey: `outreach:${draftId}`,
      });
    } catch (err) {
      await db.outreachDraft.update({ where: { id: draftId }, data: { sentAt: null } });
      throw new AppError("INTEGRATION_UNAVAILABLE", `Email could not be sent: ${err instanceof Error ? err.message : "unknown"}`);
    }
    await db.outreachDraft.update({ where: { id: draftId }, data: { status: "SENT" } });
    await log("SENT", `Emailed ${draft.lead.contactEmail}: “${draft.subject}”`);
  } else {
    await db.outreachDraft.update({ where: { id: draftId }, data: { status: "SENT", sentAt: new Date() } });
    await log("SENT_MANUALLY", `Admin recorded sending “${draft.subject}” outside the platform`);
  }
  if (["DISCOVERED", "RESEARCHING", "QUALIFIED", "OUTREACH_ELIGIBLE"].includes(draft.lead.status)) {
    await db.vendorLead.update({ where: { id: draft.leadId }, data: { status: "CONTACTED" } });
  }
  await audit(db, admin, `outreach.${action}`, "OutreachDraft", draftId);
}

export async function createInviteLink(actor: Actor | null, leadId: string) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  const token = randomToken(24);
  await db.vendorInvite.create({
    data: {
      tokenHash: hashToken(token),
      email: lead.contactEmail ?? "",
      leadId,
      createdById: admin.userId,
      expiresAt: new Date(Date.now() + 14 * 86_400_000),
    },
  });
  // Carrie marketplace sell URL when bridge configured; otherwise local founding page with invite token.
  const carrie = process.env.CARRIE_API_URL?.replace(/\/$/, "");
  const url = carrie ? `${carrie}/sell?invite=${token}` : `${appUrl()}/founding-sellers?invite=${token}`;
  await db.outreachActivity.create({
    data: {
      leadId,
      type: "INVITE_LINK",
      body: "Personal application / invite link generated (valid 14 days)",
      createdById: admin.userId,
    },
  });
  return { url, token };
}

export function searchDiscoveryStatus() {
  const places = !!process.env.GOOGLE_PLACES_API_KEY?.trim();
  return {
    available: places,
    reason: places
      ? "Google Places discovery is configured."
      : "Set GOOGLE_PLACES_API_KEY, or use URL research / inbound / referrals.",
  };
}
