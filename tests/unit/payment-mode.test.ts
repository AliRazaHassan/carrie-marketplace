import { afterEach, describe, expect, it, vi } from "vitest";
import { getPaymentProvider, paymentMode } from "@/lib/payments";

afterEach(() => vi.unstubAllEnvs());

describe("payment provider selection", () => {
  it("refuses the sandbox in production unless explicitly allowed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "sandbox");
    vi.stubEnv("ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION", "false");
    expect(() => getPaymentProvider()).toThrow(/not configured/);
    expect(paymentMode()).toMatchObject({ mode: "unavailable" });
    vi.stubEnv("ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION", "true");
    expect(paymentMode()).toEqual({ mode: "sandbox", reason: null });
  });

  it("requires both Stripe secrets before enabling Stripe", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect(paymentMode()).toMatchObject({ mode: "unavailable" });
  });
});
