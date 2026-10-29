import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, snap } from "./helpers";

test.describe("UC-05 browse, search and filter the catalog", () => {
  test("guest searches and filters; unpublished products stay private", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "home");

    const search = page.getByRole("searchbox", { name: "Search products" });
    await search.fill("mug");
    await search.press("Enter");
    await page.waitForURL(/\/products\?q=mug/);
    await expect(page.getByRole("link", { name: "Speckled Stoneware Mug" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Merino Throw Blanket" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.goto("/products?category=bath-body&sort=price_asc");
    await expect(page.getByRole("link", { name: "Sea Salt & Sage Soap" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Speckled Stoneware Mug" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "catalog-filtered");

    // Draft and pending-review products are never public
    await page.goto("/products?q=calendar");
    await expect(page.getByRole("link", { name: "Desk Calendar 2027" })).toHaveCount(0);
    expect((await page.goto("/products/bud-vase-trio"))?.status()).toBe(404);
  });
});

test.describe("UC-06 product detail and vendor storefront", () => {
  test("variant selection updates price, sale price, stock and SKU", async ({ page }, testInfo) => {
    await page.goto("/products/speckled-stoneware-mug");
    await expect(page.getByRole("heading", { level: 1, name: "Speckled Stoneware Mug" })).toBeVisible();
    const price = page.getByTestId("price");
    const stock = page.getByTestId("stock");
    await expect(price).toContainText("$34.00");
    await page.getByRole("button", { name: "Charcoal" }).click();
    await expect(price).toContainText("$29.00");
    await expect(price).toContainText("$36.00");
    await expect(stock).toContainText("JCS-MUG-CHR");
    await page.getByRole("button", { name: "Sea glass" }).click();
    await expect(stock).toContainText("Only 3 left");
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "product-detail");

    await page.goto("/products/hanging-planter");
    await page.getByRole("button", { name: "Large" }).click();
    await expect(page.getByTestId("stock")).toContainText("Out of stock");
    await expect(page.getByTestId("add-to-cart")).toBeDisabled();
    await expect(page.getByTestId("add-to-cart")).toHaveText("Sold out");
  });

  test("vendor storefront lists only that shop's products", async ({ page }, testInfo) => {
    await page.goto("/vendors/juniper-clay-studio");
    await expect(page.getByRole("heading", { level: 1, name: "Juniper Clay Studio" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Speckled Stoneware Mug" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Letterpress Notebook" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "vendor-storefront");
  });
});
