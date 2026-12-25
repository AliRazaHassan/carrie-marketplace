import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { E2E_DATABASE_URL } from "../../playwright.config";
import { STATE, expectNoHorizontalOverflow } from "./helpers";

test("admin drafts and publishes a dismissible, session-capped offer on desktop and mobile", async ({browser,viewport}) => {
  const db=new PrismaClient({datasources:{db:{url:E2E_DATABASE_URL}}});
  const admin=await browser.newContext({storageState:STATE.admin,...(viewport?{viewport}:{})});
  const guest=await browser.newContext({... (viewport?{viewport}:{})});
  const page=await admin.newPage();const shopper=await guest.newPage();
  try {
    await page.goto("/admin/customize/popup");
    await expect(page.getByLabel("Enable popup")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByLabel("Enable popup").check();
    await page.getByLabel("Heading",{exact:true}).fill("A test wellness announcement");
    await page.getByLabel("Message",{exact:true}).fill("Browse our latest independent wellness makers.");
    await page.getByLabel("Delay after page opens").fill("0");
    await page.getByRole("button",{name:"Save draft",exact:true}).click();
    await expect(page.getByText("Draft saved. Customers still see the published version.")).toBeVisible();
    await shopper.goto("/");await expect(shopper.getByRole("dialog",{name:"A test wellness announcement"})).toBeHidden();
    await page.getByRole("button",{name:"Publish these edits",exact:true}).click();
    await expect(page.getByText("Published successfully.",{exact:true})).toBeVisible();
    await shopper.reload();const popup=shopper.getByRole("dialog",{name:"A test wellness announcement"});
    await expect(popup).toBeVisible();await expectNoHorizontalOverflow(shopper);
    await expect(popup.getByRole("link",{name:"Explore products"})).toHaveAttribute("href","/products");
    await expect(popup.getByRole("button",{name:"Close offer"})).toBeFocused();
    await shopper.keyboard.press("Escape");await expect(popup).toBeHidden();
    expect(await shopper.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith("ae-offer:")))).toBe(true);
    await shopper.reload();await expect(popup).toBeHidden();
    await shopper.goto("/login");await expect(popup).toBeHidden();
    // Let the first publish's toast clear, so the next one can only come from the second publish.
    await expect(page.getByText("Published successfully.",{exact:true})).toBeHidden();
    await page.getByLabel("Enable popup").uncheck();await page.getByRole("button",{name:"Publish these edits",exact:true}).click();
    await expect(page.getByText("Published successfully.",{exact:true})).toBeVisible();
    await shopper.reload();await expect(popup).toBeHidden();
  } finally { await db.siteDocument.deleteMany({where:{key:"popup"}});await db.$disconnect();await admin.close();await guest.close(); }
});
