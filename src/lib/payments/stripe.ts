import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import type { CreateCheckoutInput, NormalizedPaymentEvent, PaymentProvider } from "./types";

/**
 * Stripe Checkout (single platform account). Vendors are paid out through the
 * marketplace payout ledger — this does NOT use Stripe Connect split payments.
 */
export class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe" as const;
  readonly live: boolean;
  private stripe: Stripe;

  constructor(secretKey: string, private webhookSecret: string, private publishableKey?: string) {
    this.stripe = new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 20_000 });
    this.live = secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_");
  }

  async createCheckout(input: CreateCheckoutInput) {
    const minExpiry = Math.floor(Date.now() / 1000) + 31 * 60;
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: input.customerEmail,
        client_reference_id: input.orderId,
        metadata: { orderId: input.orderId, orderNumber: input.orderNumber },
        payment_intent_data: { metadata: { orderId: input.orderId, orderNumber: input.orderNumber } },
        line_items: input.lines.map((l) => ({
          quantity: l.quantity,
          price_data: { currency: input.currency.toLowerCase(), unit_amount: l.unitAmountCents, product_data: { name: l.name.slice(0, 250) } },
        })),
        ...(this.publishableKey ? {
          ui_mode: "embedded" as const,
          payment_method_types: ["card" as const],
          redirect_on_completion: "never" as const,
        } : { success_url: input.successUrl, cancel_url: input.cancelUrl }),
        expires_at: Math.max(minExpiry, Math.floor(input.expiresAt.getTime() / 1000)),
      },
      { idempotencyKey: input.idempotencyKey },
    );
    const failure = this.publishableKey && !session.client_secret ? "Stripe did not return a secure payment form"
      : !this.publishableKey && !session.url ? "Stripe did not return a checkout URL"
      : session.amount_total !== null && session.amount_total !== input.amountCents ? "Stripe session total does not match the order total" : null;
    if (failure) {
      await this.cancelCheckout(session.id);
      throw new AppError("PAYMENT_ERROR", failure);
    }
    return this.publishableKey
      ? { providerRef: session.id, checkoutUrl: `/checkout/payment/${encodeURIComponent(input.orderNumber)}`, clientSecret: session.client_secret! }
      : { providerRef: session.id, checkoutUrl: session.url! };
  }

  async embeddedSession(providerRef: string, orderId: string, amountCents: number, currency: string) {
    const session = await this.stripe.checkout.sessions.retrieve(providerRef);
    if (!this.publishableKey || session.ui_mode !== "embedded" || session.status !== "open" || !session.client_secret || session.client_reference_id !== orderId || session.amount_total !== amountCents || session.currency?.toUpperCase() !== currency.toUpperCase() || session.livemode !== this.live) {
      throw new AppError("CONFLICT", "This payment session is no longer available. Open your order to retry payment.");
    }
    return session.client_secret;
  }

  async cancelCheckout(providerRef: string) {
    try {
      await this.stripe.checkout.sessions.expire(providerRef);
    } catch {
      /* already completed or expired */
    }
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<NormalizedPaymentEvent> {
    const sig = headers.get("stripe-signature");
    if (!sig) throw new AppError("BAD_REQUEST", "Missing Stripe signature");
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, sig, this.webhookSecret);
    } catch {
      throw new AppError("BAD_REQUEST", "Invalid Stripe signature");
    }
    const base = { eventId: event.id, rawType: event.type, raw: event, failureReason: null as string | null };
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const s = event.data.object;
      if (s.payment_status !== "paid") return { ...base, type: "ignored", providerRef: s.id, providerPaymentRef: null, amountCents: null, currency: null };
      return {
        ...base,
        type: "checkout.completed",
        providerRef: s.id,
        providerPaymentRef: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null,
        amountCents: s.amount_total,
        currency: s.currency?.toUpperCase() ?? null,
      };
    }
    if (event.type === "checkout.session.async_payment_failed") {
      const s = event.data.object;
      return { ...base, type: "payment.failed", providerRef: s.id, providerPaymentRef: null, amountCents: s.amount_total, currency: s.currency?.toUpperCase() ?? null, failureReason: "Payment was declined" };
    }
    if (event.type === "checkout.session.expired") {
      const s = event.data.object;
      return { ...base, type: "checkout.expired", providerRef: s.id, providerPaymentRef: null, amountCents: null, currency: null };
    }
    return { ...base, type: "ignored", providerRef: null, providerPaymentRef: null, amountCents: null, currency: null };
  }

  async refund(input: { providerPaymentRef: string; amountCents: number; idempotencyKey: string }) {
    const refund = await this.stripe.refunds.create({ payment_intent: input.providerPaymentRef, amount: input.amountCents }, { idempotencyKey: input.idempotencyKey });
    if (refund.status === "failed" || refund.status === "canceled") throw new AppError("PAYMENT_ERROR", `Stripe refund ${refund.status}`);
    const status = refund.status === "succeeded" ? ("succeeded" as const) : ("pending" as const);
    return { providerRef: refund.id, status };
  }

  async getRefundStatus(providerRef: string) {
    const refund = await this.stripe.refunds.retrieve(providerRef);
    if (refund.status === "failed" || refund.status === "canceled") return "failed" as const;
    if (refund.status === "succeeded") return "succeeded" as const;
    return "pending" as const;
  }
}
