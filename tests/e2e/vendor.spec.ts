import { expect, test } from "@playwright/test";
import { STATE, confirmAction, expectNoHorizontalOverflow, expectToast, snap, uid, vendorVerificationLink } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test.describe("UC-02 to UC-04 vendor application, approval, listing and moderation", () => {
  test("applicant applies, admin approves, vendor lists a product, admin publishes it", async ({ page, browser, viewport }, testInfo) => {
    test.slow();
    const id = uid();
    const store = `E2E Studio ${id}`;
    const title = `E2E Glazed Bowl ${id}`;
    const sku = `E2E-${id}`.toUpperCase();

    // UC-02: application with account creation
    await page.goto("/sell");
    await expectNoHorizontalOverflow(page);
    await page.getByLabel("Your name").fill("Val Vendor");
    await page.getByLabel(/^Email/).fill(`vendor-${id}@example.com`);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByLabel("Store name").fill(store);
    await page.getByLabel("Business name").fill(`${store} LLC`);
    await page.getByLabel("Shop support email").fill(`vendor-${id}@example.com`);
    await page.getByRole("button", { name: "Fitness Equipment", exact: true }).click();
    await page.getByLabel("Describe your products").fill("Compact home-fitness accessories for small apartments and travel kits.");
    await page.getByRole("checkbox").check();
    await snap(page, testInfo, "vendor-apply");
    await page.getByTestId("vendor-apply-submit").click();
    await page.waitForURL(/\/vendor\?applied=1/);
    await expect(page.getByText("Application received")).toBeVisible();
    // Not approved yet: product tools are unavailable
    await page.goto("/vendor/products/new");
    await expect(page).not.toHaveURL(/\/vendor\/products\/new/);

    // UC-03: admin reviews and approves
    const admin = await browser.newContext({ storageState: STATE.admin, ...(viewport ? { viewport } : {}) });
    const adminPage = await admin.newPage();
    await adminPage.goto("/admin/vendors?status=pending");
    await adminPage.getByRole("link", { name: store }).click();
    await expect(adminPage.getByTestId("vendor-actions")).toBeVisible();
    await confirmAction(adminPage, /^Approve$/, "Approve");
    await expectToast(adminPage, "Vendor approved");

    await page.goto("/vendor/products/new");
    await expect(page).toHaveURL(/\/account/);
    await page.goto(await vendorVerificationLink(`vendor-${id}@example.com`));
    await page.getByRole("button", { name: "Verify email", exact: true }).click();
    await expect(page.getByText("Your email address is verified.", { exact: true })).toBeVisible();

    // UC-04: approved vendor creates a product with variants and an uploaded image
    await page.goto("/vendor/products/new");
    await page.getByLabel(/^Title/).fill(title);
    await page.getByLabel("Category").selectOption({ label: "Fitness Equipment" });
    await page.getByLabel(/^Description/).fill("A compact training accessory for home floors, with a non-slip base and travel-friendly size.");
    await page.locator("#v-name-0").fill("Standard");
    await page.locator("#v-sku-0").fill(sku);
    await page.locator("#v-price-0").fill("48.00");
    await page.locator("#v-stock-0").fill("7");
    await page.locator('input[type="file"]').setInputFiles({ name: "gear.png", mimeType: "image/png", buffer: PNG });
    await expect(page.locator("#im-alt-0")).toBeVisible();
    await page.locator("#im-alt-0").fill("Training accessory on a white background");
    await page.getByTestId("save-product").click();
    await page.waitForURL(/\/vendor\/products\/c[a-z0-9]+$/);
    await expect(page.getByTestId(`stock-${sku}`)).toHaveText("7");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expectToast(page, "Submitted for review");
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "vendor-product");

    // Not public until moderated
    const productSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    expect((await adminPage.request.get(`/products/${productSlug}`)).status()).toBe(404);

    await adminPage.goto("/admin/products?status=PENDING_REVIEW");
    const row = adminPage.getByTestId("admin-product-row").filter({ hasText: title });
    await row.getByRole("button", { name: "Approve" }).click();
    await expectToast(adminPage, "Product approved");
    await admin.close();

    await page.goto(`/products/${productSlug}`);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByTestId("price")).toContainText("$48.00");
  });

  test("stock adjustments are recorded with history", async ({ browser, viewport }) => {
    const ctx = await browser.newContext({ storageState: STATE.vendor, ...(viewport ? { viewport } : {}) });
    const page = await ctx.newPage();
    await page.goto("/vendor/products");
    await page.getByRole("link", { name: "Resistance Band Set" }).first().click();
    const stock = page.getByTestId("stock-PFC-BAND-5");
    const before = Number(await stock.textContent());
    await page.getByLabel("Adjust by").fill("3");
    await page.getByLabel("Note", { exact: true }).fill("E2E restock");
    await page.getByRole("button", { name: "Adjust", exact: true }).click();
    await expectToast(page, `Stock is now ${before + 3}`);
    await expect(stock).toHaveText(String(before + 3));
    await expect(page.getByText("E2E restock").first()).toBeVisible();
    await ctx.close();
  });
});

