import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { setPaymentProviderForTests, type PaymentProvider } from "@/lib/payments";
import { addToCart, getCartView } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";

const address = { fullName: "Stripe QA", line1: "1 Test Street", city: "Springfield", region: "IL", postalCode: "62701", country: "US" };
const longUrl = "https://checkout.stripe.com/c/pay/cs_test_storage#" + "x".repeat(1200);
function provider() {
  const cancelCheckout = vi.fn(async () => {});
  const create = vi.fn(async () => ({ providerRef: "cs_test_storage", checkoutUrl: longUrl }));
  const result: PaymentProvider = {
    name: "stripe", live: false, createCheckout: create, cancelCheckout,
    parseWebhook: async () => { throw new Error("unused"); },
    refund: async () => { throw new Error("unused"); },
  };
  setPaymentProviderForTests(result);
  return { create, cancelCheckout };
}
async function fixture() {
  await makeUser("ADMIN");
  const category = await makeCategory();
  const vendor = await makeVendor("ACTIVE", "Stripe Test Shop");
  const product = await makeProduct(vendor.vendor.id, category.id, [{ priceCents: 2000, stock: 10 }]);
  const customer = actorOf(await makeUser("CUSTOMER"));
  await addToCart({ userId: customer.userId }, { variantId: product.variants[0].id, quantity: 1 });
  return { customer, variantId: product.variants[0].id };
}
beforeEach(resetDb);
afterEach(() => { vi.restoreAllMocks(); setPaymentProviderForTests(null); });

describe("Stripe hosted checkout persistence", () => {
  it("stores a full long Stripe checkout URL and reuses it on repeat checkout", async () => {
    const fake = provider();
    const s = await fixture();
    const request = { idempotencyKey: "stripe-storage-" + randomUUID(), address };
    const order = await createCheckout(s.customer, request);
    expect(order.checkoutUrl).toBe(longUrl);
    const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.orderId } });
    expect(payment.checkoutUrl).toBe(longUrl);
    const again = await createCheckout(s.customer, request);
    expect(again).toMatchObject({ orderId: order.orderId, checkoutUrl: longUrl, reused: true });
    expect(fake.create).toHaveBeenCalledOnce();
    expect(await db.payment.count()).toBe(1);
  });
  it("expires an unrecorded session and restores the cart and stock after a database write failure", async () => {
    const fake = provider();
    const s = await fixture();
    vi.spyOn(db.payment, "create").mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(createCheckout(s.customer, { idempotencyKey: "stripe-storage-" + randomUUID(), address })).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    expect(fake.cancelCheckout).toHaveBeenCalledWith("cs_test_storage");
    expect(await db.payment.count()).toBe(0);
    expect((await getCartView({ userId: s.customer.userId })).itemCount).toBe(1);
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: s.variantId } })).stock).toBe(10);
    expect((await db.order.findFirstOrThrow()).status).toBe("CANCELLED");
  });
});
