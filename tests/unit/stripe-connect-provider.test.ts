import { afterEach, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { getConnectProvider, StripeConnectProvider } from "@/lib/payments/connect";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
function setup() {
  const provider = new StripeConnectProvider("sk_test_unit_only", "whsec_connect_unit");
  const sdk = (provider as unknown as { stripe: Stripe }).stripe;
  return { provider, sdk };
}
it("uses server-owned metadata and idempotency for onboarding, without accepting agreements", async () => {
  const { provider, sdk } = setup();
  const create = vi.spyOn(sdk.accounts, "create").mockResolvedValue({ id: "acct_test" } as never);
  await provider.createAccount("vendor_a", "owner@example.com", "US");
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ metadata: { aeVendorId: "vendor_a" },
    capabilities: { transfers: { requested: true } }, settings: { payouts: { schedule: { interval: "daily" } } } }),
  { idempotencyKey: "ae-connect-account:false:vendor_a" });
  expect(create.mock.calls[0][0]).not.toHaveProperty("tos_acceptance");
});
it("pins transfer destination, cents, group and idempotency key", async () => {
  const { provider, sdk } = setup();
  const create = vi.spyOn(sdk.transfers, "create").mockResolvedValue({ id: "tr_test", destination: "acct_a", amount: 1800, currency: "usd", livemode: false } as never);
  expect(await provider.transfer({ id: "intent_a", vendorId: "vendor_a", destination: "acct_a", amountCents: 1800, currency: "USD" })).toMatchObject({ id: "tr_test", amountCents: 1800, destination: "acct_a" });
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ amount: 1800, destination: "acct_a", transfer_group: "ae_intent_a" }), { idempotencyKey: "ae-transfer:intent_a" });
});
it("verifies signatures and rejects forged, expired or tampered events", () => {
  const { provider, sdk } = setup();
  const raw = JSON.stringify({ id: "evt_connect", type: "payout.paid", account: "acct_a", livemode: false, data: { object: {} } });
  const signature = sdk.webhooks.generateTestHeaderString({ payload: raw, secret: "whsec_connect_unit" });
  expect(provider.verifyEvent(raw, signature).id).toBe("evt_connect");
  expect(() => provider.verifyEvent(raw, "forged")).toThrow("signature");
  expect(() => provider.verifyEvent(raw.replace("acct_a", "acct_b"), signature)).toThrow("signature");
  const expired = sdk.webhooks.generateTestHeaderString({ payload: raw, secret: "whsec_connect_unit", timestamp: Math.floor(Date.now() / 1000) - 1000 });
  expect(() => provider.verifyEvent(raw, expired)).toThrow("signature");
});
it("refuses disabled integrations and live transfers without separate live authorization", () => {
  vi.stubEnv("STRIPE_CONNECT_ENABLED", "false"); expect(() => getConnectProvider()).toThrow("not enabled");
  vi.stubEnv("STRIPE_CONNECT_ENABLED", "true"); vi.stubEnv("PAYMENT_PROVIDER", "stripe");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_unit_only"); vi.stubEnv("STRIPE_CONNECT_ALLOW_LIVE", "false");
  expect(() => getConnectProvider()).toThrow("Live vendor transfers are disabled");
});
