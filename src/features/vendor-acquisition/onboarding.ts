import type { OnboardingStepKey, PartnershipModel, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { createInviteLink } from "@/features/vendor-recruitment/service";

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
  if (!["APPROVED", "AGREEMENT_PENDING", "ONBOARDING", "VERIFICATION"].includes(lead.status)) {
    throw new AppError("CONFLICT", "Lead must be approved (or in verification/agreement) before onboarding starts");
  }

  const existing = await db.vendorOnboarding.findUnique({ where: { leadId } });
  if (existing) return { onboarding: existing, inviteUrl: null as string | null };

  const checklist = defaultChecklist();
  if (lead.convertedVendorId) {
    const i = checklist.find((c) => c.key === "ACCOUNT_CREATED");
    if (i) {
      i.done = true;
      i.at = new Date().toISOString();
    }
  }

  const onboarding = await db.$transaction(async (tx) => {
    const row = await tx.vendorOnboarding.create({
      data: {
        leadId,
        vendorId: lead.convertedVendorId,
        partnershipModel: opts.partnershipModel ?? lead.partnershipModel,
        checklistJson: checklist as unknown as Prisma.InputJsonValue,
        currentStep: lead.convertedVendorId ? "BUSINESS_IDENTITY_REVIEWED" : "ACCOUNT_CREATED",
      },
    });
    await tx.vendorLead.update({ where: { id: leadId }, data: { status: "ONBOARDING" } });
    await tx.outreachActivity.create({
      data: { leadId, type: "ONBOARDING_STARTED", body: "Onboarding checklist started", createdById: admin.userId },
    });
    return row;
  });

  let inviteUrl: string | null = null;
  if (opts.createInvite !== false && !lead.convertedVendorId) {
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

export async function updateOnboardingStep(actor: Actor | null, leadId: string, input: z.infer<typeof checklistUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = checklistUpdateSchema.parse(input);
  const row = await db.vendorOnboarding.findUnique({ where: { leadId } });
  if (!row) throw notFound("Onboarding");

  const checklist = (row.checklistJson as ChecklistItem[]) ?? defaultChecklist();
  const item = checklist.find((c) => c.key === data.key);
  if (!item) throw new AppError("VALIDATION_FAILED", "Unknown checklist step");
  item.done = data.done;
  item.at = data.done ? new Date().toISOString() : undefined;
  item.note = data.note;

  const nextIncomplete = ONBOARDING_STEPS.find((s) => !checklist.find((c) => c.key === s.key)?.done);
  const allRequired = ONBOARDING_STEPS.filter((s) => s.requiredForActivation).every((s) => checklist.find((c) => c.key === s.key)?.done);

  if (data.key === "VENDOR_ACTIVATED" && data.done && !allRequired) {
    throw new AppError("CONFLICT", "Cannot activate vendor until all required onboarding checks are complete");
  }

  const updated = await db.vendorOnboarding.update({
    where: { leadId },
    data: {
      checklistJson: checklist as unknown as Prisma.InputJsonValue,
      currentStep: nextIncomplete?.key ?? "VENDOR_ACTIVATED",
      completedAt: allRequired && checklist.find((c) => c.key === "VENDOR_ACTIVATED")?.done ? new Date() : null,
    },
  });

  if (data.key === "VENDOR_ACTIVATED" && data.done) {
    await db.vendorLead.update({ where: { id: leadId }, data: { status: "ACTIVE", operationalReady: true } });
  }

  await db.outreachActivity.create({
    data: {
      leadId,
      type: "ONBOARDING_STEP",
      body: `${data.key} marked ${data.done ? "done" : "incomplete"}`,
      createdById: admin.userId,
    },
  });
  await audit(db, admin, "acquisition.onboarding_step", "VendorOnboarding", updated.id, data);
  return updated;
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
    include: { lead: { select: { id: true, businessName: true, status: true, convertedVendorId: true } } },
  });
}

/** Concierge copy grounded in real marketplace settings — no invented metrics. */
export async function onboardingExplain(actor: Actor | null, topic: string) {
  requireAdmin(actor);
  const settings = await db.marketplaceSettings.findUnique({ where: { id: 1 } });
  const commission = await db.commissionRule.findFirst({ where: { scope: "DEFAULT", isActive: true } });
  const name = settings?.marketplaceName ?? "the marketplace";
  const rate = commission ? `${(commission.rateBps / 100).toFixed(2)}%` : "the configured default rate";
  const map: Record<string, string> = {
    how_it_works: `${name} is a multivendor marketplace: customers checkout once across shops; each vendor fulfills their own items; commissions are snapshotted per order item.`,
    account_setup: `Vendors apply at /sell (or via a personal invite). Admins review applications before the shop can publish products.`,
    products: `Vendors upload products with variants and stock. When product moderation is enabled, listings require admin approval before publish.`,
    commission: `Standard commission is currently ${rate} of item sales (shipping typically accrues to the vendor). Campaign promotions may override this only when commercially approved.`,
    shipping: `Vendors ship their own vendor-orders and add carrier + tracking. Hold period before payouts: ${settings?.payoutHoldDays ?? 7} days.`,
    payouts: `Payouts are requested by vendors and recorded manually by admins after clearance. Minimum payout: ${settings ? (settings.minimumPayoutCents / 100).toFixed(2) : "25.00"} ${settings?.currency ?? "USD"}.`,
    returns: `Return window setting: ${settings?.returnWindowDays ?? 30} days. Refunds require admin approval and reverse ledger entries proportionally.`,
  };
  return { topic, answer: map[topic] ?? map.how_it_works };
}
