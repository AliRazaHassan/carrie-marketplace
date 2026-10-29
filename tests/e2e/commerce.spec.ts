import { expect, test, type Browser, type Page } from "@playwright/test";
import { STATE, confirmAction, expectNoHorizontalOverflow, expectToast, snap, uid } from "./helpers";

async function addToCart(page: Page, slug: string, option?: { select?: string; button?: string }) {
  await page.goto(`/products/${slug}`);
  if (option?.select) await page.getByLabel("Option").selectOption({ label: option.select });
  if (option?.button) await page.getByRole("button", { name: option.button, exact: true }).click();
  await page.getByTestId("add-to-cart").click();
  await expectToast(page, /Added 1 ×/);
}

async function asRole(browser: Browser, storageState: string, viewport: { width: number; height: number } | null) {
  const ctx = await browser.newContext({ storageState, ...(viewport ? { viewport } : {}) });
  return { ctx, page: await ctx.newPage() };
}

test.describe("UC-07 to UC-11 multi-vendor purchase, payment, fulfilment and refund", () => {
  test("customer buys from two shops; vendors fulfil their part; a refund is requested and approved", async ({ page, browser, viewport }, testInfo) => {
    test.slow();
    // UC-01/07: a new customer builds a multi-vendor cart
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Jordan Buyer");
    await page.getByLabel("Email").fill(`buyer-${uid()}@example.com`);
    await page.getByLabel("Password").fill("Strong-pass-2026");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(/\/account$/);

    await addToCart(page, "letterpress-notebook", { button: "Dot grid" });
    await addToCart(page, "sea-salt-and-sage-soap", { select: "Single bar" });
    await page.goto("/cart");
    await expect(page.getByText("Paper Fox Press").first()).toBeVisible();
    await expect(page.getByText("Saltmarsh Apothecary").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "cart");

    // UC-07: checkout with server-computed totals; a double click creates only one order
    await page.getByTestId("go-checkout").click();
    await page.waitForURL(/\/checkout$/);
    await page.getByLabel("Street address").fill("42 Test Lane");
    await page.getByLabel("City").fill("Portland");
    await page.getByLabel("State / region").fill("OR");
    await page.getByLabel("Postal code").fill("97201");
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "checkout");
    await page.getByTestId("place-order").dblclick();
    await page.waitForURL(/\/checkout\/sandbox\//);

    // UC-08: payment is confirmed only through the signed webhook path
    await page.getByTestId("sandbox-pay-success").click();
    await page.waitForURL(/\/account\/orders\/MP-[A-Z0-9]+\?paid=1/);
    await expect(page.getByText("Thank you — your order is confirmed")).toBeVisible();
    const orderNumber = page.url().match(/MP-[A-Z0-9]+/)![0];
    await expect(page.getByTestId("vendor-suborder")).toHaveCount(2);
    await snap(page, testInfo, "order-paid");

    await page.goto("/account/orders");
    await expect(page.getByRole("link", { name: orderNumber })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /^MP-/ })).toHaveCount(1);

    // UC-09: the vendor sees only their sub-order and fulfils it
    const vendor = await asRole(browser, STATE.vendorB, viewport);
    await vendor.page.goto("/vendor/orders");
    await vendor.page.getByRole("link", { name: orderNumber }).click();
    await expect(vendor.page.getByText("Letterpress Notebook").first()).toBeVisible();
    await expect(vendor.page.getByText("Sea Salt & Sage Soap")).toHaveCount(0);
    await vendor.page.getByLabel("Carrier").fill("USPS");
    await vendor.page.getByLabel("Tracking number").fill("9400111899223344556677");
    await vendor.page.getByTestId("mark-shipped").click();
    await expectToast(vendor.page, "Marked as shipped");
    await vendor.page.getByTestId("mark-delivered").click();
    await expectToast(vendor.page, "Marked as delivered");
    await expectNoHorizontalOverflow(vendor.page);
    await snap(vendor.page, testInfo, "vendor-order");
    await vendor.ctx.close();

    // UC-10: the customer tracks each shipment separately
    await page.goto(`/account/orders/${orderNumber}`);
    const paperFox = page.getByTestId("vendor-suborder").filter({ hasText: "Paper Fox Press" });
    await expect(paperFox).toContainText("9400111899223344556677");
    await expect(paperFox).toContainText(/Delivered/i);

    // UC-11: return request → admin approval → refund recorded
    await paperFox.getByRole("button", { name: "Request a return / refund" }).click();
    await paperFox.getByLabel("Reason").fill("Arrived with a bent cover (e2e)");
    await paperFox.getByRole("button", { name: "Submit request" }).click();
    await expectToast(page, "Request sent");

    const admin = await asRole(browser, STATE.admin, viewport);
    await admin.page.goto("/admin/refunds");
    const row = admin.page.getByTestId("refund-row").filter({ hasText: orderNumber });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Approve" }).click();
    const dialog = admin.page.locator("dialog[open]");
    await dialog.getByRole("button", { name: "Approve & refund" }).click();
    await expectToast(admin.page, "Refund approved");
    await admin.page.goto("/admin/refunds?tab=processed");
    await expect(admin.page.getByTestId("refund-row").filter({ hasText: orderNumber })).toBeVisible();
    await admin.ctx.close();
  });

  test("a declined payment takes no money and can be retried", async ({ browser, viewport }) => {
    const { ctx, page } = await asRole(browser, STATE.customer, viewport);
    await addToCart(page, "thank-you-card-set");
    await page.goto("/checkout");
    await page.getByTestId("place-order").click();
    await page.waitForURL(/\/checkout\/sandbox\//);
    await page.getByTestId("sandbox-pay-decline").click();
    await page.waitForURL(/declined=1/);
    await expect(page.getByText("Payment was declined")).toBeVisible();

    await page.getByTestId("retry-payment").click();
    await page.waitForURL(/\/checkout\/sandbox\//);
    await page.getByTestId("sandbox-pay-success").click();
    await page.waitForURL(/paid=1/);
    await expect(page.getByText("Thank you — your order is confirmed")).toBeVisible();
    await ctx.close();
  });

  test("an unpaid order can be cancelled by the customer", async ({ browser, viewport }) => {
    const { ctx, page } = await asRole(browser, STATE.customer, viewport);
    await addToCart(page, "lavender-bath-soak");
    await page.goto("/checkout");
    await page.getByTestId("place-order").click();
    await page.waitForURL(/\/checkout\/sandbox\//);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.waitForURL(/cancelled=1/);
    await confirmAction(page, "Cancel order", "Cancel order");
    await expectToast(page, "Order cancelled");
    await expect(page.getByText("This order was cancelled")).toBeVisible();
    await ctx.close();
  });
});
