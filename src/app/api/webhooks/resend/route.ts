import { NextResponse } from "next/server";
import { applyDeliveryEvent, emailAddress, fetchReceivedMail, recordInboundMail, verifyMailWebhook } from "@/features/vendor-acquisition/mail-events";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const id = req.headers.get("svix-id"), timestamp = req.headers.get("svix-timestamp"), signature = req.headers.get("svix-signature");
  if (!id || !timestamp || !signature || id.length > 200) return NextResponse.json({ error: "Missing signature" }, { status: 401 });
  let event;
  try {
    const reader = req.body?.getReader(); if (!reader) throw new Error("Missing body");
    let raw = "", bytes = 0; const decoder = new TextDecoder();
    try { for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      bytes += value.byteLength; if (bytes > 256_000) throw new Error("too large");
      raw += decoder.decode(value, { stream: true });
    } raw += decoder.decode(); } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
    event = verifyMailWebhook(raw, { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signature }, secret);
  } catch { return NextResponse.json({ error: "Invalid signed event" }, { status: 401 }); }
  try {
    if (event.type === "email.received") {
      const address = process.env.EMAIL_REPLY_TO?.trim().toLowerCase();
      if (!address || !event.data.to.some(to => emailAddress(to) === address)) return NextResponse.json({ result: "ignored_recipient" });
      const received = await fetchReceivedMail(event.data.email_id);
      return NextResponse.json(await recordInboundMail(received, address, new Date(event.created_at)));
    }
    return NextResponse.json(await applyDeliveryEvent(id, event));
  } catch {
    // Never disclose sender, body, keys or internal errors to the webhook caller.
    return NextResponse.json({ error: "Event could not be persisted; retry" }, { status: 503 });
  }
}
