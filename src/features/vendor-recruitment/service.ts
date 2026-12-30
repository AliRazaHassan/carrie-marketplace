/**
 * Standalone recruitment helpers (URL research + outreach drafts).
 * Adapted from Carrie marketplace without product/order coupling.
 */
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { aiConfigured, chatCompletion } from "@/lib/ai/openai";
import { audit } from "@/lib/audit";
import { env } from "@/lib/env";
import { getEmailProvider } from "@/lib/email";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { safeFetchText } from "@/lib/net/safe-fetch";
import { getSettings } from "@/features/settings/service";
import { domainOf, extractSignals, type Evidence, type PageSignals } from "./extract";
import { DEFAULT_WEIGHTS, scoreLead, segmentForScore, type FactorKey } from "@/features/vendor-acquisition/scoring";
import { moveLead, patchLead } from "@/features/vendor-acquisition/crm";
import { assertOutreachAllowed, recipientFor } from "@/features/vendor-acquisition/compliance";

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

export type ResearchResult = { url: string; status: "created" | "enriched" | "duplicate" | "failed"; leadId?: string; error?: string };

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
    if (existing && ["DO_NOT_CONTACT", "REJECTED"].includes(existing.status)) {
      results.push({ url, status: "duplicate", leadId: existing.id });
      continue;
    }
    try {
      const page = await safeFetchText(url);
      if (page.status >= 400) throw new AppError("BAD_REQUEST", `Website responded with HTTP ${page.status}`);
      if (!/html/i.test(page.contentType)) throw new AppError("BAD_REQUEST", "URL did not return a web page");
      if (domainOf(page.finalUrl) !== domain) throw new AppError("BAD_REQUEST", "Website redirected to another domain; research the final site independently");
      const s = extractSignals(page.text, page.finalUrl);
      if (s.contactPageUrl && s.contactPageUrl !== page.finalUrl) {
        try {
          const contact = await safeFetchText(s.contactPageUrl);
          if (contact.status < 400 && /html/i.test(contact.contentType) && domainOf(contact.finalUrl) === domain) {
            const details = extractSignals(contact.text, contact.finalUrl);
            s.emails = [...new Set([...s.emails, ...details.emails])];
            s.phones = [...new Set([...s.phones, ...details.phones])];
            s.evidence.push(...details.evidence.filter(e => ["email", "phone"].includes(e.field)));
          }
        } catch { /* Homepage evidence is still useful; contact fetch may fail. */ }
      }
      const observedAt = new Date().toISOString();
      const firstPartyEvidence = s.evidence.map(e => ({ ...e, observedAt, ...(e.field === "email" ? { contactType: /^(info|sales|hello|support|contact|team|orders|office|wholesale)@/i.test(e.value) ? "business_role" : "unverified_individual_or_role" } : {}) }));
      if (existing) {
        const old = Array.isArray(existing.evidence) ? existing.evidence : [];
        const updated = await db.vendorLead.updateMany({ where: { id: existing.id, updatedAt: existing.updatedAt }, data: {
          contactEmail: existing.contactEmail ?? s.emails[0] ?? null,
          contactPageUrl: s.contactPageUrl ?? existing.contactPageUrl,
          phone: existing.phone ?? s.phones[0] ?? null,
          description: s.description?.slice(0, 1000) ?? existing.description,
          evidence: [...old.slice(-80), ...firstPartyEvidence] as Prisma.InputJsonValue,
          lastVerifiedAt: new Date(),
        } });
        if (!updated.count) throw new AppError("CONFLICT", "Lead changed during research, retry");
        await db.outreachActivity.create({ data: { leadId: existing.id, type: "RESEARCHED", body: "First-party website evidence refreshed; contact permission still requires review.", createdById: admin.userId } });
        results.push({ url, status: "enriched", leadId: existing.id });
        continue;
      }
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
          evidence: firstPartyEvidence as unknown as Prisma.InputJsonValue,
          lastVerifiedAt: new Date(),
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
  const { status, ...fields } = data;
  if (status && status !== lead.status && fields.contactEmail !== undefined &&
      (fields.contactEmail?.toLowerCase() ?? null) !== (lead.contactEmail?.toLowerCase() ?? null))
    throw new AppError("CONFLICT", "Save the new contact address before changing stage");
  const moved = status && status !== lead.status ? await moveLead(admin, leadId, { status }) : lead;
  if (!Object.values(fields).some(value => value !== undefined)) return moved;
  return patchLead(admin, leadId, fields);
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

You can continue selling through your existing channels while reaching potential customers through our new marketplace.

Would you like to receive details about the Founding Seller Program?

Best regards,
${marketplace} vendor relations team
https://abundancexchange.com/sell

If you'd prefer not to hear from us again, just reply and let me know.`,
  };
}

