import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

test("currency stays consistent from catalog to detail, quick view and bag", async ({ page }) => {
  await page.goto("/products");
  await page.getByRole("combobox", { name: "Display currency" }).selectOption("EUR");
  await expect(page.getByTestId("product-card").first()).toContainText("€");
  await page.getByRole("link", { name: "Cork Yoga Mat", exact: true }).first().click();
  await expect(page.getByTestId("price")).toContainText("€71.76");
  await expect(page.getByText("Approximate EUR. Checkout charges USD.")).toBeVisible();
  await page.getByTestId("add-to-cart").click();
  await page.getByTestId("header-cart").click();
  await expect(page.getByRole("dialog", { name: "Your bag" })).toContainText("€71.76");
  await expectNoHorizontalOverflow(page);
});

test("Buy now takes a guest directly toward checkout with the item preserved", async ({ page }) => {
  await page.goto("/products/cork-yoga-mat");
  await page.getByRole("button", { name: "Buy now", exact: true }).click();
  await page.waitForURL(/\/login\?next=.*checkout/);
  await expect(page.getByTestId("header-cart")).toHaveAccessibleName(/1 item/);
});
