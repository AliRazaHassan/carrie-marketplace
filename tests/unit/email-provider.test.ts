import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const smtp = vi.hoisted(() => ({
  sendMail: vi.fn(), verify: vi.fn(), close: vi.fn(), createTransport: vi.fn(),
}));
vi.mock("nodemailer", () => ({ default: { createTransport: smtp.createTransport } }));

import { getEmailProvider } from "../../src/lib/email";
import { SmtpProvider } from "../../src/lib/email/smtp";

const message = { to: "buyer@example.com", subject: "Order confirmation", text: "Your order is confirmed", idempotencyKey: "order:123" };

describe("SMTP email delivery", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_PROVIDER", "smtp");
    vi.stubEnv("SMTP_HOST", "mail.abundancehub.life");
    vi.stubEnv("SMTP_PORT", "465");
    vi.stubEnv("SMTP_SECURE", "true");
    vi.stubEnv("SMTP_USER", "sender@abundancehub.life");
    vi.stubEnv("SMTP_PASS", "test-only-password");
    vi.stubEnv("EMAIL_FROM", "");
    smtp.createTransport.mockReturnValue(smtp);
    smtp.sendMail.mockResolvedValue({ accepted: [message.to], rejected: [] });
    smtp.verify.mockResolvedValue(true);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

  it("uses implicit TLS on port 465 and sends the existing notification payload", async () => {
    const provider = getEmailProvider();
    expect(provider.name).toBe("smtp");
    expect(provider.configured).toBe(true);
    await provider.send({ ...message, html: "<p>Branded email</p>", replyTo: "care@abundancexchange.com" });
    expect(smtp.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "mail.abundancehub.life", port: 465, secure: true,
      auth: { user: "sender@abundancehub.life", pass: "test-only-password" },
      debug: false, logger: false, disableFileAccess: true, disableUrlAccess: true,
    }));
    const mail = smtp.sendMail.mock.calls[0][0];
    expect(mail).toMatchObject({ from: { name: "Abundance Exchange", address: "sender@abundancehub.life" }, to: message.to, subject: message.subject, text: message.text });
    expect(mail.html).toBe("<p>Branded email</p>");
    expect(mail.replyTo).toBe("care@abundancexchange.com");
    expect(mail.messageId).toMatch(/^<[a-f0-9]{64}@abundancehub.life>$/);
    expect(smtp.close).toHaveBeenCalledOnce();
  });

  it("keeps Message-ID stable when retrying the same notification", async () => {
    const provider = getEmailProvider();
    await provider.send(message);
    await provider.send(message);
    expect(smtp.sendMail.mock.calls[0][0].messageId).toBe(smtp.sendMail.mock.calls[1][0].messageId);
  });

  it("does not consider missing credentials configured or try to connect", async () => {
    vi.stubEnv("SMTP_PASS", "");
    const provider = getEmailProvider();
    expect(provider.configured).toBe(false);
    await expect(provider.send(message)).rejects.toThrow("SMTP is not configured");
    expect(smtp.createTransport).not.toHaveBeenCalled();
  });

  it.each(["abc", "0", "65536"])("rejects invalid port %s", (port) => {
    vi.stubEnv("SMTP_PORT", port);
    expect(getEmailProvider().configured).toBe(false);
  });

  it("rejects insecure port 465 settings", () => {
    vi.stubEnv("SMTP_SECURE", "false");
    expect(getEmailProvider().configured).toBe(false);
  });

  it("requires STARTTLS on port 587", async () => {
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_SECURE", "false");
    await getEmailProvider().send(message);
    expect(smtp.createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false, requireTLS: true }));
  });

  it("verifies connection without sending mail", async () => {
    await new SmtpProvider().verify();
    expect(smtp.verify).toHaveBeenCalledOnce();
    expect(smtp.sendMail).not.toHaveBeenCalled();
    expect(smtp.close).toHaveBeenCalledOnce();
  });

  it("removes provider response secrets before errors reach notification logs", async () => {
    smtp.sendMail.mockRejectedValue(Object.assign(new Error("AUTH failed test-only-password sender@abundancehub.life"), { code: "EAUTH" }));
    await expect(getEmailProvider().send(message)).rejects.toThrow(/^SMTP EAUTH\./);
    expect(smtp.close).toHaveBeenCalledOnce();
  });

  it("fails rejected mail so the outbox can retry", async () => {
    smtp.sendMail.mockResolvedValue({ accepted: [], rejected: [message.to] });
    await expect(getEmailProvider().send(message)).rejects.toThrow("SMTP DELIVERY_FAILED");
  });

  it("retains the log-only behavior until SMTP is enabled", () => {
    vi.stubEnv("EMAIL_PROVIDER", "log");
    expect(getEmailProvider().configured).toBe(false);
    expect(getEmailProvider().name).toBe("log");
    expect(smtp.createTransport).not.toHaveBeenCalled();
  });
});
