import type { TemplateName } from "./templates";

export const EMAIL_BRANDING = {
  closing: "Warmly,",
  signatureName: "",
  signatureRole: "Customer Care",
  footerNote: "You're receiving this email about your account or activity on our marketplace.",
};
export type EmailBranding = typeof EMAIL_BRANDING;
type Data = Record<string, string | number | null | undefined>;
export type EmailDesign = {
  marketplace: string; supportEmail: string; website: string; logoUrl?: string | null;
  branding: EmailBranding;
};
const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const ACTIONS: Partial<Record<TemplateName, string>> = {
  "user.registered": "Visit your account", "user.verify_email": "Verify email address",
  "user.password_reset": "Reset password", "vendor.approved": "Open vendor dashboard",
  "admin.vendor_applied": "Review application", "order.confirmed": "View your order",
  "order.payment_failed": "Review payment", "vendor.order_assigned": "View order to fulfil",
  "order.shipment_update": "Track your order", "refund.requested": "Review refund",
  "support.reply": "View support conversation",
};
function safeUrl(value: string, base: string, sameOrigin = false) {
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" || url.username || url.password || /[\s\\\u0000-\u001f]/.test(value)) return null;
    if (sameOrigin && url.origin !== new URL(base).origin) return null;
    return url.href;
  } catch { return null; }
}

/** Only escaped text enters the layout; admin and customer text cannot inject markup. */
export function renderEmailDesign(message: { subject: string; text: string; template?: TemplateName; data?: Data }, design: EmailDesign) {
  const { branding, marketplace, supportEmail } = design;
  const signatureName = branding.signatureName || `The ${marketplace} Team`;
  const signature = `${branding.closing}\n${signatureName}${branding.signatureRole ? `\n${branding.signatureRole}` : ""}\n${supportEmail}`;
  const text = `${message.text}\n\n${signature}\n\n${branding.footerNote}`;
  const action = message.template && ACTIONS[message.template];
  const url = action && message.data?.url ? safeUrl(String(message.data.url), design.website, true) : null;
  const logo = design.logoUrl ? safeUrl(design.logoUrl, design.website) : null;
  const support = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(supportEmail) ? supportEmail : null;
  const paragraphs = message.text.split(/\n\s*\n/).map((paragraph) => {
    // The CTA replaces only the trusted action URL. A visible fallback remains below it.
    const content = url ? paragraph.split(url).join("").trim().replace(/:\s*$/, "") : paragraph;
    return content ? `<p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#334155;overflow-wrap:anywhere;word-break:break-word">${escape(content).replaceAll("\n", "<br>")}</p>` : "";
  }).join("");
  const details = [
    ["Order", message.data?.number], ["Shop", message.data?.store],
    ["Status", message.data?.status], ["Items", message.data?.items],
    ["Carrier", message.data?.carrier], ["Tracking", message.data?.tracking],
    ["Reference", message.data?.reference],
  ].filter(([, value]) => value !== undefined && value !== null && value !== "");
  const summary = details.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 24px;border:1px solid #dbe5ef;border-radius:12px;background:#f4f7fb">${details.map(([label, value]) => `<tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:100px;vertical-align:top">${escape(label)}</td><td style="padding:10px 16px;font-size:14px;font-weight:bold;color:#243b53;overflow-wrap:anywhere">${escape(value)}</td></tr>`).join("")}</table>` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(message.subject)}</title></head><body style="margin:0;padding:0;background:#edf3fb;font-family:Arial,Helvetica,sans-serif;color:#243b53"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(message.subject)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf3fb"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px"><tr><td align="center" style="padding:0 12px 24px">${logo ? `<img src="${escape(logo)}" alt="${escape(marketplace)}" width="176" style="display:block;width:176px;max-width:100%;height:auto;border:0;margin:0 auto 12px">` : ""}<div style="font-size:20px;font-weight:bold;letter-spacing:0.3px;color:#365676">${escape(marketplace)}</div></td></tr><tr><td style="background:#ffffff;border:1px solid #dbe5ef;border-top:4px solid #6f91b4;border-radius:16px;padding:32px 24px"><p style="margin:0 0 12px;font-size:11px;font-weight:bold;letter-spacing:2px;color:#6f91b4;text-transform:uppercase">${escape(message.template?.startsWith("vendor.") ? "Vendor update" : message.template?.startsWith("order.") ? "Order update" : "From our team")}</p><h1 style="margin:0 0 24px;font-size:25px;line-height:1.35;color:#243b53">${escape(message.subject)}</h1>${summary}${paragraphs}${url ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr><td bgcolor="#365b7c" style="border-radius:8px"><a href="${escape(url)}" style="display:inline-block;padding:15px 24px;border:1px solid #365b7c;border-radius:8px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">${escape(action)}</a></td></tr></table><p style="margin:0 0 24px;font-size:12px;line-height:1.6;color:#64748b;overflow-wrap:anywhere;word-break:break-all">If the button doesn't open, copy this link into your browser:<br><a href="${escape(url)}" style="color:#365b7c">${escape(url)}</a></p>` : ""}<div style="border-top:1px solid #e2e8f0;padding-top:22px;margin-top:24px;font-size:14px;line-height:1.7;color:#475569">${escape(branding.closing)}<br><strong style="color:#243b53">${escape(signatureName)}</strong>${branding.signatureRole ? `<br>${escape(branding.signatureRole)}` : ""}${support ? `<br><a href="mailto:${escape(support)}" style="color:#365b7c;text-decoration:none">${escape(support)}</a>` : ""}</div></td></tr><tr><td align="center" style="padding:24px 16px;font-size:12px;line-height:1.7;color:#64748b">${escape(branding.footerNote)}<br>${escape(marketplace)}${support ? ` &middot; <a href="mailto:${escape(support)}" style="color:#365b7c">Contact support</a>` : ""}</td></tr></table></td></tr></table></body></html>`;
  return { text, html, replyTo: support || undefined };
}
