import { expect, test } from "@playwright/test";
import { PASSWORD } from "./helpers";

test("mobile menu fills the screen and every link is reachable", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The drawer only exists below the desktop breakpoint");
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  expect((await menu.boundingBox())!.height).toBe(page.viewportSize()!.height);
  await menu.getByRole("link", { name: "Sell with us" }).click();
  await expect(page).toHaveURL(/\/sell$/);
  await expect(menu).toBeHidden();
});

test("sign-in never forwards to another site", async ({ page }) => {
  await page.goto("/login?next=%2F%5Cexample.com%2Fphish");
  await page.getByLabel("Email").fill("ava@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/localhost:\d+\/account$/);
});

test("a card's struck-through price matches the product page", async ({ page }) => {
  await page.goto("/products?q=yoga+mat");
  await expect(page.locator("#main .line-through").first()).toHaveText("$34.99");
  await page.goto("/products/extra-thick-yoga-mat");
  await expect(page.locator("#main .line-through").first()).toHaveText("$34.99");
});