export async function generateDraft(actor: Actor | null, leadId: string) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  if (["DO_NOT_CONTACT", "REJECTED"].includes(lead.status)) throw new AppError("FORBIDDEN", "Lead is closed");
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
              'You write short, warm, honest B2B outreach emails. Use ONLY provided facts. Never invent metrics or guarantees. Never promise fees, incentives, benefits, or results. Sign as the marketplace vendor relations team. Include opt-out. Respond as JSON: {"subject": string, "body": string}.',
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
    const recipient = recipientFor(draft.lead, draft.channel);
    if (action === "approve") {
      if (!recipient || ["DO_NOT_CONTACT", "REJECTED"].includes(draft.lead.status)) throw new AppError("FORBIDDEN", "A current recipient and open lead are required");
      if (/\[your name\]|\[company\]|\[insert/i.test(draft.body)) throw new AppError("VALIDATION_FAILED", "Remove placeholders before approval");
    }
    const r = await db.outreachDraft.updateMany({
      where: { id: draftId, status: "DRAFT" },
      data: action === "approve" ? { status: "APPROVED", approvedById: admin.userId, approvedAt: new Date(), approvedRecipient: recipient } : { status: "REJECTED" },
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
  if (draft.channel !== "EMAIL") throw new AppError("INTEGRATION_UNAVAILABLE", "Only email delivery is implemented");
  const recipient = recipientFor(draft.lead, draft.channel);
  if (!recipient || draft.approvedRecipient !== recipient) throw new AppError("CONFLICT", "Recipient changed; create and approve a new draft");
  await assertOutreachAllowed(draft.lead, draft.channel);
  if (draft.generatedBy === "FOLLOW_UP" && await db.outreachActivity.findFirst({ where: { leadId: draft.leadId, type: "REPLY_RECEIVED" } })) throw new AppError("CONFLICT", "Vendor already replied; follow-up stopped");
  if (action === "send") {
    if (!draft.lead.contactEmail) throw new AppError("VALIDATION_FAILED", "This lead has no contact email");
    if (process.env.EMAIL_OUTREACH_ENABLED !== "true") throw new AppError("INTEGRATION_UNAVAILABLE", "Live outreach is disabled until the controlled mailbox test has been verified.");
    const provider = getEmailProvider();
    if (!provider.configured) {
      throw new AppError(
        "INTEGRATION_UNAVAILABLE",
        "No email provider configured. Send manually, then use Mark as sent manually.",
      );
    }
    const claim = await db.$transaction(async tx => {
      // Serialize quota claims globally and per lead; count claims, not only confirmed sends.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('acquisition-email-quota'))::text`;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${draft.leadId}))::text`;
      const start = new Date(); start.setUTCHours(0, 0, 0, 0);
      const attempts = await tx.outreachDraft.count({ where: { channel: "EMAIL", sentAt: { gte: start }, transport: { in: ["SMTP", "RESEND"] } } });
      if (attempts >= env().EMAIL_DAILY_CAP) throw new AppError("RATE_LIMITED", "Daily reviewed email limit reached; try tomorrow.");
      const other = await tx.outreachDraft.findFirst({ where: { leadId: draft.leadId, channel: "EMAIL", status: "APPROVED", sentAt: { not: null } } });
      if (other) throw new AppError("CONFLICT", "An earlier send is in progress or needs delivery reconciliation");
      const sent = await tx.outreachDraft.count({ where: { leadId: draft.leadId, channel: "EMAIL", status: "SENT" } });
      if (sent >= 2 || (sent === 1 && draft.generatedBy !== "FOLLOW_UP"))
        throw new AppError("CONFLICT", "Only one initial message and one reviewed follow-up are allowed");
      return tx.outreachDraft.updateMany({ where: { id: draftId, status: "APPROVED", sentAt: null }, data: { sentAt: new Date(), transport: provider.transport, deliveryStatus: "PENDING" } });
    });
    if (claim.count !== 1) throw new AppError("CONFLICT", "This draft is already being sent");
    try {
      const latest = await db.vendorLead.findUniqueOrThrow({ where: { id: draft.leadId } });
      if (recipientFor(latest, draft.channel) !== recipient) throw new Error("Recipient changed after approval");
      await assertOutreachAllowed(latest, draft.channel);
      if (draft.generatedBy === "FOLLOW_UP" && await db.outreachActivity.findFirst({ where: { leadId: draft.leadId, type: "REPLY_RECEIVED" } })) throw new Error("Vendor already replied; follow-up stopped");
      const accepted = await provider.send({
        to: recipient,
        subject: draft.subject,
        text: draft.body,
        idempotencyKey: `outreach:${draftId}`,
        draftId,
      });
      await db.$transaction(async tx => {
        await tx.outreachDraft.update({ where: { id: draftId }, data: { status: "SENT", providerMessageId: accepted.id, ...(accepted.messageId ? { messageId: accepted.messageId } : {}) } });
        await tx.outreachDraft.updateMany({ where: { id: draftId, deliveryStatus: "PENDING" }, data: { deliveryStatus: "ACCEPTED", deliveryUpdatedAt: new Date() } });
      });
    } catch (err) {
      // Keep claim on ambiguous delivery failures: retries require reconciliation rather than duplicate sends.
      throw new AppError("INTEGRATION_UNAVAILABLE", `Email could not be sent: ${err instanceof Error ? err.message : "unknown"}`);
    }
    await log("SENT", `Provider accepted email to ${recipient}: “${draft.subject}” (delivery not confirmed)`);
  } else {
    const claim = await db.outreachDraft.updateMany({ where: { id: draftId, status: "APPROVED", sentAt: null }, data: { status: "SENT", sentAt: new Date(), transport: "MANUAL", deliveryStatus: "MANUAL_RECORDED", deliveryUpdatedAt: new Date() } });
    if (!claim.count) throw new AppError("CONFLICT", "Draft already sent or its delivery needs reconciliation");
    await log("SENT_MANUALLY", `Admin recorded sending “${draft.subject}” outside the platform`);
  }
  if (["DISCOVERED", "RESEARCHING", "QUALIFIED", "OUTREACH_ELIGIBLE"].includes(draft.lead.status)) {
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${draft.leadId}))::text`;
      const delivered = await tx.outreachDraft.findUniqueOrThrow({ where: { id: draftId } });
      if (["BOUNCED", "COMPLAINED", "FAILED"].includes(delivered.deliveryStatus)) return;
      await tx.vendorLead.updateMany({ where: { id: draft.leadId, contactEmail: {equals: recipient, mode: "insensitive"}, status: { in: ["DISCOVERED", "RESEARCHING", "QUALIFIED", "OUTREACH_ELIGIBLE"] } }, data: { status: "CONTACTED", followUpAt: new Date(Date.now() + 7 * 86400000) } });
    });
  }
  await audit(db, admin, `outreach.${action}`, "OutreachDraft", draftId);
}

export async function createInviteLink(actor: Actor | null, leadId: string) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  if (["DO_NOT_CONTACT", "REJECTED"].includes(lead.status)) throw new AppError("FORBIDDEN", "Lead is closed");
  // Do not mint an unused invite token. Marketplace attribution needs a verified bridge.
  const carrie = process.env.CARRIE_API_URL?.replace(/\/$/, "");
  const url = `${carrie || "https://abundancexchange.com"}/sell`;
  await db.outreachActivity.create({
    data: {
      leadId,
      type: "INVITE_LINK",
      body: "Marketplace seller registration link prepared (attribution is not yet connected)",
      createdById: admin.userId,
    },
  });
  return { url };
}

export function searchDiscoveryStatus() {
  const places = !!process.env.GOOGLE_PLACES_API_KEY?.trim() && process.env.PLACES_PERSISTENCE_APPROVED === "true";
  return {
    available: places,
    reason: places
      ? "Google Places discovery is configured."
      : "Places import requires credentials and source/retention approval. Use URL research, inbound, or referrals.",
  };
}
