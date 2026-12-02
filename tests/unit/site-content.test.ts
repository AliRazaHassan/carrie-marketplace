import { redirectsSchema } from "@/features/site-content/schemas";
import { describe, it, expect } from "vitest";
import {
  safeSiteUrl,
  appearanceSchema,
  APPEARANCE,
  navigationSchema,
  linkFields,
  HEADER_LINKS,
} from "@/features/site-content/schemas";
import {
  EMAIL_DEFAULTS,
  emailTemplateSchema,
  renderEditableEmail,
} from "@/features/notifications/editable-templates";
describe("customization safety", () => {
  it("rejects executable, protocol-relative, encoded and credential URLs", () => {
    for (const u of [
      "javascript:alert(1)",
      "//evil.example",
      "/\\evil.example",
      "/%2fevil.example",
      "/%5cevil.example",
      "https://user:pw@example.com",
      "data:text/html,x",
    ])
      expect(safeSiteUrl(u), u).toBe(false);
    expect(safeSiteUrl("/products?q=yoga")).toBe(true);
    expect(safeSiteUrl("https://example.com/products")).toBe(true);
    expect(
      appearanceSchema.safeParse({
        ...APPEARANCE,
        background: "red; display:none",
      }).success,
    ).toBe(false);
    expect(
      navigationSchema.safeParse({ ...linkFields(HEADER_LINKS), href1: "" })
        .success,
    ).toBe(false);
  });
  it("preserves action links and validates email placeholders", () => {
    expect(
      emailTemplateSchema("user.password_reset").safeParse({
        ...EMAIL_DEFAULTS["user.password_reset"],
        body: "Click here with no link",
      }).success,
    ).toBe(false);
    expect(
      emailTemplateSchema("order.confirmed").safeParse({
        ...EMAIL_DEFAULTS["order.confirmed"],
        subject: "Hello {{secretKey}}",
      }).success,
    ).toBe(false);
    for (const [name, value] of Object.entries(EMAIL_DEFAULTS))
      expect(emailTemplateSchema(name).safeParse(value).success, name).toBe(
        true,
      );
    const rendered = renderEditableEmail(EMAIL_DEFAULTS["order.confirmed"], {
      number: "MP-123",
      total: 3899,
      currency: "USD",
      url: "https://shop.example/orders/MP-123",
    });
    expect(rendered.body).toContain("$38.99");
    expect(rendered.body).toContain("https://shop.example/orders/MP-123");
    expect(rendered.body).not.toContain("{{");
  });
});

it("validates paired redirects and prevents loops", () => {
  expect(
    redirectsSchema.safeParse({ from1: "/old", to1: "/new" }).success,
  ).toBe(true);
  expect(redirectsSchema.safeParse({ from1: "/old", to1: "" }).success).toBe(
    false,
  );
  expect(
    redirectsSchema.safeParse({
      from1: "/old",
      to1: "/new",
      from2: "/new",
      to2: "/old",
    }).success,
  ).toBe(false);
  expect(
    redirectsSchema.safeParse({ from1: "/old", to1: "//evil.example" }).success,
  ).toBe(false);
});

it("keeps expanded email subjects within notification storage limits", () => {
  const rendered = renderEditableEmail(
    { subject: "Hello {{name}}", body: "Example body text" },
    { name: "A".repeat(500) },
  );
  expect(Array.from(rendered.subject).length).toBeLessThanOrEqual(190);
});
