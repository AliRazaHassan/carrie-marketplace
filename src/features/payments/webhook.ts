import type { Prisma } from "@prisma/client";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import type { NormalizedPaymentEvent } from "@/lib/payments";
import { appUrl, enqueue, notifyAdmins } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";
import { recomputeOrder } from "@/features/orders/service";

export type WebhookOutcome =
  | "duplicate"
  | "ignored"
  | "unknown_payment"
  | "paid"
  | "already_paid"
  | "amount_mismatch"
  | "paid_after_cancel"
  | "failed_recorded"
  | "expired_recorded";

/**
 * Applies a verified payment event exactly once. The PaymentEvent insert and all
 * business effects share one transaction: a duplicate delivery hits the unique
 * (provider, eventId) constraint and is acknowledged without side effects; a failure
 * rolls everything back so the provider's retry can succeed later.
 */
export async function processPaymentEvent(provider: string, event: NormalizedPaymentEvent): Promise<WebhookOutcome> {
  try {
    return await db.$transaction(
      async (tx) => {
        const record = await tx.paymentEvent.create({
          data: { provider, eventId: event.eventId, type: event.rawType, payload: JSON.parse(JSON.stringify(event.raw ?? {})) as Prisma.InputJsonValue },
        });
        const outcome = await apply(tx, provider, event);
        await tx.paymentEvent.update({ where: { id: record.id }, data: { outcome, processedAt: new Date() } });
        return outcome;
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    if (isUniqueViolation(err)) return "duplicate";
    throw err;
  }
}

async function apply(tx: Tx, provider: string, e: NormalizedPaymentEvent): Promise<WebhookOutcome> {
  if (e.type === "ignored" || !e.providerRef) return "ignored";
  const payment = await tx.payment.findUnique({ where: { provider_providerRef: { provider, providerRef: e.providerRef } } });
  if (!payment) {
    logger.warn("webhook_unknown_payment", { provider, providerRef: e.providerRef, eventId: e.eventId });
    return "unknown_payment";
  }
  // Row lock serializes concurrent events for the same order.
  await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${payment.orderId} FOR UPDATE`;
  const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: { vendorOrders: { include: { vendor: { include: { owner: true } }, items: true } } } });

  if (e.type === "checkout.expired") {
    if (payment.status === "CREATED") await tx.payment.update({ where: { id: payment.id }, data: { status: "EXPIRED" } });
    return "expired_recorded";
  }

  if (e.type === "payment.failed") {
    // Do not downgrade a succeeded payment from a late/reordered failure event (audit G05).
    if (payment.status === "SUCCEEDED") {
      logger.warn("webhook_ignored_stale_payment_failed", { paymentId: payment.id, status: payment.status, eventId: e.eventId });
      return "ignored";
    }
    await tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureReason: e.failureReason?.slice(0, 300) ?? "Payment failed" } });
    if (order.paymentStatus === "PENDING") {
      await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "FAILED" } });
      await enqueue(tx, {
        userId: order.customerId,
        toEmail: order.email,
        template: "order.payment_failed",
        data: { number: order.number, reason: e.failureReason, expires: order.reservationExpiresAt.toUTCString(), url: appUrl(`/account/orders/${order.number}`) },
        dedupeKey: `order.payment_failed:${payment.id}`,
      });
    }
    await audit(tx, null, "payment.failed", "Order", order.id, { paymentId: payment.id, reason: e.failureReason });
    return "failed_recorded";
  }

  // checkout.completed
  await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCEEDED", providerPaymentRef: e.providerPaymentRef } });

  if (order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_REFUNDED" || order.paymentStatus === "REFUNDED") {
    const otherSucceeded = await tx.payment.count({ where: { orderId: order.id, status: "SUCCEEDED", NOT: { id: payment.id } } });
    if (otherSucceeded > 0) {
      await flag(tx, order.id, order.number, `Duplicate successful payment ${payment.id} received for an already-paid order. Refund the duplicate charge.`);
    }
    return "already_paid";
  }

  if (e.amountCents !== payment.amountCents || e.amountCents !== order.totalCents || (e.currency && e.currency.toUpperCase() !== order.currency)) {
    await flag(tx, order.id, order.number, `Payment amount mismatch: received ${e.amountCents} ${e.currency}, expected ${order.totalCents} ${order.currency}. Order NOT marked paid.`);
    return "amount_mismatch";
  }

  if (order.status === "CANCELLED") {
    await flag(tx, order.id, order.number, `Payment captured after the order was cancelled (reservation expired). Stock was released — refund the customer or re-create the order.`);
    return "paid_after_cancel";
  }

  const now = new Date();
  const updated = await tx.order.updateMany({
    where: { id: order.id, paymentStatus: { in: ["PENDING", "FAILED"] }, status: "PENDING_PAYMENT" },
    data: { paymentStatus: "PAID", status: "PAID", paidAt: now },
  });
  if (updated.count !== 1) return "already_paid";
  await tx.vendorOrder.updateMany({ where: { orderId: order.id, status: "AWAITING_PAYMENT" }, data: { status: "AWAITING_FULFILLMENT" } });

  const settings = await getSettings(tx);
  const availableAt = new Date(now.getTime() + settings.payoutHoldDays * 86_400_000);
  for (const vo of order.vendorOrders) {
    for (const it of vo.items) {
      await tx.vendorLedgerEntry.create({
        data: {
          vendorId: vo.vendorId,
          type: "SALE",
          connectEligible: provider === "stripe",
          grossCents: it.lineTotalCents,
          commissionCents: it.commissionCents,
          netCents: it.vendorEarningsCents,
          orderId: order.id,
          vendorOrderId: vo.id,
          orderItemId: it.id,
          memo: `${order.number} · ${it.titleSnapshot} (${it.variantSnapshot}) × ${it.quantity}`,
          availableAt,
          dedupeKey: `sale:${it.id}`,
        },
      });
    }
    if (vo.shippingCents > 0) {
      await tx.vendorLedgerEntry.create({
        data: { vendorId: vo.vendorId, type: "SHIPPING", connectEligible: provider === "stripe", grossCents: vo.shippingCents, commissionCents: 0, netCents: vo.shippingCents, orderId: order.id, vendorOrderId: vo.id, memo: `${order.number} · shipping`, availableAt, dedupeKey: `ship:${vo.id}` },
      });
    }
    await enqueue(tx, {
      userId: vo.vendor.ownerId,
      toEmail: vo.vendor.owner.email,
      template: "vendor.order_assigned",
      data: { number: order.number, items: vo.items.reduce((s, i) => s + i.quantity, 0), url: appUrl(`/vendor/orders/${vo.id}`) },
      dedupeKey: `vendor.order_assigned:${vo.id}`,
    });
  }
  await recomputeOrder(tx, order.id);
  await enqueue(tx, {
    userId: order.customerId,
    toEmail: order.email,
    template: "order.confirmed",
    data: { number: order.number, total: order.totalCents, currency: order.currency, url: appUrl(`/account/orders/${order.number}`) },
    dedupeKey: `order.confirmed:${order.id}`,
  });
  await audit(tx, null, "payment.succeeded", "Order", order.id, { paymentId: payment.id, provider, amountCents: e.amountCents });
  return "paid";
}

async function flag(tx: Tx, orderId: string, number: string, reason: string) {
  await tx.order.update({ where: { id: orderId }, data: { needsReview: true, reviewReason: reason } });
  await notifyAdmins(tx, "admin.alert", { title: `Order ${number} needs review`, message: reason }, `order.review:${orderId}:${reason.slice(0, 40)}`);
  await audit(tx, null, "order.flagged", "Order", orderId, { reason });
  logger.warn("order_flagged", { orderId, reason });
}

