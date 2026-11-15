import { AppError } from "@/lib/errors";
import { SandboxPaymentProvider } from "./sandbox";
import { StripePaymentProvider } from "./stripe";
import type { PaymentProvider } from "./types";

export type { PaymentProvider, NormalizedPaymentEvent } from "./types";

let override: PaymentProvider | null = null;

/** Test hook: inject a fake provider (e.g. to simulate gateway outages). */
export function setPaymentProviderForTests(p: PaymentProvider | null) {
  override = p;
}

export type PaymentMode = { mode: "stripe" | "sandbox" | "unavailable"; reason: string | null; live: boolean };

/** Non-throwing variant for status displays. */
export function paymentMode(): PaymentMode {
  try {
    const provider = getPaymentProvider();
    return { mode: provider.name === "stripe" ? "stripe" : "sandbox", reason: null, live: provider.live };
  } catch (err) {
    return { mode: "unavailable", live: false, reason: err instanceof Error ? err.message : "Payments are not configured" };
  }
}

export function getPaymentProvider(): PaymentProvider {
  if (override) return override;
  const name = process.env.PAYMENT_PROVIDER ?? "sandbox";
  if (name === "stripe") {
    const key = process.env.STRIPE_SECRET_KEY;
    const wh = process.env.STRIPE_WEBHOOK_SECRET;
    if (!key || !wh) throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe is selected but STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET are missing");
    return new StripePaymentProvider(key, wh);
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION !== "true") {
    throw new AppError("INTEGRATION_UNAVAILABLE", "Payments are not configured for production");
  }
  return new SandboxPaymentProvider();
}
