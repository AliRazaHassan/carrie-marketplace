import { z } from "zod";

import { db, type DbClient, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin, requireOperatingVendor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { enqueue } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";

const vendorTransaction = <T>(fn: (tx: Tx) => Promise<T>) => db.$transaction(fn, { isolationLevel: "ReadCommitted", timeout: 20000 });


export type VendorBalance = {
  lifetimeGrossCents: number;
  lifetimeCommissionCents: number;
  lifetimeNetCents: number;
  refundsCents: number;
  paidOutCents: number;
  pendingClearanceCents: number;
  reservedForPayoutsCents: number;
  availableCents: number;
};

export async function getVendorBalance(vendorId: string, client: DbClient = db): Promise<VendorBalance> {
  const rows = await client.$queryRaw<
    { gross: bigint | null; commission: bigint | null; net: bigint | null; refunds: bigint | null; paid: bigint | null; pending: bigint | null; cleared: bigint | null }[]
  >`
    SELECT
      SUM(CASE WHEN type IN ('SALE','SHIPPING','REFUND','ADJUSTMENT') THEN grossCents ELSE 0 END) AS gross,
      SUM(commissionCents) AS commission,
      SUM(CASE WHEN type IN ('SALE','SHIPPING','REFUND','ADJUSTMENT') THEN netCents ELSE 0 END) AS net,
      SUM(CASE WHEN type = 'REFUND' THEN -netCents ELSE 0 END) AS refunds,
      SUM(CASE WHEN type IN ('PAYOUT','PAYOUT_REVERSAL') THEN -netCents ELSE 0 END) AS paid,
      SUM(CASE WHEN availableAt > NOW(3) THEN netCents ELSE 0 END) AS pending,
      SUM(CASE WHEN availableAt <= NOW(3) THEN netCents ELSE 0 END) AS cleared
    FROM VendorLedgerEntry WHERE vendorId = ${vendorId}`;
  const row = rows[0];
  const reserved = await client.payout.aggregate({ where: { vendorId, status: { in: ["PENDING", "APPROVED"] } }, _sum: { amountCents: true } });
  const n = (v: bigint | null | undefined) => Number(v ?? 0);
  const connectReserved = await client.connectTransfer.aggregate({ where: { vendorId, status: { in: ["PENDING", "PROCESSING", "REVIEW"] } }, _sum: { amountCents: true } });
  const reservedCents = (reserved._sum.amountCents ?? 0) + (connectReserved._sum.amountCents ?? 0);
  return {
    lifetimeGrossCents: n(row?.gross),
    lifetimeCommissionCents: n(row?.commission),
    lifetimeNetCents: n(row?.net),
    refundsCents: n(row?.refunds),
    paidOutCents: n(row?.paid),
    pendingClearanceCents: n(row?.pending),
    reservedForPayoutsCents: reservedCents,
    availableCents: n(row?.cleared) - reservedCents,
  };
}

async function lockVendor(tx: Tx, vendorId: string) {
  await tx.$queryRaw`SELECT id FROM Vendor WHERE id = ${vendorId} FOR UPDATE`;
}

export const payoutRequestSchema = z.object({ amountCents: z.number().int().positive().max(100_000_000) });

async function createPayoutRecord(tx: Tx, vendorId: string, amountCents: number, requestedById: string, note?: string) {
  await lockVendor(tx, vendorId);
  const settings = await getSettings(tx);
  if (await tx.payout.count({ where: { vendorId, status: { in: ["PENDING", "APPROVED"] } } })) throw new AppError("CONFLICT", "There is already an open payout for this vendor");
  const bal = await getVendorBalance(vendorId, tx);
  if (amountCents > bal.availableCents) throw new AppError("CONFLICT", "Amount exceeds the balance available for payout", { availableCents: bal.availableCents });
  if (amountCents < settings.minimumPayoutCents) throw new AppError("VALIDATION_FAILED", `Minimum payout is ${(settings.minimumPayoutCents / 100).toFixed(2)}`);
  return tx.payout.create({ data: { vendorId, amountCents, currency: settings.currency, requestedById, note } });
}

export async function requestPayout(actor: Actor | null, input: z.infer<typeof payoutRequestSchema>) {
  const v = requireOperatingVendor(actor);
  const { amountCents } = payoutRequestSchema.parse(input);
  return vendorTransaction(async (tx) => {
    const p = await createPayoutRecord(tx, v.vendorId, amountCents, v.userId);
    await audit(tx, v, "payout.request", "Payout", p.id, { amountCents });
    return p;
  });
}

export async function adminCreatePayout(actor: Actor | null, vendorId: string, input: z.infer<typeof payoutRequestSchema> & { note?: string }) {
  const admin = requireAdmin(actor);
  const { amountCents } = payoutRequestSchema.parse(input);
  return vendorTransaction(async (tx) => {
    if (!(await tx.vendor.findUnique({ where: { id: vendorId }, select: { id: true } }))) throw notFound("Vendor");
    const p = await createPayoutRecord(tx, vendorId, amountCents, admin.userId, input.note);
    await audit(tx, admin, "payout.create", "Payout", p.id, { amountCents });
    return p;
  });
}

export const payoutActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), note: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("record_payment"), method: z.enum(["BANK_TRANSFER", "PAYPAL", "CHECK", "OTHER"]), reference: z.string().trim().min(3, "Enter the transfer reference").max(120), note: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("mark_failed"), reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(500) }),
]);

