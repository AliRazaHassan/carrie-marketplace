import { AppError } from "@/lib/errors";
import { SandboxPaymentProvider } from "./sandbox";
import { StripePaymentProvider } from "./stripe";
import type { PaymentProvider } from "./types";
import { managedIntegration } from "@/lib/integration-runtime";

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
    return new StripePaymentProvider(key, wh, matchingPublishableKey(process.env.STRIPE_PUBLISHABLE_KEY, key));
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION !== "true") {
    throw new AppError("INTEGRATION_UNAVAILABLE", "Payments are not configured for production");
  }
  return new SandboxPaymentProvider();
}

export async function getConfiguredPaymentProvider(): Promise<PaymentProvider> {
  if (override) return override;
  const setting = await managedIntegration("stripe");
  if (!setting) {
    const provider = getPaymentProvider();
    if (provider.live && process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true") throw new AppError("INTEGRATION_UNAVAILABLE", "Live payments require separate deployment authorization");
    return provider;
  }
  if (!setting.enabled) throw new AppError("INTEGRATION_UNAVAILABLE", "Card payments are disabled or awaiting verification in admin settings");
  const key = setting.secrets.secretKey || process.env.STRIPE_SECRET_KEY;
  const webhook = setting.secrets.webhookSecret || process.env.STRIPE_WEBHOOK_SECRET;
  if (!key || !webhook) throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe payment credentials are incomplete");
  if (/^(sk|rk)_live_/.test(key) && process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true")
    throw new AppError("INTEGRATION_UNAVAILABLE", "Live payments require separate deployment authorization");
  return new StripePaymentProvider(key, webhook, matchingPublishableKey(String(setting.config.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || ""), key));
}

export function matchingPublishableKey(publicKey: string | undefined, secretKey: string) {
  const value = publicKey?.trim();
  if (!value || !/^pk_(live|test)_[A-Za-z0-9]+$/.test(value)) return undefined;
  return value.includes("_live_") === /^(sk|rk)_live_/.test(secretKey) ? value : undefined;
}

export async function configuredStripePublishableKey() {
  const setting = await managedIntegration("stripe");
  const secretKey = setting?.secrets.secretKey || process.env.STRIPE_SECRET_KEY || "";
  return matchingPublishableKey(String(setting?.config.publishableKey || process.env.STRIPE_PUBLISHABLE_KEY || ""), secretKey);
}

export async function configuredPaymentMode(): Promise<PaymentMode> {
  try { const p = await getConfiguredPaymentProvider(); return { mode: p.name, reason: null, live: p.live }; }
  catch { return { mode: "unavailable", reason: "Payments are disabled or not verified in admin settings", live: false }; }
}

