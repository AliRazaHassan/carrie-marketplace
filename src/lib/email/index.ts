import { SmtpProvider } from "./smtp";

export type EmailMessage = { to: string; subject: string; text: string; idempotencyKey: string };

export interface EmailProvider {
  name: string;
  /** False when no real delivery channel exists; notifications then stay queued. */
  configured: boolean;
  send(msg: EmailMessage): Promise<void>;
}

class LogOnlyProvider implements EmailProvider {
  name = "log";
  configured = false;
  async send(): Promise<void> {
    throw new Error("Email delivery is not configured (EMAIL_PROVIDER=log)");
  }
}

class ResendProvider implements EmailProvider {
  name = "resend";
  configured = true;
  constructor(private apiKey: string, private from: string) {}
  async send(msg: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": msg.idempotencyKey.slice(0, 256) },
      body: JSON.stringify({ from: this.from, to: [msg.to], subject: msg.subject, text: msg.text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Resend responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}

export function getEmailProvider(): EmailProvider {
  if (process.env.EMAIL_PROVIDER === "smtp") return new SmtpProvider();
  if (process.env.EMAIL_PROVIDER === "resend" && process.env.RESEND_API_KEY) {
    return new ResendProvider(process.env.RESEND_API_KEY, process.env.EMAIL_FROM ?? "Marketplace <no-reply@example.com>");
  }
  return new LogOnlyProvider();
}
