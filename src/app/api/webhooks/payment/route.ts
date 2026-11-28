import { NextResponse } from "next/server";
import { api, readRequestText } from "@/lib/http";
import { logger } from "@/lib/logger";
import { getConfiguredPaymentProvider } from "@/lib/payments";
import { processPaymentEvent } from "@/features/payments/webhook";

export const runtime = "nodejs";

/** Signed payment webhook. Signature is verified against the raw body before anything else happens. */
export const POST = api(
  async ({ req }) => {
    const provider = (await getConfiguredPaymentProvider());
    const raw = await readRequestText(req);
    const event = await provider.parseWebhook(raw, req.headers);
    const outcome = await processPaymentEvent(provider.name, event);
    logger.info("payment_webhook", { provider: provider.name, eventId: event.eventId, type: event.rawType, outcome });
    return NextResponse.json({ received: true, outcome });
  },
  { allowCrossOrigin: true },
);

