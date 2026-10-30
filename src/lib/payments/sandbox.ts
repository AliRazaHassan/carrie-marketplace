import { createHmac } from "node:crypto";
import { randomToken, safeEqual } from "@/lib/auth/tokens";
import { AppError } from "@/lib/errors";
import type { CreateCheckoutInput, NormalizedPaymentEvent, PaymentProvider } from "./types";

/**
 * SANDBOX payment gateway — simulates a hosted checkout and signed webhooks so the
 * full order/payment/webhook pipeline can be exercised without moving money.
 * Refused in production unless ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION=true (staging).
 */
export const SANDBOX_SIGNATURE_HEADER = "x-sandbox-signature";
const TOLERANCE_SECONDS = 300;

export type SandboxEventBody = {
  id: string;
  type: "checkout.session.completed" | "checkout.session.expired" | "payment.failed";
  data: { sessionId: string; paymentRef: string | null; amountCents: number; currency: string; failureReason?: string | null };
};

function secret(): string {
  const s = process.env.SANDBOX_WEBHOOK_SECRET;
  if (!s) throw new AppError("INTEGRATION_UNAVAILABLE", "SANDBOX_WEBHOOK_SECRET is not configured");
  return s;
}

export function signSandboxPayload(body: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const sig = createHmac("sha256", secret()).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

export function verifySandboxSignature(body: string, header: string | null, now = Math.floor(Date.now() / 1000)) {
  if (!header) throw new AppError("BAD_REQUEST", "Missing webhook signature");
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !parts.v1) throw new AppError("BAD_REQUEST", "Malformed webhook signature");
  if (Math.abs(now - t) > TOLERANCE_SECONDS) throw new AppError("BAD_REQUEST", "Webhook timestamp outside tolerance");
  const expected = createHmac("sha256", secret()).update(`${t}.${body}`).digest("hex");
  if (!safeEqual(expected, parts.v1)) throw new AppError("BAD_REQUEST", "Invalid webhook signature");
}

export class SandboxPaymentProvider implements PaymentProvider {
  readonly name = "sandbox" as const;
  readonly live = false;

  async createCheckout(input: CreateCheckoutInput) {
    const providerRef = `sbx_cs_${randomToken(12)}`;
    return { providerRef, checkoutUrl: `/checkout/sandbox/${providerRef}?order=${encodeURIComponent(input.orderNumber)}` };
  }

  async cancelCheckout() {
    /* sessions are validated against the Payment record; nothing to do */
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<NormalizedPaymentEvent> {
    verifySandboxSignature(rawBody, headers.get(SANDBOX_SIGNATURE_HEADER));
    let body: SandboxEventBody;
    try {
      body = JSON.parse(rawBody) as SandboxEventBody;
    } catch {
      throw new AppError("BAD_REQUEST", "Malformed webhook body");
    }
    const map = { "checkout.session.completed": "checkout.completed", "checkout.session.expired": "checkout.expired", "payment.failed": "payment.failed" } as const;
    return {
      eventId: body.id,
      type: map[body.type] ?? "ignored",
      providerRef: body.data?.sessionId ?? null,
      providerPaymentRef: body.data?.paymentRef ?? null,
      amountCents: body.data?.amountCents ?? null,
      currency: body.data?.currency ?? null,
      failureReason: body.data?.failureReason ?? null,
      rawType: body.type,
      raw: body,
    };
  }

  async refund(input: { idempotencyKey: string }) {
    // Stable across process restarts, matching the real provider's idempotency contract.
    const ref = createHmac("sha256", secret()).update(input.idempotencyKey).digest("hex").slice(0, 24);
    return { providerRef: `sbx_re_${ref}`, status: "succeeded" as const };
  }

  async retrieveRefund(providerRef: string) {
    return { providerRef, status: "succeeded" as const };
  }
}

