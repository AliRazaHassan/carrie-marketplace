import { expect, type Page, type TestInfo } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { E2E_DATABASE_URL } from "../../playwright.config";

export const PASSWORD = "DemoPass-2026!";
export const ADMIN = { email: "admin@example.com", password: process.env.SEED_ADMIN_PASSWORD || "AdminPass-2026!" };
export const VENDOR = { email: "jordan@peak-form.example.com", password: PASSWORD, slug: "peak-form-co" };
export const VENDOR_B = { email: "priya@vital-roots.example.com", password: PASSWORD };
export const CUSTOMER = { email: "ava@example.com", password: PASSWORD };

export const STATE = {
  admin: "test-results/.auth/admin.json",
  vendor: "test-results/.auth/vendor.json",
  vendorB: "test-results/.auth/vendor-b.json",
  customer: "test-results/.auth/customer.json",
};

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Fails if the page scrolls horizontally (layout wider than the viewport). */
export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(scrollWidth, `page is ${scrollWidth}px wide in a ${clientWidth}px viewport`).toBeLessThanOrEqual(clientWidth + 1);
}

export async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

/** Waits for a toast with the given text (toasts are only shown after the server confirmed success). */
export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.getByRole("status").filter({ hasText: text }).first()).toBeVisible();
}

/** Opens an ActionButton confirmation dialog and confirms it. */
export async function confirmAction(page: Page, buttonName: string | RegExp, confirmName: string | RegExp, reason?: string) {
  await page.getByRole("button", { name: buttonName }).first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  if (reason) await dialog.locator("textarea").fill(reason);
  await dialog.getByRole("button", { name: confirmName }).click();
  await expect(dialog).toBeHidden();
}

export const isMobile = (testInfo: TestInfo) => testInfo.project.name === "mobile";

/** Ensures a vendor has enough cleared balance for a payout (desktop+mobile share one E2E DB). */
export async function ensureVendorPayoutBalance(vendorEmail: string, needCents: number) {
  const db = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  try {
    const vendor = await db.vendor.findFirst({ where: { owner: { email: vendorEmail } }, select: { id: true } });
    if (!vendor) throw new Error(`Vendor not found for ${vendorEmail}`);
    const rows = await db.$queryRaw<{ cleared: bigint | null }[]>`
      SELECT SUM(CASE WHEN availableAt <= NOW(3) THEN netCents ELSE 0 END) AS cleared
      FROM VendorLedgerEntry WHERE vendorId = ${vendor.id}`;
    const reserved = await db.payout.aggregate({
      where: { vendorId: vendor.id, status: { in: ["PENDING", "APPROVED"] } },
      _sum: { amountCents: true },
    });
    const available = Number(rows[0]?.cleared ?? 0) - (reserved._sum.amountCents ?? 0);
    if (available >= needCents) return;
    const credit = needCents - available + 100;
    await db.vendorLedgerEntry.create({
      data: {
        vendorId: vendor.id,
        type: "ADJUSTMENT",
        grossCents: credit,
        commissionCents: 0,
        netCents: credit,
        memo: "E2E payout balance top-up",
        availableAt: new Date(0),
        dedupeKey: `e2e-payout-topup-${uid()}`,
      },
    });
  } finally {
    await db.$disconnect();
  }
}

/** Read the actual queued verification email from the isolated E2E database. */
export async function vendorVerificationLink(email: string) {
  const db = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  try {
    const message = await db.notification.findFirstOrThrow({ where: { toEmail: email, template: "user.verify_email" }, orderBy: { createdAt: "desc" } });
    return (message.payload as { url: string }).url;
  } finally { await db.$disconnect(); }
}

/** Temporarily configure a dummy Stripe renderer in the isolated E2E database.
 * The browser intercepts session creation and Stripe.js; no Stripe API is called.
 */
export async function embeddedPaymentFixture() {
  const { loadEnvConfig } = await import("@next/env");
  loadEnvConfig(process.cwd());
  const { encryptSecret } = await import("../../src/lib/secrets");
  const db = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  const prior = await db.integrationSetting.findUnique({ where: { provider: "stripe" } });
  const encrypted = encryptSecret(JSON.stringify({ secretKey: "sk_test_fixture", webhookSecret: "whsec_fixture" }));
  const data = { enabled: true, status: "CONNECTED" as const, publicConfig: { managed: true, publishableKey: "pk_test_fixture" }, secretCiphertext: encrypted.ciphertext, secretNonce: encrypted.nonce };
  await db.integrationSetting.upsert({ where: { provider: "stripe" }, create: { provider: "stripe", ...data }, update: data });
  return async () => {
    try {
      if (prior) await db.integrationSetting.update({ where: { provider: "stripe" }, data: { enabled: prior.enabled, status: prior.status, publicConfig: prior.publicConfig as import("@prisma/client").Prisma.InputJsonValue, secretCiphertext: prior.secretCiphertext, secretNonce: prior.secretNonce, lastError: prior.lastError, lastVerifiedAt: prior.lastVerifiedAt, updatedById: prior.updatedById } });
      else await db.integrationSetting.deleteMany({ where: { provider: "stripe" } });
    } finally { await db.$disconnect(); }
  };
}
