import { expect, it } from "vitest";
import { EMAIL_BRANDING, renderEmailDesign } from "@/features/notifications/email-design";
import { EMAIL_DEFAULTS, renderEditableEmail } from "@/features/notifications/editable-templates";
import { emailBrandingSchema } from "@/features/notifications/email-branding";
import type { TemplateName } from "@/features/notifications/templates";
const design = { marketplace: "Abundance Exchange", supportEmail: "care@abundancexchange.com", website: "https://shop.example", logoUrl: "/logo.jpg", branding: EMAIL_BRANDING };
const data = { name: "Test shopper", marketplace: "Abundance Exchange", store: "Test shop", url: "https://shop.example/orders/test", number: "TEST-123", total: 3899, amount: 1000, currency: "USD", status: "SHIPPED", items: 2, carrier: "Test carrier", tracking: "QA-123", reference: "QA-REF", expiresMinutes: 60, title: "Sample", message: "Sample reply", author: "Care team", subject: "Test" };
it.each(Object.keys(EMAIL_DEFAULTS) as TemplateName[])("styles %s with a signature and plain-text fallback", (template) => {
  const m = renderEditableEmail(EMAIL_DEFAULTS[template], data);
  const result = renderEmailDesign({ subject: m.subject, text: m.body, template, data }, design);
  expect(result.html).toContain('<html lang="en">');
  expect(result.html).toContain('src="https://shop.example/logo.jpg"');
  expect(result.html).toContain("The Abundance Exchange Team");
  expect(result.html).not.toContain("{{");
  expect(result.text).toContain(m.body);
  expect(result.text).toContain("Warmly,\nThe Abundance Exchange Team\nCustomer Care\ncare@abundancexchange.com");
  expect(result.replyTo).toBe("care@abundancexchange.com");
});
it("preserves verification fragments in the button, fallback and text", () => {
  const url = "https://shop.example/verify-email#test-token";
  const result = renderEmailDesign({ subject: "Verify email", text: `Confirm your email:\n\n${url}`, template: "user.verify_email", data: { url } }, design);
  expect(result.html.match(/href="https:\/\/shop.example\/verify-email#test-token"/g)).toHaveLength(2);
  expect(result.html).toContain("Verify email address");
  expect(result.text).toContain(url);
});
it("escapes user and admin content and does not render unsafe links or images", () => {
  const result = renderEmailDesign({ subject: '<script>alert(1)</script>', text: '<img src=x onerror=alert(1)>', template: "support.reply", data: { url: "https://evil.example/steal", number: '<iframe src=x>' } }, { ...design, logoUrl: "javascript:alert(1)", branding: { ...EMAIL_BRANDING, signatureName: '<svg onload=alert(1)>' } });
  expect(result.html).not.toMatch(/<script|<iframe|<svg|<img/);
  expect(result.html).toContain("&lt;img");
  expect(result.html).not.toContain('href="https://evil.example');
});
it("shows escaped order and shipment summary details", () => {
  const result = renderEmailDesign({ subject: "Shipped", text: "Your parcel is on the way.", template: "order.shipment_update", data }, design);
  expect(result.html).toContain("QA-123");
  expect(result.html).toContain("TEST-123");
  expect(result.html).toContain("Track your order");
});
it("validates editable signature limits", () => {
  expect(emailBrandingSchema.safeParse(EMAIL_BRANDING).success).toBe(true);
  expect(emailBrandingSchema.safeParse({ ...EMAIL_BRANDING, closing: "" }).success).toBe(false);
  expect(emailBrandingSchema.safeParse({ ...EMAIL_BRANDING, signatureName: "A".repeat(101) }).success).toBe(false);
});
