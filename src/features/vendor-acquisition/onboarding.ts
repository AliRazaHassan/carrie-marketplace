import type { OnboardingStepKey, PartnershipModel, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { createInviteLink } from "@/features/vendor-recruitment/service";
import { getNextRequiredOnboardingStep } from "./onboarding-progress";

export const ONBOARDING_STEPS: { key: OnboardingStepKey; label: string; requiredForActivation: boolean }[] = [
  { key: "ACCOUNT_CREATED", label: "Account created", requiredForActivation: true },
  { key: "EMAIL_VERIFIED", label: "Email verified", requiredForActivation: false },
  { key: "BUSINESS_IDENTITY_REVIEWED", label: "Business identity reviewed", requiredForActivation: true },
  { key: "BUSINESS_INFO_COMPLETED", label: "Required business information completed", requiredForActivation: true },
  { key: "SELLER_AGREEMENT_ACCEPTED", label: "Seller agreement accepted", requiredForActivation: true },
  { key: "PAYOUT_CONFIGURED", label: "Payment/payout account configured", requiredForActivation: true },
  { key: "FULFILLMENT_SETTINGS", label: "Fulfillment settings completed", requiredForActivation: true },
  { key: "RETURN_POLICY_ACCEPTED", label: "Return policy accepted", requiredForActivation: true },
  { key: "CATALOG_IMPORTED", label: "Catalog imported", requiredForActivation: false },
  { key: "PRODUCTS_REVIEWED", label: "Products reviewed", requiredForActivation: true },
  { key: "TEST_ORDER", label: "First test order completed", requiredForActivation: false },
  { key: "VENDOR_ACTIVATED", label: "Vendor activated", requiredForActivation: true },
];

type ChecklistItem = { key: OnboardingStepKey; done: boolean; at?: string; note?: string };

function defaultChecklist(): ChecklistItem[] {
  return ONBOARDING_STEPS.map((s) => ({ key: s.key, done: false }));
}

export async function startOnboarding(
  actor: Actor | null,
  leadId: string,
  opts: { partnershipModel?: PartnershipModel; createInvite?: boolean } = {},
) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  if (!["APPROVED", "ONBOARDING"].includes(lead.status)) {
    throw new AppError("CONFLICT", "Lead must be approved before onboarding starts");
  }

  const existing = await db.vendorOnboarding.findUnique({ where: { leadId } });
  if (existing) return { onboarding: existing, inviteUrl: null as string | null };

  const checklist = defaultChecklist();

  const onboarding = await db.$transaction(async (tx) => {
    const row = await tx.vendorOnboarding.create({
      data: {
        leadId,
        vendorRef: lead.convertedVendorRef,
        partnershipModel: opts.partnershipModel ?? lead.partnershipModel,
        checklistJson: checklist as unknown as Prisma.InputJsonValue,
        currentStep: "ACCOUNT_CREATED",
      },
    });
    const moved = await tx.vendorLead.updateMany({ where: { id: leadId, status: { in: ["APPROVED", "ONBOARDING"] } }, data: { status: "ONBOARDING" } });
    if (!moved.count) throw new AppError("CONFLICT", "Lead is no longer approved");
    await tx.outreachActivity.create({
      data: { leadId, type: "ONBOARDING_STARTED", body: "Onboarding checklist started", createdById: admin.userId },
    });
    return row;
  });

  let inviteUrl: string | null = null;
  if (opts.createInvite !== false && !lead.convertedVendorRef) {
    const invite = await createInviteLink(admin, leadId);
    inviteUrl = invite.url;
  }

  await audit(db, admin, "acquisition.onboarding_start", "VendorOnboarding", onboarding.id);
  return { onboarding, inviteUrl };
}

