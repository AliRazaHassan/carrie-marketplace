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
