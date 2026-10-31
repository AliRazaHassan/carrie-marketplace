import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export function getEmailProvider() {
  const e = env();
  if (e.EMAIL_PROVIDER === "resend" && e.RESEND_API_KEY) {
    return {
      configured: true as const,
      async send(input: { to: string; subject: string; text: string; idempotencyKey?: string }) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${e.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
          },
          body: JSON.stringify({ from: e.EMAIL_FROM, to: input.to, subject: input.subject, text: input.text }),
        });
        if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
      },
    };
  }
  return {
    configured: false as const,
    async send(input: { to: string; subject: string; text: string }) {
      logger.info("email_log_only", { to: input.to, subject: input.subject });
    },
  };
}
