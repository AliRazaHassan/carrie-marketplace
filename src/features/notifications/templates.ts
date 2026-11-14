import { formatMoney } from "@/lib/money";

type Data = Record<string, string | number | null | undefined>;
type Template = (d: Data) => { subject: string; body: string };

const money = (v: unknown, c: unknown) => formatMoney(Number(v ?? 0), String(c ?? "USD"));

export const TEMPLATES = {
  "user.registered": (d) => ({
    subject: `Welcome to ${d.marketplace}`,
    body: `Hi ${d.name},\n\nYour account is ready. You can track orders and manage addresses from your account page: ${d.url}`,
  }),
  "user.verify_email": (d) => ({
    subject: `Verify your ${d.marketplace} email`,
    body: `Hi ${d.name},\n\nConfirm your email address within 24 hours:\n\n${d.url}\n\nIf you did not create an account, you can ignore this email.`,
  }),
  "user.password_reset": (d) => ({
    subject: `Reset your ${d.marketplace} password`,
    body: `Hi ${d.name},\n\nWe received a request to reset your password. Use this link within ${d.expiresMinutes} minutes:\n\n${d.url}\n\nIf you did not request this, you can ignore this email. Your password will stay the same.`,
  }),
  "vendor.applied": (d) => ({
    subject: "We received your vendor application",
    body: `Hi ${d.name},\n\nThanks for applying to sell as "${d.store}". Our team will review your application and email you when a decision is made.`,
  }),
  "admin.vendor_applied": (d) => ({
    subject: `New vendor application: ${d.store}`,
    body: `A new vendor application from "${d.store}" is awaiting review: ${d.url}`,
  }),
  "vendor.approved": (d) => ({
    subject: "Your store has been approved",
    body: `Hi ${d.name},\n\n"${d.store}" is approved. Add your first products from your vendor dashboard: ${d.url}`,
  }),
  "vendor.rejected": (d) => ({
    subject: "Update on your vendor application",
    body: `Hi ${d.name},\n\nWe are unable to approve "${d.store}" at this time.${d.reason ? `\n\nReason: ${d.reason}` : ""}`,
  }),
  "vendor.suspended": (d) => ({
    subject: "Your store has been suspended",
    body: `Hi ${d.name},\n\n"${d.store}" has been suspended and its products are hidden.${d.reason ? `\n\nReason: ${d.reason}` : ""}\n\nContact marketplace support for help.`,
  }),
  "vendor.reinstated": (d) => ({
    subject: "Your store has been reinstated",
    body: `Hi ${d.name},\n\n"${d.store}" is active again.`,
  }),
  "order.confirmed": (d) => ({
    subject: `Order ${d.number} confirmed`,
    body: `Thanks for your order!\n\nOrder ${d.number} total: ${money(d.total, d.currency)}.\nEach shop ships separately; track every shipment here: ${d.url}`,
  }),
  "order.payment_failed": (d) => ({
    subject: `Payment for order ${d.number} did not go through`,
    body: `We could not confirm payment for order ${d.number}${d.reason ? ` (${d.reason})` : ""}. Your items are held until ${d.expires}. Retry payment: ${d.url}`,
  }),
  "order.cancelled": (d) => ({
    subject: `Order ${d.number} cancelled`,
    body: `Order ${d.number} has been cancelled. ${d.reason ?? ""}`,
  }),
  "vendor.order_assigned": (d) => ({
    subject: `New order ${d.number} to fulfill`,
    body: `You have a new paid order (${d.number}) with ${d.items} item(s). Fulfill it here: ${d.url}`,
  }),
  "order.shipment_update": (d) => ({
    subject: `Update for order ${d.number}: ${d.status}`,
    body: `${d.store} marked your items as ${d.status}.${d.tracking ? `\nCarrier: ${d.carrier}, tracking: ${d.tracking}` : ""}\nDetails: ${d.url}`,
  }),
  "refund.requested": (d) => ({
    subject: `Refund requested for order ${d.number}`,
    body: `A refund of ${money(d.amount, d.currency)} was requested for order ${d.number}. Review: ${d.url}`,
  }),
  "refund.update": (d) => ({
    subject: `Refund ${d.status} for order ${d.number}`,
    body: `Your refund of ${money(d.amount, d.currency)} for order ${d.number} is ${d.status}.${d.note ? `\n\n${d.note}` : ""}`,
  }),
  "payout.update": (d) => ({
    subject: `Payout ${d.status}`,
    body: `Your payout of ${money(d.amount, d.currency)} is ${d.status}.${d.reference ? `\nReference: ${d.reference}` : ""}`,
  }),
  "admin.alert": (d) => ({
    subject: `[Admin alert] ${d.title}`,
    body: String(d.message ?? ""),
  }),
  "support.reply": (d) => ({
    subject: `Re: ${d.subject}`,
    body: `${d.author} replied to your support request:\n\n${d.message}\n\nView: ${d.url}`,
  }),
} satisfies Record<string, Template>;

export type TemplateName = keyof typeof TEMPLATES;
