import { expect, test } from "@playwright/test";
import { STATE, VENDOR_B, ensureVendorPayoutBalance, expectNoHorizontalOverflow, expectToast, snap, uid } from "./helpers";

test.describe("UC-12 commissions, vendor earnings and manual payouts", () => {
  test("vendor requests a payout; admin approves and records the manual transfer", async ({ browser, viewport }, testInfo) => {
    const opts = viewport ? { viewport } : {};
    await ensureVendorPayoutBalance(VENDOR_B.email, 2500);
    const vendorCtx = await browser.newContext({ storageState: STATE.vendorB, ...opts });
    const vendor = await vendorCtx.newPage();
    await vendor.goto("/vendor/earnings");
    await expect(vendor.getByText(/available/i).first()).toBeVisible();
    await vendor.getByLabel(/^Amount/).fill("25.00");
    await vendor.getByRole("button", { name: "Request payout" }).click();
    await expectToast(vendor, "Payout requested");
    await expectNoHorizontalOverflow(vendor);
    await snap(vendor, testInfo, "vendor-earnings");

    const adminCtx = await browser.newContext({ storageState: STATE.admin, ...opts });
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/payouts");
    await expect(admin.getByText("This section records transfers made outside Stripe Connect.")).toBeVisible();
    const row = admin.getByTestId("payout-row").filter({ hasText: "Vital Roots" });
    await row.getByRole("button", { name: "Approve" }).click();
    await expectToast(admin, "Payout approved");
    const reference = `E2E-TRX-${uid()}`;
    await row.getByLabel("Transfer reference").fill(reference);
    await row.getByRole("button", { name: "Record payment (manual)" }).click();
    await expectToast(admin, "Transfer recorded");
    await admin.goto("/admin/payouts?tab=paid");
    await expect(admin.getByTestId("payout-row").filter({ hasText: reference })).toBeVisible();
    await expectNoHorizontalOverflow(admin);

    await vendor.reload();
    await expect(vendor.getByText(reference).first()).toBeVisible();
    await vendorCtx.close();
    await adminCtx.close();
  });

  test("order detail shows the commission snapshot per vendor", async ({ browser, viewport }) => {
    const ctx = await browser.newContext({ storageState: STATE.vendor, ...(viewport ? { viewport } : {}) });
    const page = await ctx.newPage();
    await page.goto("/vendor/orders?status=all");
    await page.getByTestId("vendor-order-row").first().getByRole("link").first().click();
    await expect(page.getByText(/commission/i).first()).toBeVisible();
    await expect(page.getByText(/\(10(\.0+)?%\)/).first()).toBeVisible();
    await ctx.close();
  });
});

test.describe("UC-16 admin command center and reporting", () => {
  test.use({ storageState: STATE.admin });

  test("overview shows live metrics and actionable queues", async ({ page }, testInfo) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.getByText(/sandbox|email not configured|catalog-search/i).first()).toBeVisible();
    await expect(page.getByText("Gross sales")).toBeVisible();
    await expect(page.getByRole("link", { name: /Vendor apps/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "admin-overview");

    await page.getByRole("link", { name: /Vendor apps/ }).click();
    await expect(page).toHaveURL(/\/admin\/vendors\?status=pending/);
    await expect(page.getByRole("link", { name: "Flow Studio Wear" })).toBeVisible();
  });

  test("vendor acquisition stays out of marketplace controls", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.locator('a[href^="/admin/recruitment"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Follow-ups|Vendor recruitment/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Vendor apps/ })).toBeVisible();
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.locator('a[href^="/admin/recruitment"]')).toHaveCount(0);
    await expect(page.getByText("Vendor recruitment", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("settings-marketplace")).toBeVisible();
  });

  test("CSV reports download with real rows", async ({ page }) => {
    for (const type of ["orders", "commissions", "payouts", "reconciliation"]) {
      const res = await page.request.get(`/api/admin/reports/${type}?range=30d`);
      expect(res.status(), type).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/csv");
      const lines = (await res.text()).trim().split("\n");
      expect(lines.length, `${type} has a header and data rows`).toBeGreaterThan(1);
    }
  });

  test("audit log records sensitive actions", async ({ page }) => {
    await page.goto("/admin/audit?q=vendor.status_change");
    await expect(page.getByText("vendor.status_change").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("runtime integration credentials stay masked and product SEO controls are accessible", async ({ page }) => {
    await page.goto("/admin/integrations");
    await expect(page.getByRole("heading", { name: "Stripe vendor payouts" })).toBeVisible();
    await expect(page.getByLabel(/OpenAI API key/)).toHaveAttribute("type", "password");
    await expect(page.getByLabel(/SMTP password/)).toHaveAttribute("type", "password");
    await expect(page.getByLabel(/Automatically transfer cleared vendor earnings/)).toHaveAttribute("type", "checkbox");
    await expectNoHorizontalOverflow(page);
    await page.goto("/admin/seo");
    await expect(page.getByRole("heading", { name: "Product SEO", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Fill missing product metadata" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save SEO" }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

