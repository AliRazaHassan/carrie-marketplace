import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { SANDBOX_SIGNATURE_HEADER, SandboxPaymentProvider, signSandboxPayload, type SandboxEventBody } from "@/lib/payments/sandbox";
import { processPaymentEvent } from "@/features/payments/webhook";

/** Sends a signed sandbox webhook through signature verification and processing. */
export async function sandboxWebhook(orderId: string, type: SandboxEventBody["type"], over: { amountCents?: number; eventId?: string; currency?: string } = {}) {
  const payment = await db.payment.findFirstOrThrow({ where: { orderId }, orderBy: { createdAt: "desc" } });
  const body: SandboxEventBody = {
    id: over.eventId ?? `evt_${randomUUID()}`,
    type,
    data: { sessionId: payment.providerRef, paymentRef: `sbx_pi_${randomUUID().slice(0, 8)}`, amountCents: over.amountCents ?? payment.amountCents, currency: over.currency ?? payment.currency, failureReason: type === "payment.failed" ? "Card declined (test)" : null },
  };
  const raw = JSON.stringify(body);
  const headers = new Headers({ [SANDBOX_SIGNATURE_HEADER]: signSandboxPayload(raw) });
  const event = await new SandboxPaymentProvider().parseWebhook(raw, headers);
  return { outcome: await processPaymentEvent("sandbox", event), eventId: body.id };
}
