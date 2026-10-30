import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor, requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getPaymentProvider } from "@/lib/payments";
import { appUrl, enqueue, notifyAdmins } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";
import { recomputeOrder } from "@/features/orders/service";
import { derivePaymentStatusAfterRefund } from "@/features/orders/states";
import { computeRefund, type RefundComputation } from "./calc";

export const refundRequestSchema = z.object({
  vendorOrderId: z.string().min(1),
  items: z.array(z.object({ orderItemId: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1, "Select at least one item").refine((items) => new Set(items.map((i) => i.orderItemId)).size === items.length, "Select each refund item only once"),
  reason: z.string().trim().min(5, "Tell us why (5+ characters)").max(1000),
});

type RefundItems = { orderItemId: string; quantity: number }[];

async function loadVendorOrderForRefund(tx: Tx | typeof db, vendorOrderId: string) {
  const vo = await tx.vendorOrder.findUnique({ where: { id: vendorOrderId }, include: { items: true, order: true, refunds: true, shipments: true, vendor: { include: { owner: true } } } });
  if (!vo) throw notFound("Order");
  return vo;
}

function quote(vo: Awaited<ReturnType<typeof loadVendorOrderForRefund>>, items: RefundItems) {
  const processed = vo.refunds.filter((r) => r.status === "PROCESSED");
  return computeRefund({
    items: vo.items,
    selections: items,
    vendorShippingCents: vo.shippingCents,
    vendorShippingAlreadyRefunded: processed.some((r) => r.shippingCents > 0),
    vendorSubtotalCents: vo.subtotalCents,
    vendorTaxCents: vo.taxCents,
    vendorTaxAlreadyRefundedCents: processed.reduce((s, r) => s + r.taxCents, 0),
  });
}

export async function requestRefund(actor: Actor | null, orderNumber: string, input: z.infer<typeof refundRequestSchema>) {
  const user = requireActor(actor);
  const data = refundRequestSchema.parse(input);
  const settings = await getSettings();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "VendorOrder" WHERE "id" = ${data.vendorOrderId} FOR UPDATE`;
    const vo = await loadVendorOrderForRefund(tx, data.vendorOrderId);
    if (vo.order.number !== orderNumber || vo.order.customerId !== user.userId) throw notFound("Order");
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(vo.order.paymentStatus)) throw new AppError("CONFLICT", "Only paid orders can be refunded");
    if (vo.refunds.some((r) => r.status === "REQUESTED" || r.status === "APPROVED" || r.status === "FAILED")) throw new AppError("CONFLICT", "A request for this shipment is already being reviewed");
    if (vo.status === "DELIVERED") {
      const delivered = vo.shipments.find((s) => s.deliveredAt)?.deliveredAt ?? vo.updatedAt;
      if (Date.now() - delivered.getTime() > settings.returnWindowDays * 86_400_000) throw new AppError("CONFLICT", `The ${settings.returnWindowDays}-day return window has passed`);
    }
    const q = quote(vo, data.items);
    const kind = vo.status === "AWAITING_FULFILLMENT" || vo.status === "PROCESSING" ? "CANCELLATION" : "RETURN";
    const refund = await tx.refund.create({
      data: {
        orderId: vo.orderId,
        vendorOrderId: vo.id,
        kind,
        amountCents: q.totalCents,
        itemsCents: q.itemsCents,
        shippingCents: q.shippingCents,
        taxCents: q.taxCents,
        commissionReversalCents: q.commissionReversalCents,
        vendorDebitCents: q.vendorDebitCents,
        reason: data.reason,
        items: data.items as Prisma.InputJsonValue,
        restock: kind === "CANCELLATION",
        requestedById: user.userId,
      },
    });
    const payload = { number: vo.order.number, amount: q.totalCents, currency: vo.order.currency, url: appUrl(`/admin/refunds?focus=${refund.id}`) };
    await notifyAdmins(tx, "refund.requested", payload, `refund.requested:${refund.id}`);
    await enqueue(tx, { userId: vo.vendor.ownerId, toEmail: vo.vendor.owner.email, template: "refund.requested", data: { ...payload, url: appUrl(`/vendor/orders/${vo.id}`) }, dedupeKey: `refund.requested.vendor:${refund.id}` });
    await audit(tx, user, "refund.request", "Refund", refund.id, { kind, amountCents: q.totalCents });
    return refund;
  });
}

/** Admin-initiated refund (disputes, goodwill, cancellations on the customer's behalf). */
export async function createAdminRefund(actor: Actor | null, input: z.infer<typeof refundRequestSchema> & { restock: boolean }) {
  const admin = requireAdmin(actor);
  const data = refundRequestSchema.parse(input);
  const refund = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "VendorOrder" WHERE "id" = ${data.vendorOrderId} FOR UPDATE`;
    const vo = await loadVendorOrderForRefund(tx, data.vendorOrderId);
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(vo.order.paymentStatus)) throw new AppError("CONFLICT", "Only paid orders can be refunded");
    if (vo.refunds.some((r) => r.status === "REQUESTED" || r.status === "APPROVED" || r.status === "FAILED")) throw new AppError("CONFLICT", "Resolve the open refund request for this shipment first");
    const q = quote(vo, data.items);
    const r = await tx.refund.create({
      data: {
        orderId: vo.orderId,
        vendorOrderId: vo.id,
        kind: "ADMIN",
        amountCents: q.totalCents,
        itemsCents: q.itemsCents,
        shippingCents: q.shippingCents,
        taxCents: q.taxCents,
        commissionReversalCents: q.commissionReversalCents,
        vendorDebitCents: q.vendorDebitCents,
        reason: data.reason,
        items: data.items as Prisma.InputJsonValue,
        restock: input.restock,
        requestedById: admin.userId,
      },
    });
    await audit(tx, admin, "refund.create_admin", "Refund", r.id, { amountCents: q.totalCents });
    return r;
  });
  return decideRefund(actor, refund.id, { decision: "approve", restock: input.restock });
}

