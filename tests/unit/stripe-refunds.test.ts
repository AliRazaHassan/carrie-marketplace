import { afterEach, describe, expect, it, vi } from "vitest";
import type { CreateCheckoutInput } from "@/lib/payments/types";

const mocks = vi.hoisted(() => ({ create: vi.fn(), refund: vi.fn(), retrieve: vi.fn() }));
vi.mock("stripe", () => ({ default: class {
  checkout = { sessions: { create: mocks.create } };
  refunds = { create: mocks.refund, retrieve: mocks.retrieve };
} }));
import { StripePaymentProvider } from "@/lib/payments/stripe";
import { SandboxPaymentProvider } from "@/lib/payments/sandbox";

afterEach(() => vi.clearAllMocks());
const provider = () => new StripePaymentProvider("sk_test_unit", "whsec_unit");

describe("provider refund lifecycle", () => {
  it.each(["pending", "requires_action"])("does not treat a %s refund as settled", async (status) => {
    mocks.refund.mockResolvedValue({ id: "re_1", status });
    expect(await provider().refund({ providerPaymentRef: "pi_1", amountCents: 1500, idempotencyKey: "refund:one" })).toEqual({ providerRef: "re_1", status: "pending" });
  });
  it.each(["failed", "canceled"])("reports %s without recording a successful refund", async (status) => {
    mocks.refund.mockResolvedValue({ id: "re_1", status });
    expect((await provider().refund({ providerPaymentRef: "pi_1", amountCents: 1500, idempotencyKey: "refund:one" })).status).toBe("failed");
  });
  it("retrieves a pending provider refund instead of creating a second charge reversal", async () => {
    mocks.retrieve.mockResolvedValue({ id: "re_1", status: "succeeded" });
    expect(await provider().retrieveRefund("re_1")).toEqual({ providerRef: "re_1", status: "succeeded" });
    expect(mocks.refund).not.toHaveBeenCalled();
  });
  it("uses a stable sandbox refund reference across provider instances", async () => {
    const input = { idempotencyKey: "refund:one" };
    expect(await new SandboxPaymentProvider().refund(input)).toEqual(await new SandboxPaymentProvider().refund(input));
    expect(await new SandboxPaymentProvider().refund({ idempotencyKey: "refund:two" })).not.toEqual(await new SandboxPaymentProvider().refund(input));
  });
});

describe("Stripe reservation/session expiry", () => {
  const input = (expiresAt: Date): CreateCheckoutInput => ({ orderId: "one", orderNumber: "MP-ONE", amountCents: 1000, currency: "USD", customerEmail: "test@example.com", lines: [{ name: "Test", unitAmountCents: 1000, quantity: 1 }], successUrl: "https://example.com/success", cancelUrl: "https://example.com/cancel", expiresAt, idempotencyKey: "checkout:one" });
  it("refuses a session that would outlive the stock reservation", async () => {
    await expect(provider().createCheckout(input(new Date(Date.now() + 5 * 60_000)))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("sets the provider expiry to the actual reservation expiry", async () => {
    const until = new Date(Date.now() + 35 * 60_000);
    mocks.create.mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/test", amount_total: 1000 });
    await provider().createCheckout(input(until));
    expect(mocks.create.mock.calls[0][0].expires_at).toBe(Math.floor(until.getTime() / 1000));
  });
});
