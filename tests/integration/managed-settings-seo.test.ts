import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";
import { upsertIntegration, listIntegrations, markIntegrationVerified } from "@/features/integrations/service";
import { managedIntegration } from "@/lib/integration-runtime";
import { getConfiguredPaymentProvider } from "@/lib/payments";
import { aiConfigured } from "@/lib/ai/openai";
import { fillMissingProductSeo, updateProductSeo } from "@/features/catalog/seo";
import sitemap from "@/app/sitemap";
import { SmtpProvider } from "@/lib/email/smtp";
import { deliverPending } from "@/features/notifications/service";

beforeEach(resetDb);
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
it("encrypts credentials, applies verified runtime settings and invalidates verification on change", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  const privateKey = "rk_test_" + "a".repeat(99);
  await upsertIntegration(admin, "stripe", { enabled: true, publicConfig: { publishableKey: "" }, secrets: { secretKey: privateKey, webhookSecret: "whsec_" + "b".repeat(64) } });
  const row = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "stripe" } });
  expect(row.secretCiphertext).not.toContain(privateKey);
  expect(row.secretCiphertext!.length).toBeGreaterThan(191);
  expect(JSON.stringify(await listIntegrations(admin))).not.toContain(privateKey);
  await expect(getConfiguredPaymentProvider()).rejects.toMatchObject({ code: "INTEGRATION_UNAVAILABLE" });
  // Represents a successful server-side provider probe; no external API calls in this test.
  await markIntegrationVerified(admin, "stripe", true);
  expect((await getConfiguredPaymentProvider()).name).toBe("stripe");
  await upsertIntegration(admin, "stripe", { secrets: { secretKey: "sk_test_replaced_unit_key" } });
  expect((await managedIntegration("stripe"))?.enabled).toBe(false);
  await markIntegrationVerified(admin, "stripe", true);
  await upsertIntegration(admin, "stripe", { clearSecrets: true });
  expect((await managedIntegration("stripe"))?.enabled).toBe(false);
});
it("blocks non-admin configuration, live key activation and secret/SSRF injection", async () => {
  const buyer = actorOf(await makeUser()); const admin = actorOf(await makeUser("ADMIN"));
  await expect(upsertIntegration(buyer, "ai", { enabled: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
  vi.stubEnv("STRIPE_CONNECT_ALLOW_LIVE", "false");
  await expect(upsertIntegration(admin, "stripe", { secrets: { secretKey: "sk_live_unit" } })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  await expect(upsertIntegration(admin, "stripe", { publicConfig: { secretKey: "never_public" } })).rejects.toThrow();
  await expect(upsertIntegration(admin, "ai", { publicConfig: { model: "gpt-4o-mini", baseUrl: "http://127.0.0.1" } })).rejects.toThrow();
});
it("reads enabled OpenAI settings from admin and keeps disabled mode off", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  await upsertIntegration(admin, "ai", { enabled: true, publicConfig: { model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" }, secrets: { apiKey: "unit_openai_key" } });
  expect(await aiConfigured()).toBe(false);
  await markIntegrationVerified(admin, "ai", true); expect(await aiConfigured()).toBe(true);
  await upsertIntegration(admin, "ai", { enabled: false }); expect(await aiConfigured()).toBe(false);
});
it("fills missing metadata without overwriting custom SEO and excludes noindex products from sitemap", async () => {
  const admin = actorOf(await makeUser("ADMIN")); const vendor = await makeVendor(); const category = await makeCategory();
  const p = await makeProduct(vendor.vendor.id, category.id);
  await updateProductSeo(admin, p.id, { seoTitle: "Custom roller title", seoDescription: null, seoNoIndex: false });
  await fillMissingProductSeo(admin);
  const saved = await db.product.findUniqueOrThrow({ where: { id: p.id } });
  expect(saved.seoTitle).toBe("Custom roller title"); expect(saved.seoDescription).toBeTruthy();
  expect((await sitemap()).some(r => r.url.endsWith(`/products/${p.slug}`))).toBe(true);
  await updateProductSeo(admin, p.id, { seoTitle: saved.seoTitle, seoDescription: saved.seoDescription, seoNoIndex: true });
  expect((await sitemap()).some(r => r.url.endsWith(`/products/${p.slug}`))).toBe(false);
  await expect(updateProductSeo(vendor.actor, p.id, { seoTitle: null, seoDescription: null, seoNoIndex: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
});

it("uses admin SMTP settings and excludes demo recipients during automatic delivery", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  await upsertIntegration(admin, "email", { enabled: true, publicConfig: { provider: "smtp", fromEmail: "care@shop.example", fromName: "Shop",
    smtpHost: "smtp.shop.example", smtpPort: 465, smtpSecure: true, smtpUser: "care@shop.example", autoSend: true }, secrets: { smtpPass: "unit_smtp_password" } });
  await markIntegrationVerified(admin, "email", true);
  const send = vi.spyOn(SmtpProvider.prototype, "send").mockResolvedValue();
  for (const email of ["buyer@real-shop.com", "demo@vendor.example.com"]) {
    await db.notification.create({ data: { toEmail: email, template: "order.shipment_update", subject: "Tracking", body: "Status updated", dedupeKey: email } });
  }
  const result = await deliverPending(25, true);
  expect(result.sent).toBe(1); expect(send).toHaveBeenCalledTimes(1);
  expect((await db.notification.findUniqueOrThrow({ where: { dedupeKey: "demo@vendor.example.com" } })).status).toBe("PENDING");
});
