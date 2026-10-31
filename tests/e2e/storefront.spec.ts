import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, snap } from "./helpers";

test.describe("SEO surfaces", () => {
  test("robots.txt and sitemap.xml are publicly reachable", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBeTruthy();
    const robotsBody = await robots.text();
    expect(robotsBody).toMatch(/Disallow:\s*\/admin\//i);
    expect(robotsBody).toMatch(/sitemap\.xml/i);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBeTruthy();
    const xml = await sitemap.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/products");
  });
});

test.describe("UC-05 browse, search and filter the catalog", () => {
  test("guest searches and filters; unpublished products stay private", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "home");

    const search = page.getByRole("searchbox", { name: "Search products" });
    await search.fill("yoga");
    await search.press("Enter");
    await page.waitForURL(/\/products\?q=yoga/);
    await expect(page.getByRole("link", { name: "Cork Yoga Mat" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Plant Protein Powder" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.goto("/products?category=supplements-nutrition&sort=price_asc");
    await expect(page.getByRole("link", { name: "Daily Multivitamin" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Cork Yoga Mat" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "catalog-filtered");

    // Draft and pending-review products are never public
    await page.goto("/products?q=journal");
    await expect(page.getByRole("link", { name: "Gratitude Habit Journal" })).toHaveCount(0);
    expect((await page.goto("/products/insulated-training-bottle"))?.status()).toBe(404);
  });
});

test.describe("UC-06 product detail and vendor storefront", () => {
  test("variant selection updates price, sale price, stock and SKU", async ({ page }, testInfo) => {
    await page.goto("/products/adjustable-dumbbell-pair");
    await expect(page.getByRole("heading", { level: 1, name: "Adjustable Dumbbell Pair" })).toBeVisible();
    const price = page.getByTestId("price");
    const stock = page.getByTestId("stock");
    await expect(price).toContainText("$149.00");
    await page.getByRole("button", { name: "5–50 lb" }).click();
    await expect(price).toContainText("$219.00");
    await expect(price).toContainText("$249.00");
    await expect(stock).toContainText("PFC-DB-50");
    await page.getByRole("button", { name: "5–25 lb" }).click();
    await expect(stock).toContainText("PFC-DB-25");
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "product-detail");

    await page.goto("/products/resistance-band-set");
    await expect(page.getByTestId("add-to-cart")).toBeEnabled();
  });

  test("vendor storefront lists only that shop's products", async ({ page }, testInfo) => {
    await page.goto("/vendors/peak-form-co");
    await expect(page.getByRole("heading", { level: 1, name: "Peak Form Co" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Resistance Band Set" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Plant Protein Powder" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "vendor-storefront");
  });
});