export const refundDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(1000).optional(),
  restock: z.boolean().optional(),
});

export async function decideRefund(actor: Actor | null, refundId: string, input: z.infer<typeof refundDecisionSchema>) {
  const admin = requireAdmin(actor);
  const data = refundDecisionSchema.parse(input);

  if (data.decision === "reject") {
    if (!data.note) throw new AppError("VALIDATION_FAILED", "Explain why the refund is rejected");
    return db.$transaction(async (tx) => {
      const r = await tx.refund.updateMany({ where: { id: refundId, status: { in: ["REQUESTED", "FAILED"] } }, data: { status: "REJECTED", decidedById: admin.userId, decisionNote: data.note, decidedAt: new Date() } });
      if (r.count !== 1) throw new AppError("CONFLICT", "This refund was already decided");
      const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { order: true } });
      await enqueue(tx, { userId: refund.order.customerId, toEmail: refund.order.email, template: "refund.update", data: { number: refund.order.number, amount: refund.amountCents, currency: refund.order.currency, status: "rejected", note: data.note }, dedupeKey: `refund.rejected:${refundId}` });
      await audit(tx, admin, "refund.reject", "Refund", refundId, { note: data.note });
      return refund;
    });
  }

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${refundId} FOR UPDATE`;
    const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (!["REQUESTED", "FAILED"].includes(refund.status)) throw new AppError("CONFLICT", "This refund was already processed or is being processed");
    await tx.refund.update({ where: { id: refundId }, data: {
      status: "APPROVED", decidedById: admin.userId, decidedAt: new Date(),
      decisionNote: data.note ?? refund.decisionNote,
      // Once sent to a provider the settlement and restock instructions are immutable.
      restock: refund.settlementPlan ? refund.restock : data.restock ?? refund.restock,
      failureReason: null,
    } });
  });
  return resumeRefund(refundId);
}

/** Claim with a renewable lease. The frozen quote and provider idempotency key survive crashes. */
export async function resumeRefund(refundId: string) {
  const token = randomUUID();
  const refund = await db.$transaction(async (tx) => {
    const seed = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${seed.orderId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${refundId} FOR UPDATE`;
    const r = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { order: { include: { payments: true } } } });
    if (r.status === "PROCESSED") return r;
    if (r.status !== "APPROVED" || (r.processingExpiresAt && r.processingExpiresAt.getTime() > Date.now())) {
      throw new AppError("CONFLICT", "Refund is already being processed");
    }
    const plan = r.settlementPlan ?? quote(await loadVendorOrderForRefund(tx, r.vendorOrderId!), r.items as RefundItems);
    return tx.refund.update({ where: { id: refundId }, data: {
      settlementPlan: plan as Prisma.InputJsonValue,
      processingToken: token, processingExpiresAt: new Date(Date.now() + 120_000),
    }, include: { order: { include: { payments: true } } } });
  });
  if (refund.status === "PROCESSED") return refund;
  const q = refund.settlementPlan as unknown as RefundComputation;
  const admin = refund.decidedById ? { userId: refund.decidedById, role: "ADMIN" as const } : null;
  const payment = refund.order.payments.find((p) => p.status === "SUCCEEDED");
  if (!payment || (!payment.providerPaymentRef && payment.provider !== "sandbox")) {
    await db.refund.updateMany({ where: { id: refundId, processingToken: token }, data: { status: "FAILED", failureReason: "No captured payment found", processingToken: null, processingExpiresAt: null } });
    throw new AppError("PAYMENT_ERROR", "No captured payment found for this order");
  }
  let providerRef: string;
  try {
    const provider = getPaymentProvider();
    if (provider.name !== payment.provider) throw new AppError("INTEGRATION_UNAVAILABLE", "Restore the original payment provider before reconciling this refund");
    // Stripe's idempotency window is finite. An unknown old attempt must be reconciled
    // manually rather than risk sending a second refund after the key expires.
    if (!refund.providerRef && refund.providerAttemptedAt && Date.now() - refund.providerAttemptedAt.getTime() > 23 * 60 * 60_000) {
      throw new AppError("CONFLICT", "Refund needs manual provider reconciliation: original attempt is over 23 hours old");
    }
    await db.refund.updateMany({ where: { id: refundId, processingToken: token, providerAttemptedAt: null }, data: { providerAttemptedAt: new Date() } });
    const res = refund.providerRef
      ? await provider.retrieveRefund(refund.providerRef)
      : await provider.refund({ providerPaymentRef: payment.providerPaymentRef ?? payment.providerRef, amountCents: q.totalCents, idempotencyKey: `refund:${refundId}` });
    providerRef = res.providerRef;
    const stored = await db.refund.updateMany({ where: { id: refundId, processingToken: token }, data: { providerRef } });
    if (stored.count !== 1) throw new AppError("CONFLICT", "Refund processing lease changed; reconciliation will resume it");
    if (res.status !== "succeeded") {
      return db.refund.update({ where: { id: refundId }, data: {
        status: res.status === "failed" ? "FAILED" : "APPROVED",
        failureReason: res.status === "failed" ? "Provider reports refund failed. Review before retrying." : "Provider refund is pending confirmation",
        processingToken: null, processingExpiresAt: res.status === "pending" ? new Date(Date.now() + 60_000) : null,
      } });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : "Provider refund requires reconciliation";
    // A network error does not prove money did not move. Keep approved and retry safely.
    await db.refund.updateMany({ where: { id: refundId, processingToken: token }, data: { failureReason: message, processingToken: null, processingExpiresAt: new Date(Date.now() + 60_000) } });
    logger.error("refund_reconciliation_required", { refundId, message });
    throw new AppError("PAYMENT_ERROR", "Refund is awaiting reconciliation. Do not create another refund for these items.");
  }

  // 4. Apply accounting, inventory and status effects atomically.
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${refund.orderId} FOR UPDATE`;
    const current = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (current.status === "PROCESSED") return current;
    if (current.processingToken !== token) throw new AppError("CONFLICT", "Refund lease changed");
    const fresh = await loadVendorOrderForRefund(tx, refund.vendorOrderId!);
    const now = new Date();
    for (const line of q.lines) {
      const item = fresh.items.find((i) => i.id === line.orderItemId)!;
      await tx.orderItem.update({ where: { id: item.id }, data: { refundedQuantity: { increment: line.quantity } } });
      await tx.vendorLedgerEntry.create({
        data: {
          vendorId: fresh.vendorId,
          type: "REFUND",
          grossCents: -line.amountCents,
          commissionCents: -line.commissionReversalCents,
          netCents: -line.vendorDebitCents,
          orderId: fresh.orderId,
          vendorOrderId: fresh.id,
          orderItemId: item.id,
          refundId,
          memo: `${fresh.order.number} · refund ${item.titleSnapshot} × ${line.quantity}`,
          availableAt: now,
          dedupeKey: `refund:${refundId}:${item.id}`,
        },
      });
      if (refund.restock) {
        const rows = await tx.$queryRaw<{ stock: number }[]>`UPDATE "ProductVariant" SET "stock" = "stock" + ${line.quantity}, "updatedAt" = now() WHERE "id" = ${item.variantId} RETURNING "stock"`;
        await tx.inventoryMovement.create({ data: { variantId: item.variantId, delta: line.quantity, stockAfter: rows[0]?.stock ?? 0, reason: "REFUND_RESTOCK", referenceType: "Refund", referenceId: refundId, actorId: admin?.userId ?? null } });
      }
    }
    if (q.shippingCents > 0) {
      await tx.vendorLedgerEntry.create({
        data: { vendorId: fresh.vendorId, type: "REFUND", grossCents: -q.shippingCents, commissionCents: 0, netCents: -q.shippingCents, orderId: fresh.orderId, vendorOrderId: fresh.id, refundId, memo: `${fresh.order.number} · shipping refund`, availableAt: now, dedupeKey: `refund:${refundId}:shipping` },
      });
    }

    const voRefunded = fresh.refundedCents + q.totalCents;
    const remainingUnits = fresh.items.reduce((s, i) => s + i.quantity - i.refundedQuantity, 0) - q.lines.reduce((s, l) => s + l.quantity, 0);
    const notShipped = fresh.status === "AWAITING_FULFILLMENT" || fresh.status === "PROCESSING";
    const voStatus = remainingUnits === 0 ? (notShipped ? "CANCELLED" : "REFUNDED") : fresh.status;
    await tx.vendorOrder.update({ where: { id: fresh.id }, data: { refundedCents: voRefunded, status: voStatus } });

    const orderRefunded = fresh.order.refundedCents + q.totalCents;
    await tx.order.update({ where: { id: fresh.orderId }, data: { refundedCents: orderRefunded, paymentStatus: derivePaymentStatusAfterRefund(fresh.order.totalCents, orderRefunded) } });
    await recomputeOrder(tx, fresh.orderId);

    const done = await tx.refund.update({
      where: { id: refundId },
      data: { status: "PROCESSED", providerRef, processingToken: null, processingExpiresAt: null, failureReason: null, amountCents: q.totalCents, itemsCents: q.itemsCents, shippingCents: q.shippingCents, taxCents: q.taxCents, commissionReversalCents: q.commissionReversalCents, vendorDebitCents: q.vendorDebitCents },
    });
    await enqueue(tx, { userId: fresh.order.customerId, toEmail: fresh.order.email, template: "refund.update", data: { number: fresh.order.number, amount: q.totalCents, currency: fresh.order.currency, status: "processed", note: refund.decisionNote }, dedupeKey: `refund.processed:${refundId}` });
    await enqueue(tx, { userId: fresh.vendor.ownerId, toEmail: fresh.vendor.owner.email, template: "refund.update", data: { number: fresh.order.number, amount: q.vendorDebitCents, currency: fresh.order.currency, status: "processed (deducted from your earnings)", note: null }, dedupeKey: `refund.processed.vendor:${refundId}` });
    await audit(tx, admin, "refund.process", "Refund", refundId, { amountCents: q.totalCents, providerRef, restock: refund.restock });
    return done;
  });
}


/** Called by scheduled maintenance; unfinished approved refunds are never silently abandoned. */
export async function reconcileRefunds(limit = 25) {
  const due = await db.refund.findMany({
    where: { status: "APPROVED", OR: [{ processingExpiresAt: null }, { processingExpiresAt: { lte: new Date() } }] },
    orderBy: { updatedAt: "asc" }, take: limit, select: { id: true },
  });
  let processed = 0;
  let deferred = 0;
  for (const r of due) {
    try {
      const result = await resumeRefund(r.id);
      if (result.status === "PROCESSED") processed++; else deferred++;
    } catch (err) {
      deferred++;
      logger.warn("refund_reconcile_deferred", { refundId: r.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { checked: due.length, processed, deferred };
}
