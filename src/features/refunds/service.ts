import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor, requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getConfiguredPaymentProvider } from "@/lib/payments";
import { appUrl, enqueue, notifyAdmins } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";
import { recomputeOrder } from "@/features/orders/service";
import { derivePaymentStatusAfterRefund } from "@/features/orders/states";
import { adjustVariantStock } from "@/lib/mysql-sql";
import { computeRefund } from "./calc";

export const refundRequestSchema = z.object({
  vendorOrderId: z.string().min(1),
  items: z
    .array(z.object({ orderItemId: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
    .min(1, "Select at least one item")
    .superRefine((items, ctx) => {
      const ids = items.map((i) => i.orderItemId);
      if (new Set(ids).size !== ids.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Each order item can only appear once in a refund request" });
      }
    }),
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
    await tx.$queryRaw`SELECT id FROM VendorOrder WHERE id = ${data.vendorOrderId} FOR UPDATE`;
    const vo = await loadVendorOrderForRefund(tx, data.vendorOrderId);
    if (vo.order.number !== orderNumber || vo.order.customerId !== user.userId) throw notFound("Order");
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(vo.order.paymentStatus)) throw new AppError("CONFLICT", "Only paid orders can be refunded");
    if (vo.refunds.some((r) => r.status === "REQUESTED" || r.status === "APPROVED")) throw new AppError("CONFLICT", "A request for this shipment is already being reviewed");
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
    await tx.$queryRaw`SELECT id FROM VendorOrder WHERE id = ${data.vendorOrderId} FOR UPDATE`;
    const vo = await loadVendorOrderForRefund(tx, data.vendorOrderId);
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(vo.order.paymentStatus)) throw new AppError("CONFLICT", "Only paid orders can be refunded");
    if (vo.refunds.some((r) => r.status === "REQUESTED" || r.status === "APPROVED")) throw new AppError("CONFLICT", "Resolve the open refund request for this shipment first");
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

  const processingToken = `rf_${refundId}_${Date.now().toString(36)}`;
  const processingExpiresAt = new Date(Date.now() + 15 * 60_000);

  // 1. Claim + persist settlement intent before provider I/O (audit G02).
  const claimed = await db.refund.updateMany({
    where: { id: refundId, status: { in: ["REQUESTED", "FAILED"] } },
    data: {
      status: "APPROVED",
      decidedById: admin.userId,
      decisionNote: data.note ?? null,
      decidedAt: new Date(),
      restock: data.restock ?? undefined,
      failureReason: null,
      processingToken,
      processingExpiresAt,
      providerAttemptedAt: null,
    },
  });
  if (claimed.count !== 1) throw new AppError("CONFLICT", "This refund was already processed or is being processed");
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { order: { include: { payments: true } } } });

  // 2. Re-quote against current state (another refund may have been processed meanwhile).
  const vo = await loadVendorOrderForRefund(db, refund.vendorOrderId!);
  let q;
  try {
    q = quote(vo, refund.items as RefundItems);
  } catch (err) {
    await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", failureReason: err instanceof Error ? err.message : "Invalid refund", processingToken: null, processingExpiresAt: null } });
    throw new AppError("CONFLICT", err instanceof Error ? err.message : "Refund is no longer valid");
  }

  await db.refund.update({
    where: { id: refundId },
    data: {
      settlementPlan: {
        items: q.lines,
        itemsCents: q.itemsCents,
        shippingCents: q.shippingCents,
        taxCents: q.taxCents,
        totalCents: q.totalCents,
        commissionReversalCents: q.commissionReversalCents,
        vendorDebitCents: q.vendorDebitCents,
      } as Prisma.InputJsonValue,
      amountCents: q.totalCents,
      itemsCents: q.itemsCents,
      shippingCents: q.shippingCents,
      taxCents: q.taxCents,
      commissionReversalCents: q.commissionReversalCents,
      vendorDebitCents: q.vendorDebitCents,
    },
  });

  // 3. Move money through the provider (idempotent per refund id).
  const payment = refund.order.payments.find((p) => p.status === "SUCCEEDED");
  if (!payment?.providerPaymentRef && payment?.provider !== "sandbox") {
    await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", failureReason: "No captured payment found for this order", processingToken: null, processingExpiresAt: null } });
    throw new AppError("PAYMENT_ERROR", "No captured payment found for this order");
  }
  let providerRef: string;
  let providerStatus: "succeeded" | "pending" | "failed";
  try {
    await db.refund.update({ where: { id: refundId }, data: { providerAttemptedAt: new Date() } });
    const res = await (await getConfiguredPaymentProvider()).refund({ providerPaymentRef: payment.providerPaymentRef ?? payment.providerRef, amountCents: q.totalCents, idempotencyKey: `refund:${refundId}` });
    providerRef = res.providerRef;
    providerStatus = res.status;
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : "Provider refund failed";
    // A lost response may follow a successful refund. Keep the shipment blocked
    // for review rather than allowing a second request with another idempotency key.
    await db.refund.update({ where: { id: refundId }, data: { status: "APPROVED", failureReason: "Provider outcome unknown. Confirm the refund in Stripe before retrying or releasing this request." } });
    logger.error("refund_provider_failed", { refundId, message });
    throw new AppError("PAYMENT_ERROR", `Refund failed at the payment provider: ${message}`);
  }

  await db.refund.update({ where: { id: refundId }, data: { providerRef } });

  // Pending provider refunds wait for reconcileJobs — do not apply local settlement yet (audit G03).
  if (providerStatus === "pending") {
    logger.info("refund_provider_pending", { refundId, providerRef });
    return db.refund.findUniqueOrThrow({ where: { id: refundId } });
  }
  if (providerStatus === "failed") {
    await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", failureReason: "Provider reported failed refund", processingToken: null, processingExpiresAt: null } });
    throw new AppError("PAYMENT_ERROR", "Refund failed at the payment provider");
  }

  return applyRefundSettlement(refundId, admin, data.note ?? null);
}

