import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";

const digitId = z.string().regex(/^\d{1,20}$/);
const timestamp = z.string().regex(/^\d{1,11}$/).transform((value) => new Date(Number(value) * 1000));
const inbound = z.object({
  id: z.string().min(1).max(512), from: z.string().regex(/^\d{7,15}$/),
  timestamp, type: z.string().max(50), text: z.object({ body: z.string().max(16000) }).optional(),
  button: z.object({ text: z.string().max(1000) }).optional(),
  interactive: z.object({
    button_reply: z.object({ title: z.string().max(1000) }).optional(),
    list_reply: z.object({ title: z.string().max(1000) }).optional(),
  }).optional(),
});
const delivery = z.object({
  id: z.string().min(1).max(512), timestamp, status: z.enum(["sent", "delivered", "read", "failed"]),
});
const envelope = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({ changes: z.array(z.object({ field: z.string(), value: z.unknown() })) })),
});
const messageChange = z.object({
  metadata: z.object({ phone_number_id: digitId }),
  messages: z.array(z.unknown()).default([]),
  statuses: z.array(z.unknown()).default([]),
});

export async function GET(request: Request) {
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  const params = new URL(request.url).searchParams;
  const supplied = params.get("hub.verify_token") || "";
  const challenge = params.get("hub.challenge");
  const expected = Buffer.from(token || "");
  const actual = Buffer.from(supplied);
  if (!token || actual.length !== expected.length || !timingSafeEqual(actual, expected) ||
      params.get("hub.mode") !== "subscribe" || !challenge) {
    return new Response(null, { status: 403 });
  }
  return new Response(challenge, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!secret || !phoneId) return new Response(null, { status: 503 });

  const signature = request.headers.get("x-hub-signature-256");
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return new Response(null, { status: 403 });
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.length > 1024 * 1024) return new Response(null, { status: 413 });
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))) return new Response(null, { status: 403 });

  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = envelope.safeParse(payload);
  if (!event.success) return new Response(null, { status: 400 });

  const messages = [];
  const deliveries = [];
  for (const entry of event.data.entry) {
    for (const change of entry.changes) {
      if (change.field !== "messages") continue;
      const value = messageChange.safeParse(change.value);
      if (!value.success || value.data.metadata.phone_number_id !== phoneId) continue;
      for (const item of value.data.messages) {
        const message = inbound.safeParse(item);
        if (!message.success) continue;
        const entry = message.data;
        const body = entry.text?.body ?? entry.button?.text ?? entry.interactive?.button_reply?.title ??
          entry.interactive?.list_reply?.title ?? `[${entry.type} message]`;
        messages.push({ id: entry.id, phone: entry.from, body, occurredAt: entry.timestamp });
      }
      for (const item of value.data.statuses) {
        const status = delivery.safeParse(item);
        if (!status.success) continue;
        deliveries.push({ messageId: status.data.id, status: status.data.status, occurredAt: status.data.timestamp });
      }
    }
  }
  await db.$transaction([
    db.whatsAppMessage.createMany({ data: messages, skipDuplicates: true }),
    db.whatsAppDelivery.createMany({ data: deliveries, skipDuplicates: true }),
  ]);
  return new Response(null, { status: 200 });
}