export const checklistUpdateSchema = z.object({
  key: z.enum([
    "ACCOUNT_CREATED",
    "EMAIL_VERIFIED",
    "BUSINESS_IDENTITY_REVIEWED",
    "BUSINESS_INFO_COMPLETED",
    "SELLER_AGREEMENT_ACCEPTED",
    "PAYOUT_CONFIGURED",
    "FULFILLMENT_SETTINGS",
    "RETURN_POLICY_ACCEPTED",
    "CATALOG_IMPORTED",
    "PRODUCTS_REVIEWED",
    "TEST_ORDER",
    "VENDOR_ACTIVATED",
  ]),
  done: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

export const marketplaceLinkSchema = z.object({
  reference: z.string().trim().min(3).max(150).regex(/^[a-zA-Z0-9_:-]+$/, "Enter the exact marketplace vendor/account ID"),
  evidence: z.string().trim().min(20).max(500),
  confirmed: z.literal(true),
});

/** Human reconciliation only; no claim that a marketplace API has verified this reference. */
export async function linkMarketplaceVendor(actor: Actor | null, leadId: string, input: z.infer<typeof marketplaceLinkSchema>) {
  const admin = requireAdmin(actor);
  const data = marketplaceLinkSchema.parse(input);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('marketplace-ref:' || ${data.reference}))::text`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}))::text`;
    const lead = await tx.vendorLead.findUnique({ where: { id: leadId } });
    const row = await tx.vendorOnboarding.findUnique({ where: { leadId } });
    if (!lead || !row || lead.status !== "ONBOARDING") throw new AppError("CONFLICT", "Start approved onboarding first");
    if (row.marketplaceVerifiedAt && row.vendorRef !== data.reference) throw new AppError("CONFLICT", "Existing verified reference requires an explicit reconciliation review");
    const duplicate = await tx.vendorLead.findFirst({ where: { id: { not: leadId }, convertedVendorRef: data.reference } });
    if (duplicate) throw new AppError("CONFLICT", "This marketplace account is already linked to another lead");
    const checklist = (row.checklistJson as ChecklistItem[]) ?? defaultChecklist();
    const step = checklist.find(c => c.key === "ACCOUNT_CREATED");
    if (step) { step.done = true; step.at = new Date().toISOString(); step.note = "Marketplace account manually reconciled by admin"; }
    const updated = await tx.vendorOnboarding.update({ where: { leadId }, data: {
      vendorRef: data.reference, marketplaceVerifiedAt: new Date(), marketplaceVerifiedById: admin.userId,
      marketplaceVerificationNote: data.evidence, checklistJson: checklist as unknown as Prisma.InputJsonValue,
      currentStep: getNextRequiredOnboardingStep(ONBOARDING_STEPS, checklist, "VENDOR_ACTIVATED"),
    } });
    await tx.vendorLead.update({ where: { id: leadId }, data: { convertedVendorRef: data.reference } });
    await tx.outreachActivity.create({ data: { leadId, type: "MARKETPLACE_LINKED", body: "Admin reconciled marketplace account: " + data.reference, createdById: admin.userId } });
    await audit(tx, admin, "acquisition.marketplace_link", "VendorOnboarding", row.id, { reference: data.reference, evidence: data.evidence });
    return updated;
  });
}