/** Applies local accounting once the provider refund has succeeded. Safe to retry. */
export async function applyRefundSettlement(refundId: string, actor: Actor | null, note: string | null = null) {
  const admin = actor ? requireAdmin(actor) : null;
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { order: true } });
  if (refund.status === "PROCESSED") return refund;
  if (refund.status !== "APPROVED") throw new AppError("CONFLICT", "Refund is not awaiting settlement");
  if (!refund.providerRef) throw new AppError("CONFLICT", "Refund has no provider reference yet");

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${refund.orderId} FOR UPDATE`;
    const still = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (still.status === "PROCESSED") return still;
    if (still.status !== "APPROVED") throw new AppError("CONFLICT", "Refund is not awaiting settlement");

    const fresh = await loadVendorOrderForRefund(tx, refund.vendorOrderId!);
    await tx.$queryRaw`SELECT id FROM Vendor WHERE id = ${fresh.vendorId} FOR UPDATE`;
    const q = quote(fresh, refund.items as RefundItems);
    if (q.totalCents !== refund.amountCents) throw new AppError("CONFLICT", "Refund accounting changed. Provider settlement requires review.");
    const connectEligible = !!(await tx.payment.count({ where: { orderId: fresh.orderId, provider: "stripe", status: "SUCCEEDED" } }));
    const now = new Date();
    for (const line of q.lines) {
      const item = fresh.items.find((i) => i.id === line.orderItemId)!;
      await tx.orderItem.update({ where: { id: item.id }, data: { refundedQuantity: { increment: line.quantity } } });
      await tx.vendorLedgerEntry.create({
        data: {
          vendorId: fresh.vendorId,
          type: "REFUND",
          connectEligible,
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
        const stockAfter = (await adjustVariantStock(tx, item.variantId, line.quantity)) ?? 0;
        await tx.inventoryMovement.create({ data: { variantId: item.variantId, delta: line.quantity, stockAfter, reason: "REFUND_RESTOCK", referenceType: "Refund", referenceId: refundId, actorId: admin?.userId ?? refund.decidedById } });
      }
    }
    if (q.shippingCents > 0) {
      await tx.vendorLedgerEntry.create({
        data: { vendorId: fresh.vendorId, type: "REFUND",
          connectEligible, grossCents: -q.shippingCents, commissionCents: 0, netCents: -q.shippingCents, orderId: fresh.orderId, vendorOrderId: fresh.id, refundId, memo: `${fresh.order.number} · shipping refund`, availableAt: now, dedupeKey: `refund:${refundId}:shipping` },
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
      data: {
        status: "PROCESSED",
        amountCents: q.totalCents,
        itemsCents: q.itemsCents,
        shippingCents: q.shippingCents,
        taxCents: q.taxCents,
        commissionReversalCents: q.commissionReversalCents,
        vendorDebitCents: q.vendorDebitCents,
        processingToken: null,
        processingExpiresAt: null,
      },
    });
    await enqueue(tx, { userId: fresh.order.customerId, toEmail: fresh.order.email, template: "refund.update", data: { number: fresh.order.number, amount: q.totalCents, currency: fresh.order.currency, status: "processed", note }, dedupeKey: `refund.processed:${refundId}` });
    await enqueue(tx, { userId: fresh.vendor.ownerId, toEmail: fresh.vendor.owner.email, template: "refund.update", data: { number: fresh.order.number, amount: q.vendorDebitCents, currency: fresh.order.currency, status: "processed (deducted from your earnings)", note: null }, dedupeKey: `refund.processed.vendor:${refundId}` });
    await audit(tx, admin, "refund.process", "Refund", refundId, { amountCents: q.totalCents, providerRef: refund.providerRef, restock: refund.restock });
    return done;
  });
}

/** Job: settle provider-pending APPROVED refunds and release expired failed claims. */
export async function reconcileRefunds(limit = 25) {
  const provider = (await getConfiguredPaymentProvider());
  const pending = await db.refund.findMany({
    where: { status: "APPROVED", providerRef: { not: null } },
    take: limit,
    orderBy: { updatedAt: "asc" },
  });
  let settled = 0;
  let failed = 0;
  for (const r of pending) {
    try {
      const status = provider.getRefundStatus ? await provider.getRefundStatus(r.providerRef!) : "succeeded";
      if (status === "succeeded") {
        await applyRefundSettlement(r.id, null, r.decisionNote);
        settled++;
      } else if (status === "failed") {
        await db.refund.update({ where: { id: r.id }, data: { status: "FAILED", failureReason: "Provider refund failed after approval", processingToken: null, processingExpiresAt: null } });
        failed++;
      }
    } catch (err) {
      logger.error("refund_reconcile_failed", { refundId: r.id, message: err instanceof Error ? err.message : String(err) });
    }
  }

  const expired = await db.refund.updateMany({
    where: {
      status: "APPROVED",
      providerRef: null,
      providerAttemptedAt: null,
      processingExpiresAt: { lt: new Date() },
    },
    data: { status: "FAILED", failureReason: "Refund processing lease expired before provider acceptance", processingToken: null, processingExpiresAt: null },
  });

  return { checked: pending.length, settled, failed, expiredClaims: expired.count };
}

