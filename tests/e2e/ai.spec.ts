import { expect, test } from "@playwright/test";
import { STATE, confirmAction, expectNoHorizontalOverflow, expectToast, snap, uid } from "./helpers";

test.describe("UC-13 AI shopping assistant (catalog-grounded)", () => {
  test("answers with real listings and links to them", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByTestId("ai-open").click();
    const panel = page.getByTestId("ai-panel");
    await expect(panel).toBeVisible();
    await panel.getByLabel("Message").fill("yoga mat under $100");
    await panel.getByRole("button", { name: "Send" }).click();
    const card = panel.getByRole("link", { name: /Extra-Thick Yoga Mat/ });
    await expect(card).toBeVisible();
    await expect(panel.getByText(/Catalog search/i)).toBeVisible();
    await expect(panel.getByRole("link", { name: /Plant Protein Powder/ })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "ai-assistant");
    await card.click();
    await expect(page).toHaveURL(/\/products\/extra-thick-yoga-mat/);
  });

  test("compares a recovery shortlist and adds a selected variant through quick view", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("ai-open").click();
    const panel = page.getByTestId("ai-panel");
    await panel.getByRole("button", { name: "Recovery tools under $50" }).click();
    await expect(panel.getByRole("button", { name: "Compare the first two" })).toBeVisible();
    await panel.getByRole("button", { name: "Compare the first two" }).click();
    await expect(panel.getByText(/Lowest in-stock item price/)).toBeVisible();
    await panel.getByRole("button", { name: "Choose the cheaper one" }).click();
    await expect(panel.getByText(/to select a variant and confirm Add to cart/)).toBeVisible();
    await panel.getByRole("button", { name: /^Choose options for / }).last().click();
    const product = page.getByRole("dialog");
    await expect(product.getByRole("button", { name: "Add to bag", exact: true })).toBeEnabled();
    await product.getByRole("button", { name: "Add to bag", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Your bag" })).toBeVisible();
  });

  test("uses the current listing for shipping and returns", async ({ page }) => {
    await page.goto("/products/foldable-push-up-board");
    await page.getByTestId("ai-open").click();
    const panel = page.getByTestId("ai-panel");
    await panel.getByRole("button", { name: "Show shipping & returns" }).click();
    await expect(panel.getByText(/Shipping: Ships within 3 business days/)).toBeVisible();
    await expect(panel.getByText(/Returns: 30-day returns/)).toBeVisible();
  });

  test("does not invent products that are not in the catalog", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("ai-open").click();
    const panel = page.getByTestId("ai-panel");
    await panel.getByLabel("Message").fill("titanium mountain bike");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.locator("p").filter({ hasText: /couldn.t find|no (matching )?products|didn.t find/i }).first()).toBeVisible();
    await expect(panel.getByRole("link", { name: /bike/i })).toHaveCount(0);
  });

  test("escalates to human support when requested", async ({ page }) => {
    await page.goto("/chat");
    const panel = page.getByTestId("ai-panel");
    await expect(panel).toBeVisible();
    await panel.getByLabel("Message").fill("Please connect me with a human agent");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByText(/human support|support team|agent will/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(panel.getByText(/Human support queue/i)).toBeVisible();
  });

  test("rejects executable chat attachments", async ({ page }) => {
    await page.goto("/chat");
    const panel = page.getByTestId("ai-panel");
    await panel.getByLabel("Message").fill("hi");
    await panel.getByRole("button", { name: "Send" }).click();
    // Wait for the greeting reply (not the header "Catalog search" label — that races the upload).
    await expect(panel.getByText(/Tell me what you're shopping for/i)).toBeVisible({ timeout: 15_000 });
    await expect(panel.getByRole("button", { name: "Attach file" })).toBeEnabled();

    const responsePromise = page.waitForResponse(
      (r) => r.url().includes("/api/chat/attachments") && r.request().method() === "POST",
      { timeout: 15_000 },
    );
    await panel.locator('input[type="file"]').setInputFiles({
      name: "payload.exe",
      mimeType: "application/octet-stream",
      buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]),
    });
    const res = await responsePromise;
    expect(res.ok()).toBeFalsy();
    await expect(panel.getByText(/Executable files are not allowed|Allowed types/i)).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("UC-14 AI vendor recruitment with human-approved outreach", () => {
  test.use({ storageState: STATE.admin });

  test("lead is scored with evidence; the draft needs approval and is only recorded as sent manually", async ({ page }, testInfo) => {
    const name = `E2E Lead ${uid()}`;
    await page.goto("/admin/recruitment");
    await expect(page.getByText("Automatic web discovery is not connected")).toBeVisible();
    await page.getByLabel("Business name").fill(name);
    await page.getByLabel("Where you found them (URL)").fill(`https://${name.toLowerCase().replace(/\s+/g, "-")}.test/shop`);
    await page.getByLabel("Public contact email").fill("hello@lead.test");
    await page.getByLabel("Category", { exact: true }).fill("Ceramics");
    await page.getByLabel("Description").fill("Fictitious e2e lead that makes handmade ceramic tableware.");
    await page.getByRole("button", { name: "Add lead" }).click();
    await expectToast(page, "Lead added");
    await page.waitForURL(/\/admin\/recruitment\/c[a-z0-9]+$/);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText(/Fit score \d+\/100/)).toBeVisible();
    await expect(page.getByText(/Entered by admin from https:\/\//)).toBeVisible();

    await page.getByRole("button", { name: "Generate draft" }).click();
    await expectToast(page, "Draft created");
    const draft = page.getByTestId("outreach-draft").first();
    await expect(draft).toContainText("Draft");
    // Without an email provider there is no automatic send — only approval and manual recording
    await expect(draft.getByRole("button", { name: "Send email" })).toHaveCount(0);
    await draft.getByRole("button", { name: "Approve" }).click();
    await expectToast(page, "Draft approved");
    await expect(page.getByTestId("outreach-draft").first().getByRole("button", { name: "Send email" })).toHaveCount(0);
    await confirmAction(page, "Mark as sent manually", "Confirm");
    await expectToast(page, "Recorded as sent");
    await expectNoHorizontalOverflow(page);
    await snap(page, testInfo, "recruitment-lead");
  });
});
