import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { setPaymentProviderForTests } from "@/lib/payments";
import { SandboxPaymentProvider } from "@/lib/payments/sandbox";
import { addToCart, getCartView } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { decideRefund, reconcileRefunds, requestRefund } from "@/features/refunds/service";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";
import { sandboxWebhook } from "../fixtures/payments";

const address = { fullName: "Audit Buyer", line1: "1 Test St", city: "Test City", region: "CA", postalCode: "90210", country: "US" };
beforeEach(resetDb);
afterEach(async () => {
  setPaymentProviderForTests(null);
  await db.$executeRawUnsafe('DROP TRIGGER IF EXISTS audit_fail_refund ON "VendorLedgerEntry"');
  await db.$executeRawUnsafe('DROP FUNCTION IF EXISTS audit_fail_refund()');
});

async function context() {
  const admin = actorOf(await makeUser("ADMIN"));
  const buyer = actorOf(await makeUser());
  const vendor = await makeVendor();
  const category = await makeCategory();
  const product = await makeProduct(vendor.vendor.id, category.id, [{ priceCents: 2000, stock: 10 }]);
  await addToCart({ userId: buyer.userId }, { variantId: product.variants[0].id, quantity: 1 });
  return { admin, buyer, product };
}
async function paidRefund() {
  const s = await context();
  const checkout = await createCheckout(s.buyer, { idempotencyKey: randomUUID(), address });
  await sandboxWebhook(checkout.orderId, "checkout.session.completed");
  const order = await db.order.findUniqueOrThrow({ where: { id: checkout.orderId }, include: { vendorOrders: { include: { items: true } } } });
  const vo = order.vendorOrders[0];
  const refund = await requestRefund(s.buyer, order.number, { vendorOrderId: vo.id, items: [{ orderItemId: vo.items[0].id, quantity: 1 }], reason: "Please cancel this item" });
  return { ...s, order, refund };
}
async function due(id: string) {
  await db.refund.update({ where: { id }, data: { processingExpiresAt: new Date(Date.now() - 1000) } });
}

describe("audit: recovery after interrupted external operations", () => {
  it("restores cart lines and stock after provider checkout failure; a fresh attempt succeeds", async () => {
    const s = await context();
    setPaymentProviderForTests(Object.assign(new SandboxPaymentProvider(), { createCheckout: async () => { throw new Error("gateway down"); } }));
    await expect(createCheckout(s.buyer, { idempotencyKey: randomUUID(), address })).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    expect((await getCartView({ userId: s.buyer.userId })).itemCount).toBe(1);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.product.variants[0].id } })).stock).toBe(10);
    setPaymentProviderForTests(null);
    await expect(createCheckout(s.buyer, { idempotencyKey: randomUUID(), address })).resolves.toHaveProperty("checkoutUrl");
  });

  it("recovers a provider-success/database-failure without a second refund or duplicate ledger entries", async () => {
    const s = await paidRefund();
    const fake = new SandboxPaymentProvider();
    const send = vi.spyOn(fake, "refund");
    const retrieve = vi.spyOn(fake, "retrieveRefund");
    setPaymentProviderForTests(fake);
    await db.$executeRawUnsafe(`CREATE FUNCTION audit_fail_refund() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."type" = 'REFUND' THEN RAISE EXCEPTION 'injected settlement failure'; END IF; RETURN NEW; END $$`);
    await db.$executeRawUnsafe(`CREATE TRIGGER audit_fail_refund BEFORE INSERT ON "VendorLedgerEntry" FOR EACH ROW EXECUTE FUNCTION audit_fail_refund()`);
    await expect(decideRefund(s.admin, s.refund.id, { decision: "approve" })).rejects.toThrow();
    const pending = await db.refund.findUniqueOrThrow({ where: { id: s.refund.id } });
    expect(pending.status).toBe("APPROVED");
    expect(pending.providerRef).toBeTruthy();
    expect(await db.vendorLedgerEntry.count({ where: { refundId: s.refund.id } })).toBe(0);
    await db.$executeRawUnsafe('DROP TRIGGER audit_fail_refund ON "VendorLedgerEntry"');
    await due(s.refund.id);
    expect((await reconcileRefunds()).processed).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(retrieve).toHaveBeenCalledTimes(1);
    const ledgerCount = await db.vendorLedgerEntry.count({ where: { refundId: s.refund.id } });
    expect(ledgerCount).toBe(2); // item and shipping
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.product.variants[0].id } })).stock).toBe(10);
    expect((await reconcileRefunds()).processed).toBe(0);
    expect(await db.vendorLedgerEntry.count({ where: { refundId: s.refund.id } })).toBe(ledgerCount);
  });

  it("keeps pending provider refunds out of accounting and reconciles when they succeed", async () => {
    const s = await paidRefund();
    const fake = Object.assign(new SandboxPaymentProvider(), {
      refund: vi.fn(async () => ({ providerRef: "pending_1", status: "pending" as const })),
      retrieveRefund: vi.fn(async () => ({ providerRef: "pending_1", status: "succeeded" as const })),
    });
    setPaymentProviderForTests(fake);
    expect((await decideRefund(s.admin, s.refund.id, { decision: "approve" })).status).toBe("APPROVED");
    expect(await db.vendorLedgerEntry.count({ where: { refundId: s.refund.id } })).toBe(0);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.product.variants[0].id } })).stock).toBe(9);
    await due(s.refund.id);
    expect((await reconcileRefunds()).processed).toBe(1);
    expect(fake.refund).toHaveBeenCalledTimes(1);
    expect(fake.retrieveRefund).toHaveBeenCalledTimes(1);
  });

  it("resumes an unknown network result using the same frozen amount and provider key", async () => {
    const s = await paidRefund();
    const fake = new SandboxPaymentProvider();
    const original = fake.refund.bind(fake);
    const send = vi.spyOn(fake, "refund").mockRejectedValueOnce(new Error("response lost"));
    send.mockImplementationOnce(original);
    setPaymentProviderForTests(fake);
    await expect(decideRefund(s.admin, s.refund.id, { decision: "approve" })).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    await due(s.refund.id);
    expect((await reconcileRefunds()).processed).toBe(1);
    expect(send.mock.calls[0][0]).toEqual(send.mock.calls[1][0]);
  });

  it("allows only one concurrent approval to send money", async () => {
    const s = await paidRefund();
    const fake = new SandboxPaymentProvider();
    const send = vi.spyOn(fake, "refund");
    setPaymentProviderForTests(fake);
    const results = await Promise.allSettled([1, 2].map(() => decideRefund(s.admin, s.refund.id, { decision: "approve" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
