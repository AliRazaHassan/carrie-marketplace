import { expect, test } from "@playwright/test";
import { STATE, embeddedPaymentFixture, expectToast } from "./helpers";

test("card form stays on the checkout site after shipping is confirmed", async ({ browser, viewport }) => {
  const restore = await embeddedPaymentFixture();
  const context = await browser.newContext({ storageState: STATE.customer, ...(viewport ? { viewport } : {}) });
  const page = await context.newPage();
  try {
    await page.route("https://js.stripe.com/v3/", route => route.fulfill({ contentType: "application/javascript", body: `window.Stripe = function(key) { if(key !== 'pk_test_fixture') throw Error('wrong public key'); return { initEmbeddedCheckout: async function(options) { if(options.clientSecret !== 'cs_test_secret_fixture') throw Error('wrong session'); let frame; return {mount: function(target) {frame=document.createElement('iframe'); frame.id='stripe-ui-fixture'; frame.title='Secure payment test frame'; frame.style.width='100%'; frame.srcdoc='<label>Card number<input name="cardnumber" /></label><button>Pay now</button>'; target.appendChild(frame);}, destroy: function() {if(frame) frame.remove();}}; }}; };` }));
    await page.route("**/api/checkout/session", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ orderNumber: "MP-EMBEDDED", checkoutUrl: "/checkout/payment/MP-EMBEDDED", clientSecret: "cs_test_secret_fixture", totalCents: 100 }) }));
    await page.goto("/products/foldable-push-up-board");
    await page.getByTestId("add-to-cart").click();
    await expectToast(page, /Added 1 ×/);
    await page.goto("/checkout");
    await expect(page.getByText("Verify your email before checking out")).toHaveCount(0);
    if (await page.getByLabel("Street address", { exact: true }).count()) {
      await page.getByLabel("Street address", { exact: true }).fill("42 Test Lane");
      await page.getByLabel("City", { exact: true }).fill("Portland");
      await page.getByLabel("State / region", { exact: true }).fill("OR");
      await page.getByLabel("Postal code", { exact: true }).fill("97201");
    }
    await page.getByTestId("place-order").click();
    await expect(page.getByTestId("embedded-card-payment")).toBeVisible();
    await expect(page.frameLocator("#stripe-ui-fixture").getByLabel("Card number")).toBeVisible();
    await expect(page).toHaveURL(/\/checkout\/payment\/MP-EMBEDDED$/);
    expect(new URL(page.url()).hostname).toBe("localhost");
    expect(context.pages()).toHaveLength(1);
    await expect(page.getByTestId("place-order")).toBeDisabled();
  } finally { await context.close(); await restore(); }
});
