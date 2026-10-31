import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { getIntegration, getIntegrationSecrets } from "@/features/integrations/service";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

/**
 * WhatsApp Cloud API webhook.
 * GET verifies the subscribe challenge when the integration is Connected.
 * POST acknowledges events; outbound messaging stays disabled until templates + consent are configured.
 */
export const GET = api(async ({ req }) => {
  const row = await getIntegration("whatsapp");
  if (!row?.enabled || row.status !== "CONNECTED") throw new AppError("INTEGRATION_UNAVAILABLE", "WhatsApp is not connected");
  const secrets = await getIntegrationSecrets("whatsapp");
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === secrets.webhookVerifyToken && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  throw new AppError("FORBIDDEN", "WhatsApp verification failed");
});

export const POST = api(async ({ req }) => {
  const row = await getIntegration("whatsapp");
  if (!row?.enabled || row.status !== "CONNECTED") return NextResponse.json({ ok: true, ignored: true });
  const raw = await req.text();
  // Signature verification requires appSecret; reject unsigned payloads when secret is set.
  const secrets = await getIntegrationSecrets("whatsapp");
  const signature = req.headers.get("x-hub-signature-256");
  if (secrets.appSecret && !signature) throw new AppError("FORBIDDEN", "Missing WhatsApp signature");
  logger.info("whatsapp_webhook_received", { bytes: raw.length, hasSignature: Boolean(signature) });
  // Ingest into support inbox is Phase 4 follow-up once message parsing + consent rules are finalized.
  return NextResponse.json({ ok: true });
});
