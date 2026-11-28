import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireActor } from "@/lib/auth/actor";
import { AppError, notFound } from "@/lib/errors";
import { getConfiguredPaymentProvider } from "@/lib/payments";
import { SANDBOX_SIGNATURE_HEADER, signSandboxPayload, type SandboxEventBody } from "@/lib/payments/sandbox";

/**
 * SANDBOX ONLY: simulates the hosted payment page outcome by delivering a signed
 * webhook to our own endpoint — exercising the same verification path as a real gateway.
 */
export const POST = api<{ ref: string }>(async ({ req, actor, params }) => {
  const user = requireActor(actor);
  if ((await getConfiguredPaymentProvider()).name !== "sandbox") throw new AppError("FORBIDDEN", "Sandbox payments are disabled");
  const { outcome } = await parseJson(req, z.object({ outcome: z.enum(["success", "decline", "cancel"]) }));
  const payment = await db.payment.findUnique({ where: { provider_providerRef: { provider: "sandbox", providerRef: params.ref } }, include: { order: true } });
  if (!payment || payment.order.customerId !== user.userId) throw notFound("Checkout session");
  if (payment.status !== "CREATED") throw new AppError("CONFLICT", "This checkout session is no longer open");
  if (outcome === "cancel") return NextResponse.json({ redirect: `/account/orders/${payment.order.number}?cancelled=1` });

  const type: SandboxEventBody["type"] = outcome === "success" ? "checkout.session.completed" : "payment.failed";
  const body: SandboxEventBody = {
    id: `evt_sbx_${randomUUID()}`,
    type,
    data: { sessionId: payment.providerRef, paymentRef: `sbx_pi_${randomUUID().slice(0, 12)}`, amountCents: payment.amountCents, currency: payment.currency, failureReason: outcome === "decline" ? "Card declined (sandbox test)" : null },
  };
  const raw = JSON.stringify(body);
  const res = await fetch(new URL("/api/webhooks/payment", req.nextUrl.origin), {
    method: "POST",
    headers: { "Content-Type": "application/json", [SANDBOX_SIGNATURE_HEADER]: signSandboxPayload(raw) },
    body: raw,
  });
  if (!res.ok) throw new AppError("PAYMENT_ERROR", "Sandbox webhook delivery failed");
  return NextResponse.json({ redirect: `/account/orders/${payment.order.number}?${outcome === "success" ? "paid=1" : "declined=1"}` });
});

