import { afterEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { StripePaymentProvider } from "../../src/lib/payments/stripe";
import type { CreateCheckoutInput } from "../../src/lib/payments/types";

const webhookSecret = "whsec_unit_test_only";
function setup(key = "sk_test_unit_test_only") {
  const provider = new StripePaymentProvider(key, webhookSecret);
  const sdk = (provider as unknown as { stripe: Stripe }).stripe;
  vi.spyOn(sdk.checkout.sessions, "expire").mockResolvedValue({} as never);
  return { provider, sdk };
}
const input = (): CreateCheckoutInput => ({
  orderId: "order_unit", orderNumber: "MP-TEST1234", amountCents: 2500, currency: "USD",
  customerEmail: "stripe-test@example.com", lines: [{ name: "Foam roller", unitAmountCents: 1900, quantity: 1 }, { name: "Shipping", unitAmountCents: 600, quantity: 1 }],
  successUrl: "https://example.com/success", cancelUrl: "https://example.com/cancel",
  expiresAt: new Date(Date.now() + 60 * 60_000), idempotencyKey: "checkout:order_unit:1",
});

function signed(sdk: Stripe, type: string, object: Record<string, unknown>, timestamp?: number) {
  const raw = JSON.stringify({ id: "evt_unit", object: "event", type, livemode: false, data: { object } });
  const signature = sdk.webhooks.generateTestHeaderString({ payload: raw, secret: webhookSecret, timestamp });
  return { raw, headers: new Headers({ "stripe-signature": signature }) };
}
afterEach(() => vi.restoreAllMocks());

describe("Stripe Checkout adapter", () => {
  it("embeds card entry on our checkout page without hosted redirects", async () => {
    const provider = new StripePaymentProvider("sk_test_fixture", webhookSecret, "pk_test_fixture");
    const sdk = (provider as unknown as { stripe: Stripe }).stripe;
    const create = vi.spyOn(sdk.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_embedded", url: null, client_secret: "cs_test_secret_fixture", amount_total: 2500 } as never);
    expect(await provider.createCheckout(input())).toEqual({ providerRef: "cs_test_embedded", checkoutUrl: "/checkout/payment/MP-TEST1234", clientSecret: "cs_test_secret_fixture" });
    expect(create.mock.calls[0][0]).toMatchObject({ ui_mode: "embedded", payment_method_types: ["card"], redirect_on_completion: "never" });
    expect(create.mock.calls[0][0]).not.toHaveProperty("success_url");
    expect(create.mock.calls[0][0]).not.toHaveProperty("cancel_url");
  });
  it("only resumes an open embedded session for the exact order, total and mode", async () => {
    const provider = new StripePaymentProvider("sk_test_fixture", webhookSecret, "pk_test_fixture");
    const sdk = (provider as unknown as { stripe: Stripe }).stripe;
    const session = { ui_mode: "embedded", status: "open", client_secret: "cs_test_secret_fixture", client_reference_id: "order_unit", amount_total: 2500, currency: "usd", livemode: false };
    const retrieve = vi.spyOn(sdk.checkout.sessions, "retrieve").mockResolvedValue(session as never);
    expect(await provider.embeddedSession("cs_test_embedded", "order_unit", 2500, "USD")).toBe("cs_test_secret_fixture");
    await expect(provider.embeddedSession("cs_test_embedded", "other_order", 2500, "USD")).rejects.toThrow("no longer available");
    await expect(provider.embeddedSession("cs_test_embedded", "order_unit", 1, "USD")).rejects.toThrow("no longer available");
    retrieve.mockResolvedValue({ ...session, status: "complete" } as never);
    await expect(provider.embeddedSession("cs_test_embedded", "order_unit", 2500, "USD")).rejects.toThrow("no longer available");
  });
  it("uses server totals, order metadata and an idempotency key", async () => {
    const { provider, sdk } = setup();
    const create = vi.spyOn(sdk.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_unit", url: "https://checkout.stripe.com/test", amount_total: 2500 } as never);
    const data = input();
    expect(await provider.createCheckout(data)).toEqual({ providerRef: "cs_test_unit", checkoutUrl: "https://checkout.stripe.com/test" });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ mode: "payment", customer_email: data.customerEmail, client_reference_id: data.orderId,
      metadata: { orderId: data.orderId, orderNumber: data.orderNumber },
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 1900, product_data: { name: "Foam roller" } } }, { quantity: 1, price_data: { currency: "usd", unit_amount: 600, product_data: { name: "Shipping" } } }],
    }), { idempotencyKey: data.idempotencyKey });
  });
  it("rejects a provider total that does not match the order", async () => {
    const { provider, sdk } = setup();
    vi.spyOn(sdk.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_unit", url: "https://checkout.stripe.com/test", amount_total: 1 } as never);
    await expect(provider.createCheckout(input())).rejects.toThrow("total does not match");
    expect(sdk.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_unit");
  });
  it("rejects a session without a hosted checkout URL", async () => {
    const { provider, sdk } = setup();
    vi.spyOn(sdk.checkout.sessions, "create").mockResolvedValue({ id: "cs_test_unit", url: null, amount_total: 2500 } as never);
    await expect(provider.createCheckout(input())).rejects.toThrow("checkout URL");
  });
  it.each(["sk_test_unit", "rk_test_unit", "sk_live_unit", "rk_live_unit"])("reports the key mode for %s", (key) => {
    expect(setup(key).provider.live).toBe(key.includes("_live_"));
  });
});

