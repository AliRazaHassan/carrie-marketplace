import { expect, test } from "@playwright/test";

test("product-page add updates the guest cart badge and drawer without a reload", async ({ page }) => {
  await page.goto("/products/foldable-push-up-board");
  const cart = page.getByTestId("header-cart");
  await expect(cart).toHaveAttribute("aria-label", "Cart, 0 items");
  await page.getByTestId("add-to-cart").click();
  await expect(cart).toHaveAttribute("aria-label", "Cart, 1 item");
  await cart.click();
  const bag = page.getByRole("dialog", { name: "Your bag", exact: true });
  await expect(bag).toBeVisible();
  await expect(bag.getByText("Foldable Push-Up Board", { exact: true })).toBeVisible();
  await expect(bag.getByText("Your bag is empty. Add something you love.")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(cart).toHaveAttribute("aria-label", "Cart, 1 item");
});
