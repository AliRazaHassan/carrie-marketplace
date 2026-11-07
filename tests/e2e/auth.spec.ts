import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, uid } from "./helpers";

test.describe("UC-01 customer registration and authentication", () => {
  test("registers, signs out, rejects a wrong password and signs back in", async ({ page }) => {
    const email = `e2e-${uid()}@example.com`;
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login\?next=%2Faccount/);

    await page.goto("/register");
    await expectNoHorizontalOverflow(page);
    await page.getByLabel("Full name").fill("Erin Example");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/at least 10 characters/i).first()).toBeVisible();
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/account$/);

    await page.getByTestId("account-menu").click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Wrong-pass-2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Incorrect email or password")).toBeVisible();

    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/account$/);
    await expect(page.getByTestId("account-menu")).toBeVisible();
  });

  test("forgot password shows a non-enumerating confirmation", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel(/email/i).fill("nobody-known@example.com");
    await page.getByRole("button", { name: /send|reset|email/i }).click();
    // Scope to the form notice — bare /sent/ matches hidden "Wellness Essentials" chips.
    await expect(page.getByRole("note").filter({ hasText: /if an account exists for that email/i })).toBeVisible();
    await expect(page.getByText(/not found|no account|doesn't exist/i)).toHaveCount(0);
  });

  test("Google Sign-In is hidden when not connected", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("link", { name: /continue with google/i })).toHaveCount(0);
  });
});
