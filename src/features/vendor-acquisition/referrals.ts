import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin, requireVendorAccount } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { appUrl } from "@/features/notifications/service";

function code() {
  return randomBytes(6).toString("hex");
}

export async function createReferralLink(
  actor: Actor | null,
  opts: { referrerLeadId?: string; referrerVendorId?: string; incentiveNote?: string } = {},
) {
  const adminOrVendor = actor;
  if (!adminOrVendor) throw new AppError("UNAUTHENTICATED", "Sign in required");
  let referrerVendorId = opts.referrerVendorId;
  const referrerLeadId = opts.referrerLeadId;
  if (adminOrVendor.role === "VENDOR") {
    referrerVendorId = requireVendorAccount(adminOrVendor).vendorId;
  } else if (adminOrVendor.role === "ADMIN") {
    requireAdmin(adminOrVendor);
  } else {
    throw new AppError("FORBIDDEN", "Only vendors or admins can create referral links");
  }

  const row = await db.vendorReferral.create({
    data: {
      code: code(),
      referrerLeadId,
      referrerVendorId,
      incentiveNote: opts.incentiveNote ?? "Incentive subject to admin approval — not an automatic payout.",
    },
  });
  return { ...row, url: appUrl(`/founding-sellers?ref=${row.code}`) };
}

export async function listReferrals(actor: Actor | null) {
  requireAdmin(actor);
  return db.vendorReferral.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      referrerLead: { select: { id: true, businessName: true } },
      referredLead: { select: { id: true, businessName: true, status: true } },
    },
  });
}

export const referralDecisionSchema = z.object({
  action: z.enum(["qualify", "reward", "reject", "fraud_hold"]),
  note: z.string().trim().max(500).optional(),
});

export async function decideReferral(actor: Actor | null, id: string, input: z.infer<typeof referralDecisionSchema>) {
  const admin = requireAdmin(actor);
  const data = referralDecisionSchema.parse(input);
  const row = await db.vendorReferral.findUnique({ where: { id } });
  if (!row) throw notFound("Referral");

  const status =
    data.action === "qualify"
      ? "QUALIFIED"
      : data.action === "reward"
        ? "REWARDED"
        : data.action === "reject"
          ? "REJECTED"
          : "FRAUD_HOLD";

  if (data.action === "reward") {
    // Never auto-pay; reward is a status flag for manual fulfillment of approved non-cash or approved terms.
    if (row.status !== "QUALIFIED") throw new AppError("CONFLICT", "Referral must be QUALIFIED before reward");
  }

  const updated = await db.vendorReferral.update({
    where: { id },
    data: {
      status,
      approvedById: admin.userId,
      approvedAt: new Date(),
      incentiveNote: data.note ?? row.incentiveNote,
    },
  });
  await audit(db, admin, "acquisition.referral_decision", "VendorReferral", id, data);
  return updated;
}
