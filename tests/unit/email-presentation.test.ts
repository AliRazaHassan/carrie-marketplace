import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: { siteDocument: { findUnique: vi.fn() } } }));
vi.mock("@/features/settings/service", () => ({ getSettings: vi.fn(async () => ({ marketplaceName: "Custom Exchange", supportEmail: "care@custom.example" })) }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://custom.example" }));
import { db } from "@/lib/db";
import { presentEmail } from "@/features/notifications/email-presentation";
import { EMAIL_BRANDING } from "@/features/notifications/email-design";
const find = vi.mocked(db.siteDocument.findUnique as unknown as (args: { where: { key: string } }) => Promise<unknown>);
beforeEach(() => { find.mockReset(); });
it("applies only published signature and logo settings", async () => {
  find.mockImplementation(async (args) => ({ publishedJson: args.where.key === "email-branding" ? { ...EMAIL_BRANDING, signatureName: "Published Care Team" } : { background: "#edf3fb", band: "#e3edf8", border: "#ceddec", logoUrl: "/published.jpg", showTestimonials: false }, draftJson: { signatureName: "Unpublished" } }) as never);
  const result = await presentEmail({ subject: "Welcome", text: "Hi shopper" });
  expect(result.html).toContain("Published Care Team");
  expect(result.html).toContain("https://custom.example/published.jpg");
  expect(result.html).not.toContain("Unpublished");
  expect(result.replyTo).toBe("care@custom.example");
});
it("uses branded defaults when signature and appearance are not published", async () => {
  find.mockResolvedValue(null);
  const result = await presentEmail({ subject: "Welcome", text: "Hi shopper" });
  expect(result.text).toContain("The Custom Exchange Team");
  expect(result.html).toContain("/brand/abundance-exchange-logo.jpg");
});