export async function updateOnboardingStep(actor: Actor | null, leadId: string, input: z.infer<typeof checklistUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = checklistUpdateSchema.parse(input);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}))::text`;
    const row = await tx.vendorOnboarding.findUnique({ where: { leadId } });
    if (!row) throw notFound("Onboarding");
    const lead = await tx.vendorLead.findUnique({ where: { id: leadId } });
    if (!lead || !["ONBOARDING", "ACTIVE"].includes(lead.status)) throw new AppError("CONFLICT", "Lead must be in onboarding");
    const checklist = (row.checklistJson as ChecklistItem[]) ?? defaultChecklist();
    const item = checklist.find(c => c.key === data.key);
    if (!item) throw new AppError("VALIDATION_FAILED", "Unknown checklist step");
    if (data.done && ONBOARDING_STEPS.find(s => s.key === data.key)?.requiredForActivation && (!data.note || data.note.length < 10))
      throw new AppError("VALIDATION_FAILED", "Document the evidence for this required onboarding check");
    if (data.done && data.key === "ACCOUNT_CREATED" && !row.marketplaceVerifiedAt)
      throw new AppError("CONFLICT", "Reconcile the marketplace account before confirming this step");
    item.done = data.done; item.at = data.done ? new Date().toISOString() : undefined; item.note = data.note;
    const allRequired = ONBOARDING_STEPS.filter(s => s.requiredForActivation && s.key !== "VENDOR_ACTIVATED").every(s => checklist.find(c => c.key === s.key)?.done);
    if (data.key === "VENDOR_ACTIVATED" && data.done && (!allRequired || !row.vendorRef || !row.marketplaceVerifiedAt || row.vendorRef !== lead.convertedVendorRef))
      throw new AppError("CONFLICT", "Complete required checks and reconcile marketplace activation before marking active");
    // Revoking any requirement revokes the activation checkbox, so it is reviewed again explicitly.
    if (!allRequired) { const active = checklist.find(c => c.key === "VENDOR_ACTIVATED"); if (active) { active.done = false; active.at = undefined; } }
    const activated = allRequired && !!row.marketplaceVerifiedAt && !!checklist.find(c => c.key === "VENDOR_ACTIVATED")?.done;
    const updated = await tx.vendorOnboarding.update({ where: { leadId }, data: {
      checklistJson: checklist as unknown as Prisma.InputJsonValue,
      currentStep: getNextRequiredOnboardingStep(ONBOARDING_STEPS, checklist, "VENDOR_ACTIVATED"),
      completedAt: activated ? row.completedAt ?? new Date() : null,
    } });
    if (activated && data.key === "VENDOR_ACTIVATED" && data.done) {
      await tx.vendorLead.updateMany({ where: { id: leadId, status: { in: ["ONBOARDING", "ACTIVE"] } }, data: { status: "ACTIVE", operationalReady: true } });
    } else if (!activated) {
      await tx.vendorLead.updateMany({ where: { id: leadId, status: "ACTIVE" }, data: { status: "ONBOARDING", operationalReady: false } });
    }
    await tx.outreachActivity.create({ data: { leadId, type: "ONBOARDING_STEP", body: data.key + " marked " + (data.done ? "done" : "incomplete"), createdById: admin.userId } });
    await audit(tx, admin, "acquisition.onboarding_step", "VendorOnboarding", updated.id, data);
    return updated;
  });
}

export async function getOnboarding(actor: Actor | null, leadId: string) {
  requireAdmin(actor);
  const row = await db.vendorOnboarding.findUnique({ where: { leadId }, include: { lead: true } });
  if (!row) throw notFound("Onboarding");
  return row;
}

export async function listOnboardings(actor: Actor | null) {
  requireAdmin(actor);
  return db.vendorOnboarding.findMany({
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { lead: { select: { id: true, businessName: true, status: true, convertedVendorRef: true } } },
  });
}

/** Concierge copy grounded in real marketplace settings — no invented metrics. */
export async function onboardingExplain(actor: Actor | null, topic: string) {
  requireAdmin(actor);
  const settings = await db.appSettings.findUnique({ where: { id: 1 } });
  const name = settings?.marketplaceName ?? "the marketplace";
  const map: Record<string, string> = {
    how_it_works: `${name} is a multivendor marketplace. This acquisition app recruits and onboards sellers; storefront/orders live in Carrie when linked.`,
    account_setup: `Use invite links to send approved leads into Carrie seller apply (/sell) once CARRIE_API_URL is configured.`,
    products: `Catalog CSV imports are reviewed here; publishing into Carrie is an optional later bridge.`,
    commission: `Campaign promotional commissions are configured on each campaign. Carrie marketplace holds the live commission rules.`,
    shipping: `Shipping expectations are agreed during onboarding and recorded on supplier partnerships when using Model B.`,
    payouts: `Payouts are handled in Carrie marketplace after activation. This app tracks onboarding readiness only.`,
    returns: `Return policy acceptance is an onboarding checklist step; Carrie enforces order-level refunds.`,
  };
  return { topic, answer: map[topic] ?? map.how_it_works };
}
