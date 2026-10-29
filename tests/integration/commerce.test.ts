import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { setPaymentProviderForTests } from "@/lib/payments";
import { SandboxPaymentProvider } from "@/lib/payments/sandbox";
import { addToCart, getCartView, updateCartItem } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { getCustomerOrder, releaseExpiredReservations, updateFulfillment } from "@/features/orders/service";
import { decideRefund, requestRefund } from "@/features/refunds/service";
import { actOnPayout, getVendorBalance, requestPayout } from "@/features/payouts/service";
import { deliverPending } from "@/features/notifications/service";
import { createReview } from "@/features/reviews/service";
import { setVendorCommissionOverride } from "@/features/vendors/service";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";
import { sandboxWebhook } from "../fixtures/payments";

const address = { fullName: "Ada Buyer", line1: "1 Main St", city: "Springfield", region: "IL", postalCode: "62701", country: "US" };
const key = () => `idem-${randomUUID()}`;

async function scenario() {
  const admin = actorOf(await makeUser("ADMIN"));
  const cat = await makeCategory();
  const a = await makeVendor("ACTIVE", "Alpha Goods");
  const b = await makeVendor("ACTIVE", "Beta Crafts");
  const pa = await makeProduct(a.vendor.id, cat.id, [{ priceCents: 2000, stock: 10 }]);
  const pb = await makeProduct(b.vendor.id, cat.id, [{ priceCents: 3333, stock: 5, salePriceCents: 2999 }]);
  const customerUser = await makeUser("CUSTOMER");
  const customer = actorOf(customerUser);
  return { admin, cat, a, b, pa, pb, customer };
}

beforeEach(resetDb);
afterEach(() => setPaymentProviderForTests(null));

