import { test as setup } from "@playwright/test";
import { ADMIN, CUSTOMER, STATE, VENDOR, VENDOR_B, login } from "./helpers";

for (const [name, who, file] of [["admin", ADMIN, STATE.admin], ["vendor", VENDOR, STATE.vendor], ["vendor B", VENDOR_B, STATE.vendorB], ["customer", CUSTOMER, STATE.customer]] as const) {
  setup(`sign in as ${name}`, async ({ page }) => {
    await login(page, who.email, who.password);
    await page.context().storageState({ path: file });
  });
}
