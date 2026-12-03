import { createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { z } from "zod";
import type { EmailMessage, EmailProvider } from "./index";

const settingsSchema = z.object({
  host: z.string().trim().min(1).refine((v) => !/[\s/@:]/.test(v)),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.enum(["true", "false"]),
  user: z.string().trim().email(),
  pass: z.string().min(1),
}).refine((v) => v.port !== 465 || v.secure === "true");

export function smtpSettings(source: Record<string, string | undefined> = process.env) {
  const port = source.SMTP_PORT || "465";
  const parsed = settingsSchema.safeParse({
    host: source.SMTP_HOST,
    port,
    secure: source.SMTP_SECURE || (port === "465" ? "true" : "false"),
    user: source.SMTP_USER,
    pass: source.SMTP_PASS,
  });
  if (!parsed.success) return null;
  const customFrom = source.EMAIL_FROM?.trim();
  const from = customFrom && !/@example\.(com|net|org)\b/i.test(customFrom)
    ? customFrom
    : { name: "Abundance Exchange", address: parsed.data.user };
  return { ...parsed.data, secure: parsed.data.secure === "true", from };
}

// Provider error responses can contain addresses or credentials. Persist only a safe code.
function deliveryError(err: unknown): Error {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  const safe = ["EAUTH", "ETIMEDOUT", "ECONNECTION", "ESOCKET", "ETLS", "EENVELOPE", "EMESSAGE", "EDNS"].includes(code) ? code : "DELIVERY_FAILED";
  return new Error(`SMTP ${safe}. Check mailbox credentials, TLS and outbound SMTP access.`);
}

export class SmtpProvider implements EmailProvider {
  name = "smtp";
  private settings: ReturnType<typeof smtpSettings>;
  configured: boolean;
  constructor(source: Record<string, string | undefined> = process.env) { this.settings = smtpSettings(source); this.configured = !!this.settings; }

  private transport() {
    if (!this.settings) throw new Error("SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER and SMTP_PASS.");
    return nodemailer.createTransport({
      host: this.settings.host,
      port: this.settings.port,
      secure: this.settings.secure,
      requireTLS: !this.settings.secure,
      auth: { user: this.settings.user, pass: this.settings.pass },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false,
      debug: false,
    });
  }

  async verify(): Promise<void> {
    const transport = this.transport();
    try { await transport.verify(); } catch (err) { throw deliveryError(err); }
    finally { transport.close(); }
  }

  async send(msg: EmailMessage): Promise<void> {
    const transport = this.transport();
    try {
      // A stable Message-ID assists duplicate detection; SMTP itself is not idempotent.
      const id = createHash("sha256").update(msg.idempotencyKey).digest("hex");
      const domain = this.settings!.user.split("@")[1];
      const result = await transport.sendMail({
        from: this.settings!.from,
        to: msg.to,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        replyTo: msg.replyTo,
        messageId: `<${id}@${domain}>`,
      });
      if (!result.accepted?.length || result.rejected?.length) throw new Error("Recipient was not accepted");
    } catch (err) { throw deliveryError(err); }
    finally { transport.close(); }
  }
}

