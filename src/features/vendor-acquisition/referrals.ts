import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { appUrl } from "@/lib/env";

function code() {
  return randomBytes(6).toString("hex");
}

export async function createReferralLink(
  actor: Actor | null,
  opts: { referrerLeadId?: string; referrerVendorRef?: string; incentiveNote?: string } = {},
) {
  const admin = requireAdmin(actor);
  const row = await db.vendorReferral.create({
    data: {
      code: code(),
      referrerLeadId: opts.referrerLeadId,
      referrerVendorRef: opts.referrerVendorRef,
      incentiveNote: opts.incentiveNote ?? "Incentive subject to admin approval — not an automatic payout.",
    },
  });
  void admin;
  return { ...row, url: `${appUrl()}/founding-sellers?ref=${row.code}` };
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

  if (data.action === "reward" && row.status !== "QUALIFIED") {
    throw new AppError("CONFLICT", "Referral must be QUALIFIED before reward");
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
