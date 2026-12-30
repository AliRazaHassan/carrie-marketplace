import { env } from "@/lib/env";
import nodemailer from "nodemailer";

type SendInput = { to: string; subject: string; text: string; idempotencyKey?: string; draftId?: string };
export function getEmailProvider() {
  const e = env();
  if (e.EMAIL_PROVIDER === "smtp" && e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASSWORD && e.EMAIL_FROM) {
    const transport = nodemailer.createTransport({
      host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_PORT === 465,
      requireTLS: true, auth: { user: e.SMTP_USER, pass: e.SMTP_PASSWORD },
      connectionTimeout: 12_000, greetingTimeout: 12_000, socketTimeout: 20_000,
    });
    return { configured: true as const, transport: "SMTP" as const, async send(input: SendInput) {
      const info = await transport.sendMail({ from: e.EMAIL_FROM, to: input.to, subject: input.subject, text: input.text, replyTo: e.EMAIL_REPLY_TO || undefined });
      if (!info.accepted.length || info.rejected.length) throw new Error("SMTP did not accept recipient");
      return { id: info.messageId, messageId: info.messageId };
    } };
  }
  if (e.EMAIL_PROVIDER === "resend" && e.RESEND_API_KEY) {
    return {
      configured: true as const, transport: "RESEND" as const,
      async send(input: SendInput) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: AbortSignal.timeout(15_000),
          headers: {
            Authorization: `Bearer ${e.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
          },
          body: JSON.stringify({ from: e.EMAIL_FROM, to: input.to, subject: input.subject, text: input.text, reply_to: e.EMAIL_REPLY_TO || undefined, tags: input.draftId ? [{ name: "acquisition_draft", value: input.draftId }] : undefined }),
        });
        if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
        const result = await res.json() as { id?: string };
        if (!result.id) throw new Error("Provider response did not include a message ID");
        return { id: result.id, messageId: undefined };
      },
    };
  }
  return {
    configured: false as const,
    async send(_input: SendInput) {
      void _input;
      throw new Error("Email transport not configured");
    },
  };
}

export function emailOutreachReady() { return getEmailProvider().configured && process.env.EMAIL_OUTREACH_ENABLED === "true"; }
