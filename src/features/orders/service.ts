import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor, requireOperatingVendor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getPaymentProvider } from "@/lib/payments";
import { appUrl, enqueue } from "@/features/notifications/service";
import { canTransitionVendorOrder, deriveFulfillment, deriveOrderStatus, VENDOR_ORDER_STATUS_LABEL } from "./states";

/** Recomputes headline order status/fulfillment from vendor sub-orders. */
export async function recomputeOrder(tx: Tx, orderId: string) {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { vendorOrders: { select: { status: true, refundedCents: true } } } });
  const status = deriveOrderStatus({ paymentStatus: order.paymentStatus, totalCents: order.totalCents, refundedCents: order.refundedCents, vendorOrders: order.vendorOrders });
  const fulfillmentStatus = deriveFulfillment(order.vendorOrders);
  if (status !== order.status || fulfillmentStatus !== order.fulfillmentStatus) {
    await tx.order.update({ where: { id: orderId }, data: { status, fulfillmentStatus } });
  }
  return { status, fulfillmentStatus };
}

async function releaseOrderStock(tx: Tx, orderId: string, actorId: string | null) {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const it of items) {
    const rows = await tx.$queryRaw<{ stock: number }[]>`
      UPDATE "ProductVariant" SET "stock" = "stock" + ${it.quantity}, "updatedAt" = now() WHERE "id" = ${it.variantId} RETURNING "stock"`;
    await tx.inventoryMovement.create({
      data: { variantId: it.variantId, delta: it.quantity, stockAfter: rows[0]?.stock ?? 0, reason: "ORDER_RELEASED", referenceType: "Order", referenceId: orderId, actorId },
    });
  }
}

/**
 * Cancels an unpaid order and returns its reserved stock. The conditional update makes
 * this safe against a payment webhook arriving at the same moment: exactly one wins.
 */
export async function cancelPendingOrder(orderId: string, reason: string, actor: Pick<Actor, "userId" | "role"> | null, restoreCart = false): Promise<boolean> {
  const provider = (() => {
    try {
      return getPaymentProvider();
    } catch {
      return null;
    }
  })();
  const openPayments = await db.payment.findMany({ where: { orderId, status: "CREATED" } });
  for (const p of openPayments) await provider?.cancelCheckout(p.providerRef).catch(() => undefined);

  return db.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING_PAYMENT", paymentStatus: { in: ["PENDING", "FAILED"] } },
      data: { status: "CANCELLED", paymentStatus: "CANCELLED", cancelledAt: new Date() },
    });
    if (updated.count !== 1) return false;
    await tx.vendorOrder.updateMany({ where: { orderId }, data: { status: "CANCELLED" } });
    await tx.payment.updateMany({ where: { orderId, status: "CREATED" }, data: { status: "EXPIRED" } });
    await releaseOrderStock(tx, orderId, actor?.userId ?? null);
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (restoreCart) {
      const cart = await tx.cart.upsert({ where: { userId: order.customerId }, create: { userId: order.customerId }, update: {} });
      const items = await tx.orderItem.findMany({ where: { orderId } });
      await tx.cartItem.createMany({ data: items.map((i) => ({ cartId: cart.id, variantId: i.variantId, quantity: i.quantity })), skipDuplicates: true });
    }
    await enqueue(tx, { userId: order.customerId, toEmail: order.email, template: "order.cancelled", data: { number: order.number, reason }, dedupeKey: `order.cancelled:${orderId}` });
    await audit(tx, actor, "order.cancel_unpaid", "Order", orderId, { reason });
    return true;
  });
}

export async function customerCancelPendingOrder(actor: Actor | null, orderNumber: string) {
  const user = requireActor(actor);
  const order = await db.order.findUnique({ where: { number: orderNumber } });
  if (!order || order.customerId !== user.userId) throw notFound("Order");
  const ok = await cancelPendingOrder(order.id, "Cancelled by customer before payment", user);
  if (!ok) throw new AppError("CONFLICT", "Only unpaid orders can be cancelled here. For paid orders, request a cancellation or return.");
}

