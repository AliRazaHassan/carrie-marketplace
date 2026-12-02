import { expect, test } from "@playwright/test";
import { STATE, expectNoHorizontalOverflow } from "./helpers";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
test("admin can inspect customization and edit a private email draft", async ({
  browser,
  viewport,
}) => {
  const ctx = await browser.newContext({
    storageState: STATE.admin,
    ...(viewport ? { viewport } : {}),
  });
  const page = await ctx.newPage();
  await page.goto("/admin/customize/mail.user.registered");
  await expect(page.getByLabel("Email subject")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByLabel("Email subject").fill("Draft welcome {{name}}");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByText("Draft saved. Customers still see the published version."),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Email subject")).toHaveValue(
    "Draft welcome {{name}}",
  );
  await page.goto("/admin/homepage");
  await expect(
    page.getByRole("link", { name: "Preview homepage draft" }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await ctx.close();
});
test("vendor uploads a durable shop image and buyer cannot upload", async ({
  browser,
  viewport,
}) => {
  const ctx = await browser.newContext({
    storageState: STATE.vendor,
    ...(viewport ? { viewport } : {}),
  });
  const page = await ctx.newPage();
  await page.goto("/vendor/settings");
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles({
    name: "shop-logo.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(
    page.locator('img[src^="/uploads/vendors/"]').first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Store settings saved" })
      .first(),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByAltText("Logo preview")).toBeVisible();
  const uploaded = await page
    .locator('img[src^="/uploads/vendors/"]')
    .first()
    .getAttribute("src");
  expect(uploaded).toBeTruthy();
  const response = await page.request.get(uploaded!);
  expect(response.status()).toBe(200);
  expect(await response.body()).toEqual(PNG);
  const buyer = await browser.newContext({ storageState: STATE.customer });
  const denied = await buyer.request.post("/api/uploads", {
    multipart: {
      file: { name: "shop.png", mimeType: "image/png", buffer: PNG },
    },
  });
  expect(denied.status()).toBe(403);
  await buyer.close();
  await ctx.close();
});

test('admin publishes an informational page and redirects an old URL',async({browser,viewport})=>{
 const ctx=await browser.newContext({storageState:STATE.admin,...(viewport?{viewport}:{})});const page=await ctx.newPage();
 const slug=`audit-${Date.now().toString(36)}`;const title=`Marketplace guide ${slug}`;
 const created=await page.request.post('/api/admin/pages',{data:{slug,title,summary:'Information for our shoppers',body:'Independent vendors ship their own products and provide tracking.'}});expect(created.status()).toBe(200);
 const publicPage=await browser.newPage();await publicPage.goto(`/pages/${slug}`);await expect(publicPage.getByRole('heading',{name:title})).toHaveCount(0);
 await page.goto(`/admin/customize/page.${slug}`);await page.getByRole('button',{name:'Publish these edits',exact:true}).click();await expect(page.getByText('Published successfully.',{exact:true})).toBeVisible();
 await publicPage.goto(`/pages/${slug}`);await expect(publicPage.getByRole('heading',{name:title})).toBeVisible();
 await page.goto('/admin/customize/redirects');await page.getByLabel('Old path 1',{exact:true}).fill(`/old-${slug}`);await page.getByLabel('New path 1',{exact:true}).fill(`/pages/${slug}`);const saved=page.waitForResponse(r=>r.url().includes('/api/admin/customize/redirects')&&r.request().method()==='PUT');await page.getByRole('button',{name:'Publish these edits',exact:true}).click();expect((await saved).status()).toBe(200);await expect(page.getByText('Published successfully.',{exact:true}).last()).toBeVisible();
 await publicPage.goto(`/old-${slug}`);await expect(publicPage).toHaveURL(new RegExp(`/pages/${slug}$`));await expect(publicPage.getByRole('heading',{name:title})).toBeVisible();
 await publicPage.close();await ctx.close();
});
