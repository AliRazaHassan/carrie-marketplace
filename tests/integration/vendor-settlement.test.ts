import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addToCart } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { setVendorCommissionOverride } from "@/features/vendors/service";
import { setCategoryCommission } from "@/features/commissions/service";
import { actOnPayout, getVendorBalance, requestPayout } from "@/features/payouts/service";
import { decideRefund, requestRefund } from "@/features/refunds/service";
import { setPaymentProviderForTests } from "@/lib/payments";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";
import { sandboxWebhook } from "../fixtures/payments";

beforeEach(resetDb);
afterEach(() => setPaymentProviderForTests(null));

// Reproducible random prices and quantities; accounting expectations are calculated
// independently of the production commission/pricing helpers.
it.each([7, 83, 2026])("reconciles five vendors, commission snapshots, refunds and manual payouts (seed %i)", async (seed) => {
  let state = seed;
  const random = (max: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % max; };
  const round = (cents: number, bps: number) => Number((BigInt(cents) * BigInt(bps) + BigInt(5000)) / BigInt(10000));
  const admin = actorOf(await makeUser("ADMIN"));
  const customer = actorOf(await makeUser("CUSTOMER"));
  const category = await makeCategory();
  await setCategoryCommission(admin, category.id, { rateBps: 1250 });
  await db.marketplaceSettings.update({ where: { id: 1 }, data: { payoutHoldDays: 7, taxRateBps: 825 } });
  const vendors = [];
  for (let i = 0; i < 5; i++) {
    const v = await makeVendor("ACTIVE", `Settlement QA ${i}`);
    const rate = i % 2 === 0 ? [0, 1750, 10000][i / 2] : 1250;
    if (i % 2 === 0) await setVendorCommissionOverride(admin, v.vendor.id, rate);
    const price = 700 + random(6000);
    const quantity = 1 + random(4);
    const product = await makeProduct(v.vendor.id, category.id, [{ priceCents: price + 123, salePriceCents: price, stock: 20 }]);
    await addToCart({ userId: customer.userId }, { variantId: product.variants[0].id, quantity });
    vendors.push({ ...v, price, quantity, rate, product });
  }
  const idem = `settlement-${randomUUID()}`;
  const checkout = await createCheckout(customer, { idempotencyKey: idem, address: { fullName: "Settlement QA", line1: "1 Test St", city: "San Francisco", region: "CA", postalCode: "94105", country: "US" } });
  expect((await createCheckout(customer, { idempotencyKey: idem, address: { fullName: "Settlement QA", line1: "1 Test St", city: "San Francisco", region: "CA", postalCode: "94105", country: "US" } })).orderId).toBe(checkout.orderId);
  // Editing a rate after checkout must not change the contracted order split.
  await setVendorCommissionOverride(admin, vendors[0].vendor.id, 5000);
  const order = await db.order.findUniqueOrThrow({ where: { id: checkout.orderId }, include: { vendorOrders: { include: { items: true } } } });
  const gross = vendors.reduce((sum, v) => sum + v.price * v.quantity, 0);
  expect(order.subtotalCents).toBe(gross);
  expect(order.taxCents).toBe(round(gross, 825));
  expect(order.vendorOrders.reduce((sum, v) => sum + v.taxCents, 0)).toBe(order.taxCents);
  expect(await db.vendorLedgerEntry.count()).toBe(0);
  const paid = await sandboxWebhook(order.id, "checkout.session.completed");
  expect(paid.outcome).toBe("paid");
  expect((await sandboxWebhook(order.id, "checkout.session.completed", { eventId: paid.eventId })).outcome).toBe("duplicate");
  expect((await sandboxWebhook(order.id, "checkout.session.completed")).outcome).toBe("already_paid");
  let commissionTotal = 0;
  let vendorTotal = 0;
  for (const v of vendors) {
    const vo = order.vendorOrders.find((o) => o.vendorId === v.vendor.id)!;
    const subtotal = v.price * v.quantity;
    const commission = round(subtotal, v.rate);
    const shipping = subtotal >= 10000 ? 0 : 500;
    expect(vo.commissionCents).toBe(commission);
    expect(vo.shippingCents).toBe(shipping);
    expect(vo.items[0].commissionRateBps).toBe(v.rate);
    expect(vo.vendorEarningsCents).toBe(subtotal - commission + shipping);
    const ledger = await db.vendorLedgerEntry.findMany({ where: { vendorId: v.vendor.id } });
    expect(ledger.reduce((sum, e) => sum + e.netCents, 0)).toBe(vo.vendorEarningsCents);
    expect(ledger.filter((e) => e.type === "SALE")).toHaveLength(1);
    expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
    await expect(requestPayout(v.actor, { amountCents: 100 })).rejects.toMatchObject({ code: "CONFLICT" });
    commissionTotal += commission;
    vendorTotal += vo.vendorEarningsCents;
  }
  expect(vendorTotal + commissionTotal + order.taxCents).toBe(order.totalCents);
  // Clear only isolated test ledger entries; never shorten production hold periods.
  await db.vendorLedgerEntry.updateMany({ data: { availableAt: new Date(Date.now() - 1000) } });
  for (const [i, v] of vendors.entries()) {
    const vo = order.vendorOrders.find((o) => o.vendorId === v.vendor.id)!;
    if (i === 1) {
      const refund = await requestRefund(customer, order.number, { vendorOrderId: vo.id, items: [{ orderItemId: vo.items[0].id, quantity: v.quantity }], reason: "Settlement QA full vendor cancellation" });
      await decideRefund(admin, refund.id, { decision: "approve", restock: true });
      const balance = await getVendorBalance(v.vendor.id);
      expect(balance.availableCents).toBe(0);
      expect(balance.lifetimeCommissionCents).toBe(0);
      expect((await db.productVariant.findUniqueOrThrow({ where: { id: v.product.variants[0].id } })).stock).toBe(20);
      continue;
    }
    const balance = await getVendorBalance(v.vendor.id);
    if (balance.availableCents === 0) continue;
    await expect(requestPayout(v.actor, { amountCents: balance.availableCents + 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    const payout = await requestPayout(v.actor, { amountCents: balance.availableCents });
    await expect(requestPayout(v.actor, { amountCents: 100 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
    if (i === 2) {
      await actOnPayout(admin, payout.id, { action: "cancel", reason: "QA cancellation releases reservation" });
      expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(balance.availableCents);
    } else {
      await actOnPayout(admin, payout.id, { action: "approve" });
      const record = { action: "record_payment" as const, method: "OTHER" as const, reference: `TEST-ONLY-${seed}-${i}` };
      await actOnPayout(admin, payout.id, record);
      await expect(actOnPayout(admin, payout.id, record)).rejects.toMatchObject({ code: "CONFLICT" });
      expect((await getVendorBalance(v.vendor.id)).paidOutCents).toBe(balance.availableCents);
      expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
      expect(await db.vendorLedgerEntry.count({ where: { payoutId: payout.id, type: "PAYOUT" } })).toBe(1);
    }
  }
}, 60000);