/** Job: cancel unpaid orders whose stock reservation expired. */
export async function releaseExpiredReservations(limit = 50) {
  const expired = await db.order.findMany({
    where: { status: "PENDING_PAYMENT", paymentStatus: { in: ["PENDING", "FAILED"] }, reservationExpiresAt: { lt: new Date() } },
    select: { id: true },
    take: limit,
  });
  let cancelled = 0;
  for (const o of expired) {
    try {
      if (await cancelPendingOrder(o.id, "Payment was not completed in time; reserved items were released.", null)) cancelled++;
    } catch (err) {
      logger.error("reservation_release_failed", { orderId: o.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return { checked: expired.length, cancelled };
}

// ───────────── Vendor fulfillment ─────────────

export const fulfillmentSchema = z
  .object({
    status: z.enum(["PROCESSING", "SHIPPED", "DELIVERED"]),
    carrier: z.string().trim().min(2).max(60).optional(),
    trackingNumber: z.string().trim().min(3).max(80).optional(),
    trackingUrl: z.string().trim().url().max(500).refine((u) => /^https:\/\//.test(u), "Tracking URL must use https").optional().or(z.literal("").transform(() => undefined)),
  })
  .refine((v) => v.status !== "SHIPPED" || (v.carrier && v.trackingNumber), { message: "Carrier and tracking number are required when marking as shipped", path: ["trackingNumber"] });

export async function updateFulfillment(actor: Actor | null, vendorOrderId: string, input: z.infer<typeof fulfillmentSchema>) {
  const v = requireOperatingVendor(actor);
  const data = fulfillmentSchema.parse(input);
  return db.$transaction(async (tx) => {
    const vo = await tx.vendorOrder.findUnique({ where: { id: vendorOrderId }, include: { order: true, vendor: true } });
    if (!vo || vo.vendorId !== v.vendorId) throw notFound("Order");
    if (vo.order.paymentStatus !== "PAID" && vo.order.paymentStatus !== "PARTIALLY_REFUNDED") throw new AppError("CONFLICT", "This order is not paid yet");
    const target = data.status;
    if (vo.status === target && target !== "SHIPPED") return vo;
    if (!canTransitionVendorOrder(vo.status, target)) throw new AppError("CONFLICT", `Cannot move order from ${VENDOR_ORDER_STATUS_LABEL[vo.status]} to ${VENDOR_ORDER_STATUS_LABEL[target]}`);

    const updated = await tx.vendorOrder.updateMany({ where: { id: vo.id, status: vo.status }, data: { status: target } });
    if (updated.count !== 1) throw new AppError("CONFLICT", "Order was updated by someone else. Refresh and try again.");

    if (target === "SHIPPED") {
      await tx.shipment.create({ data: { vendorOrderId: vo.id, carrier: data.carrier!, trackingNumber: data.trackingNumber!, trackingUrl: data.trackingUrl ?? null } });
    }
    if (target === "DELIVERED") {
      await tx.shipment.updateMany({ where: { vendorOrderId: vo.id, deliveredAt: null }, data: { deliveredAt: new Date() } });
    }
    await recomputeOrder(tx, vo.orderId);
    await enqueue(tx, {
      userId: vo.order.customerId,
      toEmail: vo.order.email,
      template: "order.shipment_update",
      data: { number: vo.order.number, store: vo.vendor.name, status: VENDOR_ORDER_STATUS_LABEL[target].toLowerCase(), carrier: data.carrier ?? null, tracking: data.trackingNumber ?? null, url: appUrl(`/account/orders/${vo.order.number}`) },
      dedupeKey: `shipment:${vo.id}:${target}:${data.trackingNumber ?? ""}`,
    });
    await audit(tx, v, "vendor_order.fulfillment", "VendorOrder", vo.id, { from: vo.status, to: target, carrier: data.carrier ?? null });
    return tx.vendorOrder.findUniqueOrThrow({ where: { id: vo.id } });
  });
}

/** Customer-visible order with ownership enforced. */
export async function getCustomerOrder(actor: Actor | null, orderNumber: string) {
  const user = requireActor(actor);
  const order = await db.order.findUnique({
    where: { number: orderNumber },
    include: {
      vendorOrders: { include: { vendor: { select: { name: true, slug: true } }, items: { include: { review: true, product: { select: { slug: true } } } }, shipments: { orderBy: { createdAt: "desc" } }, refunds: { orderBy: { createdAt: "desc" } } } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order || (order.customerId !== user.userId && user.role !== "ADMIN")) throw notFound("Order");
  return order;
}