describe("Stripe signed payment events", () => {
  const session = { id: "cs_test_unit", payment_status: "paid", payment_intent: "pi_test_unit", amount_total: 2500, currency: "usd" };
  it.each(["checkout.session.completed", "checkout.session.async_payment_succeeded"])("normalizes %s only after payment", async (type) => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, type, session);
    expect(await provider.parseWebhook(raw, headers)).toMatchObject({ eventId: "evt_unit", type: "checkout.completed", providerRef: session.id, providerPaymentRef: session.payment_intent, amountCents: 2500, currency: "USD" });
  });
  it("ignores an unpaid completed session", async () => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, "checkout.session.completed", { ...session, payment_status: "unpaid" });
    expect((await provider.parseWebhook(raw, headers)).type).toBe("ignored");
  });
  it("accepts an expanded payment intent", async () => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, "checkout.session.completed", { ...session, payment_intent: { id: "pi_expanded" } });
    expect((await provider.parseWebhook(raw, headers)).providerPaymentRef).toBe("pi_expanded");
  });
  it("rejects a missing signature", async () => {
    await expect(setup().provider.parseWebhook("{}", new Headers())).rejects.toThrow("Missing Stripe signature");
  });
  it("rejects a tampered signed body", async () => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, "checkout.session.completed", session);
    await expect(provider.parseWebhook(raw.replace("2500", "1"), headers)).rejects.toThrow("Invalid Stripe signature");
  });
  it("rejects an expired signature", async () => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, "checkout.session.completed", session, Math.floor(Date.now() / 1000) - 600);
    await expect(provider.parseWebhook(raw, headers)).rejects.toThrow("Invalid Stripe signature");
  });
  it.each([["checkout.session.expired", "checkout.expired"], ["checkout.session.async_payment_failed", "payment.failed"], ["customer.created", "ignored"]])("normalizes %s", async (type, expected) => {
    const { provider, sdk } = setup();
    const { raw, headers } = signed(sdk, type, session);
    expect((await provider.parseWebhook(raw, headers)).type).toBe(expected);
  });
});

describe("Stripe refunds", () => {
  it.each([["succeeded", "succeeded"], ["pending", "pending"]])("maps refund status %s", async (stripeStatus, expected) => {
    const { provider, sdk } = setup();
    const create = vi.spyOn(sdk.refunds, "create").mockResolvedValue({ id: "re_test_unit", status: stripeStatus } as never);
    expect(await provider.refund({ providerPaymentRef: "pi_test_unit", amountCents: 2500, idempotencyKey: "refund:test" })).toEqual({ providerRef: "re_test_unit", status: expected });
    expect(create).toHaveBeenCalledWith({ payment_intent: "pi_test_unit", amount: 2500 }, { idempotencyKey: "refund:test" });
  });
  it.each(["failed", "canceled"])("does not treat %s refund as settled", async (status) => {
    const { provider, sdk } = setup();
    vi.spyOn(sdk.refunds, "create").mockResolvedValue({ id: "re_test_unit", status } as never);
    await expect(provider.refund({ providerPaymentRef: "pi_test_unit", amountCents: 2500, idempotencyKey: "refund:test" })).rejects.toThrow("Stripe refund");
  });
});
