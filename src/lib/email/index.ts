import { SmtpProvider } from "./smtp";
import { managedIntegration } from "@/lib/integration-runtime";

export type EmailMessage = { to: string; subject: string; text: string; html?: string; replyTo?: string; idempotencyKey: string };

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
      body: JSON.stringify({ from: this.from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html, reply_to: msg.replyTo }),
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

export async function getConfiguredEmailProvider(): Promise<EmailProvider> {
  const s = await managedIntegration("email");
  if (!s) return getEmailProvider();
  if (!s.enabled) return new LogOnlyProvider();
  const c = s.config;
  const email = String(c.fromEmail || process.env.SMTP_USER || "");
  const from = c.fromName ? `${String(c.fromName)} <${email}>` : email;
  if (c.provider === "smtp") return new SmtpProvider({ SMTP_HOST: String(c.smtpHost || process.env.SMTP_HOST || ""),
    SMTP_PORT: String(c.smtpPort || process.env.SMTP_PORT || "465"), SMTP_SECURE: String(c.smtpSecure ?? process.env.SMTP_SECURE ?? "true"),
    SMTP_USER: String(c.smtpUser || process.env.SMTP_USER || ""), SMTP_PASS: s.secrets.smtpPass || process.env.SMTP_PASS, EMAIL_FROM: from });
  const key = s.secrets.apiKey || process.env.RESEND_API_KEY;
  return key ? new ResendProvider(key, from) : new LogOnlyProvider();
}


/** Preserve environment-managed delivery until an administrator takes ownership. */
export async function automaticEmailDeliveryEnabled(): Promise<boolean> {
  const settings = await managedIntegration("email");
  if (settings) return settings.enabled && settings.config.autoSend === true;
  return getEmailProvider().configured;
}
