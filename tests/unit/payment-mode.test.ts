import { afterEach, describe, expect, it, vi } from "vitest";
import { getPaymentProvider, paymentMode, matchingPublishableKey } from "@/lib/payments";

afterEach(() => vi.unstubAllEnvs());

describe("payment provider selection", () => {
  it("keeps public keys in the same mode as the server key", () => {
    expect(matchingPublishableKey("pk_live_fixture", "rk_live_fixture")).toBe("pk_live_fixture");
    expect(matchingPublishableKey("pk_test_fixture", "rk_live_fixture")).toBeUndefined();
    expect(matchingPublishableKey("sk_live_fixture", "rk_live_fixture")).toBeUndefined();
  });
  it("refuses the sandbox in production unless explicitly allowed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYMENT_PROVIDER", "sandbox");
    vi.stubEnv("ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION", "false");
    expect(() => getPaymentProvider()).toThrow(/not configured/);
    expect(paymentMode()).toMatchObject({ mode: "unavailable" });
    vi.stubEnv("ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION", "true");
    expect(paymentMode()).toEqual({ mode: "sandbox", reason: null, live: false });
  });

  it.each(["sk_test_abc", "sk_live_abc", "rk_live_abc"])("reports the effective Stripe mode for %s", (key) => {
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", key);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_sample");
    expect(paymentMode()).toEqual({ mode: "stripe", reason: null, live: key.includes("_live_") });
  });

  it("requires both Stripe secrets before enabling Stripe", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "stripe");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect(paymentMode()).toMatchObject({ mode: "unavailable" });
  });
});