/**
 * Manual payout workflow. "record_payment" records a transfer the administrator made
 * outside the platform — it does NOT move money. The UI labels it accordingly.
 */
export async function actOnPayout(actor: Actor | null, payoutId: string, input: z.infer<typeof payoutActionSchema>) {
  const admin = requireAdmin(actor);
  const data = payoutActionSchema.parse(input);
  return vendorTransaction(async (tx) => {
    const payout = await tx.payout.findUnique({ where: { id: payoutId }, include: { vendor: { include: { owner: true } } } });
    if (!payout) throw notFound("Payout");
    await lockVendor(tx, payout.vendorId);
    const now = new Date();
    const transition = async (from: string[], dataUpdate: Parameters<typeof tx.payout.updateMany>[0]["data"]) => {
      const r = await tx.payout.updateMany({ where: { id: payoutId, status: { in: from as never } }, data: dataUpdate });
      if (r.count !== 1) throw new AppError("CONFLICT", `Payout is ${payout.status.toLowerCase()} and cannot be changed this way`);
    };
    let statusLabel = "";
    if (data.action === "approve") {
      const bal = await getVendorBalance(payout.vendorId, tx);
      // Balance already reserves this payout; ensure the cleared balance still covers it.
      if (bal.availableCents < 0) throw new AppError("CONFLICT", "Vendor balance no longer covers this payout (refunds occurred). Cancel and re-create it.");
      await transition(["PENDING"], { status: "APPROVED", approvedById: admin.userId, approvedAt: now, note: data.note ?? payout.note });
      statusLabel = "approved";
    } else if (data.action === "record_payment") {
      await transition(["APPROVED"], { status: "PAID", paidById: admin.userId, paidAt: now, method: data.method, reference: data.reference, note: data.note ?? payout.note });
      await tx.vendorLedgerEntry.create({
        data: { vendorId: payout.vendorId, type: "PAYOUT", connectEligible: true, grossCents: 0, commissionCents: 0, netCents: -payout.amountCents, payoutId, memo: `Manual payout (${data.method}) ref ${data.reference}`, availableAt: now, dedupeKey: `payout:${payoutId}` },
      });
      statusLabel = "paid (recorded manually)";
    } else if (data.action === "mark_failed") {
      await transition(["PENDING", "APPROVED"], { status: "FAILED", failureReason: data.reason });
      statusLabel = "failed";
    } else {
      await transition(["PENDING", "APPROVED"], { status: "CANCELLED", failureReason: data.reason });
      statusLabel = "cancelled";
    }
    await enqueue(tx, {
      userId: payout.vendor.ownerId,
      toEmail: payout.vendor.owner.email,
      template: "payout.update",
      data: { amount: payout.amountCents, currency: payout.currency, status: statusLabel, reference: data.action === "record_payment" ? data.reference : null },
      dedupeKey: `payout:${payoutId}:${data.action}`,
    });
    await audit(tx, admin, `payout.${data.action}`, "Payout", payoutId, { ...data });
    return tx.payout.findUniqueOrThrow({ where: { id: payoutId } });
  });
}

