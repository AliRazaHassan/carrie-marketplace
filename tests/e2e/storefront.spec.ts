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
    expect(xml).toContain("/products/foldable-push-up-board");
    expect(xml).not.toContain("/products/insulated-training-bottle");
  });
});

test.describe("UC-05 browse, search and filter the catalog", () => {
  test("guest searches and filters; unpublished products stay private", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const shopCta = page.getByRole("link", { name: "Shop all products", exact: true });
    await expect(shopCta).toBeVisible();
    await expect(shopCta).toHaveCSS("color", "rgb(4, 16, 31)");
    await expect(page.getByRole("heading", { name: "Shop by category" })).toBeVisible();
    if (testInfo.project.name === "mobile") {
      await expect(page.getByRole("heading", { name: "Shop by category" })).toBeInViewport();
    }
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "home");

    const search = page.getByRole("searchbox", { name: "Search products" });
    await search.fill("yoga");
    await search.press("Enter");
    await page.waitForURL(/\/products\?q=yoga/);
    await expect(page.getByRole("link", { name: "Extra-Thick Yoga Mat" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Plant Protein Powder" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.goto("/products?category=supplements-nutrition&sort=price_asc");
    await expect(page.getByRole("link", { name: "Plant Protein Powder" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Extra-Thick Yoga Mat" })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "catalog-filtered");

    // Draft and pending-review products are never public
    await page.goto("/products?q=yoga+socks");
    await expect(page.getByRole("link", { name: "Non-Slip Yoga Socks" })).toHaveCount(0);
    expect((await page.goto("/products/insulated-training-bottle"))?.status()).toBe(404);
  });
});

test.describe("UC-06 product detail and vendor storefront", () => {
  test("browsing products does not fetch quick preview until requested", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "Pointer hover is a desktop interaction");
    const previewRequests: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/products\/[^/?#]+$/.test(new URL(request.url()).pathname)) previewRequests.push(request.url());
    });
    await page.goto("/products?q=yoga");
    const card = page.getByTestId("product-card").first();
    await expect(card).toBeVisible();
    await card.hover();
    // Observe the same interval a hovered card would previously use to start a fetch.
    await page.waitForTimeout(350);
    expect(previewRequests).toHaveLength(0);
    await card.getByRole("button", { name: "Quick view" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect.poll(() => previewRequests.length).toBeGreaterThan(0);
  });

  test("variant selection updates price, sale price, stock and SKU", async ({ page }, testInfo) => {
    await page.goto("/products/foldable-push-up-board");
    await expect(page.getByRole("heading", { level: 1, name: "Foldable Push-Up Board" })).toBeVisible();
    await expect(page.getByText("Ships within 3 business days.")).toBeVisible();
    await expect(page.getByText(/30-day returns if unused/)).toBeVisible();
    const price = page.getByTestId("price");
    const stock = page.getByTestId("stock");
    await expect(price).toContainText("$24.99");
    await page.getByRole("button", { name: "Pro", exact: true }).click();
    await expect(price).toContainText("$34.99");
    await expect(price).toContainText("$41.99");
    await expect(stock).toContainText("PFC-DB-50");
    await page.getByRole("button", { name: "Standard", exact: true }).click();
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
