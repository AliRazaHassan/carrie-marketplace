export type CheckoutLine = { name: string; unitAmountCents: number; quantity: number };

export type CreateCheckoutInput = {
  orderId: string;
  orderNumber: string;
  amountCents: number;
  currency: string;
  customerEmail: string;
  lines: CheckoutLine[];
  successUrl: string;
  cancelUrl: string;
  expiresAt: Date;
  idempotencyKey: string;
};

export type NormalizedPaymentEvent = {
  eventId: string;
  type: "checkout.completed" | "checkout.expired" | "payment.failed" | "ignored";
  providerRef: string | null;
  providerPaymentRef: string | null;
  amountCents: number | null;
  currency: string | null;
  failureReason: string | null;
  rawType: string;
  raw: unknown;
};

export interface PaymentProvider {
  readonly name: "sandbox" | "stripe";
  /** True when this provider can move real money (live keys). */
  readonly live: boolean;
  createCheckout(input: CreateCheckoutInput): Promise<{ providerRef: string; checkoutUrl: string; clientSecret?: string }>;
  /** Retrieve a still-open embedded session. Callers must enforce order ownership. */
  embeddedSession?(providerRef: string, orderId: string, amountCents: number, currency: string): Promise<string>;
  /** Best-effort: prevent a stale checkout session from being paid. */
  cancelCheckout(providerRef: string): Promise<void>;
  /** Verifies the webhook signature and normalizes the event. Throws on invalid signatures. */
  parseWebhook(rawBody: string, headers: Headers): Promise<NormalizedPaymentEvent>;
  refund(input: { providerPaymentRef: string; amountCents: number; idempotencyKey: string; reason?: string }): Promise<{
    providerRef: string;
    status: "succeeded" | "pending" | "failed";
  }>;
  /** Optional poll for async refund settlement (Stripe). */
  getRefundStatus?(providerRef: string): Promise<"succeeded" | "pending" | "failed">;
}