describe("UC-07/08 multi-vendor checkout and payment confirmation", () => {
  it("creates one order with vendor sub-orders, server-side totals, reserved stock and exactly-once payment", async () => {
    const s = await scenario();
    await setVendorCommissionOverride(s.admin, s.b.vendor.id, 1500, "launch partner");
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 3 });
    await addToCart({ userId: s.customer.userId }, { variantId: s.pb.variants[0].id, quantity: 2 });
    const cart = await getCartView({ userId: s.customer.userId });
    expect(cart.groups).toHaveLength(2);
    expect(cart.subtotalCents).toBe(6000 + 5998);

    const idem = key();
    const res = await createCheckout(s.customer, { idempotencyKey: idem, address });
    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { vendorOrders: { include: { items: true } } } });
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.subtotalCents).toBe(11998);
    expect(order.shippingCents).toBe(1000); // flat 5.00 per vendor, both under threshold
    expect(order.totalCents).toBe(12998);
    const voA = order.vendorOrders.find((v) => v.vendorId === s.a.vendor.id)!;
    const voB = order.vendorOrders.find((v) => v.vendorId === s.b.vendor.id)!;
    expect(voA.commissionCents).toBe(600); // default 10%
    expect(voB.commissionCents).toBe(900); // override 15% of 5998 = 899.7 → 900
    expect(voB.items[0].unitPriceCents).toBe(2999); // sale price, from DB
    expect(voA.vendorEarningsCents).toBe(6000 - 600 + 500);

    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.pa.variants[0].id } })).stock).toBe(7);
    expect((await getCartView({ userId: s.customer.userId })).itemCount).toBe(0);

    // Double-click / retry with same idempotency key returns the same order
    const again = await createCheckout(s.customer, { idempotencyKey: idem, address });
    expect(again.orderId).toBe(res.orderId);
    expect(again.reused).toBe(true);
    expect(await db.order.count()).toBe(1);

    // Vendors see nothing payable before payment
    await expect(updateFulfillment(s.a.actor, voA.id, { status: "PROCESSING" })).rejects.toMatchObject({ code: "CONFLICT" });

    const first = await sandboxWebhook(order.id, "checkout.session.completed", { eventId: "evt_same" });
    expect(first.outcome).toBe("paid");
    const dup = await sandboxWebhook(order.id, "checkout.session.completed", { eventId: "evt_same" });
    expect(dup.outcome).toBe("duplicate");
    const paid = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { vendorOrders: true } });
    expect(paid.status).toBe("PAID");
    expect(paid.vendorOrders.every((v) => v.status === "AWAITING_FULFILLMENT")).toBe(true);

    // UC-10 ledger: one SALE per item + SHIPPING per vendor, exactly once
    const ledgerA = await db.vendorLedgerEntry.findMany({ where: { vendorId: s.a.vendor.id } });
    expect(ledgerA.map((e) => e.type).sort()).toEqual(["SALE", "SHIPPING"]);
    expect(ledgerA.reduce((x, e) => x + e.netCents, 0)).toBe(voA.vendorEarningsCents);
    expect(ledgerA.reduce((x, e) => x + e.commissionCents, 0)).toBe(600);
    expect(await db.notification.count({ where: { template: "order.confirmed" } })).toBe(1);
    expect(await db.notification.count({ where: { template: "vendor.order_assigned" } })).toBe(2);

    // UC-09: each vendor sees and updates only its own sub-order
    await expect(updateFulfillment(s.b.actor, voA.id, { status: "PROCESSING" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateFulfillment(s.a.actor, voA.id, { status: "SHIPPED" })).rejects.toThrow(/Carrier and tracking/);
    await updateFulfillment(s.a.actor, voA.id, { status: "SHIPPED", carrier: "USPS", trackingNumber: "9400100000000000000000" });
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PARTIALLY_FULFILLED");
    await updateFulfillment(s.b.actor, voB.id, { status: "SHIPPED", carrier: "UPS", trackingNumber: "1Z999AA10123456784" });
    await updateFulfillment(s.a.actor, voA.id, { status: "DELIVERED" });
    await updateFulfillment(s.b.actor, voB.id, { status: "DELIVERED" });
    const delivered = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(delivered.status).toBe("DELIVERED");
    expect(delivered.fulfillmentStatus).toBe("DELIVERED");

    // Verified purchase review, once
    await createReview(s.customer, { orderItemId: voA.items[0].id, rating: 5, title: "Lovely", body: "Arrived quickly and looks great." });
    await expect(createReview(s.customer, { orderItemId: voA.items[0].id, rating: 4, title: "Again", body: "Trying to review twice." })).rejects.toMatchObject({ code: "CONFLICT" });

    // Customers cannot see each other's orders
    const stranger = actorOf(await makeUser("CUSTOMER"));
    await expect(getCustomerOrder(stranger, order.number)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createReview(stranger, { orderItemId: voB.items[0].id, rating: 1, title: "Fake", body: "I never bought this item." })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses to mark paid on amount mismatch and flags for review", async () => {
    const s = await scenario();
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 1 });
    const res = await createCheckout(s.customer, { idempotencyKey: key(), address });
    expect((await sandboxWebhook(res.orderId, "checkout.session.completed", { amountCents: 1 })).outcome).toBe("amount_mismatch");
    const o = await db.order.findUniqueOrThrow({ where: { id: res.orderId } });
    expect(o.paymentStatus).toBe("PENDING");
    expect(o.needsReview).toBe(true);
    expect(await db.vendorLedgerEntry.count()).toBe(0);
  });

  it("records payment failures and releases stock when the reservation expires", async () => {
    const s = await scenario();
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 4 });
    const res = await createCheckout(s.customer, { idempotencyKey: key(), address });
    expect((await sandboxWebhook(res.orderId, "payment.failed")).outcome).toBe("failed_recorded");
    expect((await db.order.findUniqueOrThrow({ where: { id: res.orderId } })).paymentStatus).toBe("FAILED");
    expect(await db.notification.count({ where: { template: "order.payment_failed" } })).toBe(1);

    await db.order.update({ where: { id: res.orderId }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    expect((await releaseExpiredReservations()).cancelled).toBe(1);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.pa.variants[0].id } })).stock).toBe(10);
    expect(await db.inventoryMovement.count({ where: { reason: "ORDER_RELEASED" } })).toBe(1);

    // A late successful payment for the cancelled order is flagged, not silently accepted
    expect((await sandboxWebhook(res.orderId, "checkout.session.completed")).outcome).toBe("paid_after_cancel");
    expect((await db.order.findUniqueOrThrow({ where: { id: res.orderId } })).needsReview).toBe(true);
  });

  it("cancels the order and releases stock when the payment provider is down", async () => {
    const s = await scenario();
    setPaymentProviderForTests(Object.assign(new SandboxPaymentProvider(), { createCheckout: async () => { throw new Error("gateway timeout"); } }));
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 2 });
    await expect(createCheckout(s.customer, { idempotencyKey: key(), address })).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    const o = await db.order.findFirstOrThrow();
    expect(o.status).toBe("CANCELLED");
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.pa.variants[0].id } })).stock).toBe(10);
  });

  it("never oversells under concurrent checkouts", async () => {
    const s = await scenario();
    const last = await makeProduct(s.a.vendor.id, s.cat.id, [{ priceCents: 1500, stock: 1 }]);
    const buyers = await Promise.all([1, 2, 3, 4].map(async () => actorOf(await makeUser("CUSTOMER"))));
    for (const b of buyers) await addToCart({ userId: b.userId }, { variantId: last.variants[0].id, quantity: 1 });
    const results = await Promise.allSettled(buyers.map((b) => createCheckout(b, { idempotencyKey: key(), address })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(failures.every((f) => f.reason.code === "OUT_OF_STOCK")).toBe(true);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: last.variants[0].id } })).stock).toBe(0);
  });

  it("validates cart quantities against stock and blocks unavailable products", async () => {
    const s = await scenario();
    await expect(addToCart({ userId: s.customer.userId }, { variantId: s.pb.variants[0].id, quantity: 6 })).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    const view = await addToCart({ userId: s.customer.userId }, { variantId: s.pb.variants[0].id, quantity: 2 });
    await expect(updateCartItem({ userId: s.customer.userId }, view.groups[0].lines[0].id, { quantity: 50 })).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    const other = actorOf(await makeUser("CUSTOMER"));
    await expect(updateCartItem({ userId: other.userId }, view.groups[0].lines[0].id, { quantity: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await db.product.update({ where: { id: s.pb.id }, data: { status: "ARCHIVED" } });
    expect((await getCartView({ userId: s.customer.userId })).hasIssues).toBe(true);
    await expect(createCheckout(s.customer, { idempotencyKey: key(), address })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("UC-11/12 refunds, commission reversal and payouts", () => {
  it("applies refunds to order, inventory, commission ledger and payout eligibility", async () => {
    const s = await scenario();
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 3 });
    await addToCart({ userId: s.customer.userId }, { variantId: s.pb.variants[0].id, quantity: 1 });
    const res = await createCheckout(s.customer, { idempotencyKey: key(), address });
    await sandboxWebhook(res.orderId, "checkout.session.completed");
    const order = await db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { vendorOrders: { include: { items: true } } } });
    const voA = order.vendorOrders.find((v) => v.vendorId === s.a.vendor.id)!;
    const voB = order.vendorOrders.find((v) => v.vendorId === s.b.vendor.id)!;

    const before = await getVendorBalance(s.a.vendor.id);
    expect(before.availableCents).toBe(6000 - 600 + 500);

    // Partial cancellation of 1 of 3 units before shipping
    const refund = await requestRefund(s.customer, order.number, { vendorOrderId: voA.id, items: [{ orderItemId: voA.items[0].id, quantity: 1 }], reason: "Ordered one too many" });
    expect(refund.kind).toBe("CANCELLATION");
    expect(refund.amountCents).toBe(2000);
    await expect(requestRefund(s.customer, order.number, { vendorOrderId: voA.id, items: [{ orderItemId: voA.items[0].id, quantity: 1 }], reason: "Duplicate request" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(decideRefund(s.a.actor, refund.id, { decision: "approve" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await decideRefund(s.admin, refund.id, { decision: "approve", restock: true });
    await expect(decideRefund(s.admin, refund.id, { decision: "approve" })).rejects.toMatchObject({ code: "CONFLICT" });

    const afterPartial = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(afterPartial.refundedCents).toBe(2000);
    expect(afterPartial.paymentStatus).toBe("PARTIALLY_REFUNDED");
    expect(afterPartial.status).toBe("PARTIALLY_REFUNDED");
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.pa.variants[0].id } })).stock).toBe(8);
    const balPartial = await getVendorBalance(s.a.vendor.id);
    expect(balPartial.availableCents).toBe(5900 - 1800);
    expect(balPartial.lifetimeCommissionCents).toBe(400);

    // Full cancellation of vendor B's sub-order refunds shipping too
    const rb = await requestRefund(s.customer, order.number, { vendorOrderId: voB.id, items: [{ orderItemId: voB.items[0].id, quantity: 1 }], reason: "Changed my mind" });
    expect(rb.amountCents).toBe(2999 + 500);
    await decideRefund(s.admin, rb.id, { decision: "approve", restock: true });
    expect((await db.vendorOrder.findUniqueOrThrow({ where: { id: voB.id } })).status).toBe("CANCELLED");
    expect((await getVendorBalance(s.b.vendor.id)).availableCents).toBe(0);
    expect((await getVendorBalance(s.b.vendor.id)).lifetimeCommissionCents).toBe(0);

    // Payout: request, overdraw protection, approve, record manual payment
    await expect(requestPayout(s.a.actor, { amountCents: 999_999 })).rejects.toMatchObject({ code: "CONFLICT" });
    const payout = await requestPayout(s.a.actor, { amountCents: 4000 });
    await expect(requestPayout(s.a.actor, { amountCents: 50 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getVendorBalance(s.a.vendor.id)).availableCents).toBe(100);
    await expect(actOnPayout(s.admin, payout.id, { action: "record_payment", method: "BANK_TRANSFER", reference: "TRX-1" })).rejects.toMatchObject({ code: "CONFLICT" });
    await actOnPayout(s.admin, payout.id, { action: "approve" });
    await actOnPayout(s.admin, payout.id, { action: "record_payment", method: "BANK_TRANSFER", reference: "TRX-1001" });
    const finalBal = await getVendorBalance(s.a.vendor.id);
    expect(finalBal.paidOutCents).toBe(4000);
    expect(finalBal.availableCents).toBe(100);
    expect(await db.vendorLedgerEntry.count({ where: { type: "PAYOUT", vendorId: s.a.vendor.id } })).toBe(1);
    await expect(actOnPayout(s.admin, payout.id, { action: "record_payment", method: "BANK_TRANSFER", reference: "TRX-1001" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("queues notifications without silently dropping them when no email provider is configured", async () => {
    const s = await scenario();
    await addToCart({ userId: s.customer.userId }, { variantId: s.pa.variants[0].id, quantity: 1 });
    const res = await createCheckout(s.customer, { idempotencyKey: key(), address });
    await sandboxWebhook(res.orderId, "checkout.session.completed");
    const r = await deliverPending();
    expect(r.configured).toBe(false);
    expect(r.deferred).toBeGreaterThan(0);
    expect(await db.notification.count({ where: { status: "PENDING" } })).toBe(r.deferred);
  });
});
