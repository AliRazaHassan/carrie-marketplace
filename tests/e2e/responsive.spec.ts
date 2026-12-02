import { expect, test, type Page } from "@playwright/test";
import { STATE } from "./helpers";

const WIDTHS = [320, 375, 390, 768, 1024, 1440];

/** Static paths plus detail pages discovered from a list page (first link whose href matches). */
const PAGES: {
  role: keyof typeof STATE | "guest";
  paths: string[];
  details?: { from: string; href: RegExp }[];
}[] = [
  {
    role: "guest",
    paths: [
      "/",
      "/products",
      "/products/foldable-push-up-board",
      "/vendors",
      "/vendors/peak-form-co",
      "/cart",
      "/sell",
      "/login",
      "/support",
    ],
  },
  {
    role: "customer",
    paths: [
      "/account",
      "/account/orders",
      "/account/addresses",
      "/account/support",
    ],
    details: [{ from: "/account/orders", href: /^\/account\/orders\/MP-/ }],
  },
  {
    role: "vendor",
    paths: [
      "/vendor",
      "/vendor/products",
      "/vendor/products/new",
      "/vendor/orders?status=all",
      "/vendor/earnings",
      "/vendor/inquiries",
      "/vendor/settings",
    ],
    details: [
      { from: "/vendor/orders?status=all", href: /^\/vendor\/orders\/c/ },
      { from: "/vendor/products", href: /^\/vendor\/products\/c/ },
    ],
  },
  {
    role: "admin",
    paths: [
      "/admin",
      "/admin/vendors",
      "/admin/products",
      "/admin/orders",
      "/admin/refunds",
      "/admin/payouts",
      "/admin/commissions",
      "/admin/recruitment",
      "/admin/support",
      "/admin/categories",
      "/admin/content",
      "/admin/homepage",
      "/admin/customize",
      "/admin/customize/appearance",
      "/admin/customize/navigation",
      "/admin/customize/policy.privacy",
      "/admin/reviews",
      "/admin/reports",
      "/admin/audit",
      "/admin/settings",
      "/admin/system",
    ],
    details: [
      { from: "/admin/orders", href: /^\/admin\/orders\/MP-/ },
      { from: "/admin/vendors", href: /^\/admin\/vendors\/c/ },
      { from: "/admin/support", href: /^\/admin\/support\/c/ },
      { from: "/admin/recruitment", href: /^\/admin\/recruitment\/c/ },
    ],
  },
];

async function discover(
  page: Page,
  from: string,
  href: RegExp,
): Promise<string> {
  await page.goto(from);
  const hrefs = await page
    .locator("a[href]")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  const found = hrefs.find((h) => href.test(h));
  expect(found, `no link matching ${href} on ${from}`).toBeTruthy();
  return found!;
}

test.describe("Responsive layout at 320–1440px", () => {
  test.beforeEach(({}, testInfo) =>
    test.skip(
      testInfo.project.name !== "desktop",
      "The viewport matrix is driven explicitly; run once.",
    ),
  );

  for (const group of PAGES) {
    test(`${group.role} pages have no horizontal overflow`, async ({
      browser,
    }, testInfo) => {
      test.slow();
      const storage =
        group.role === "guest" ? {} : { storageState: STATE[group.role] };
      const paths = [...group.paths];
      if (group.details) {
        const ctx = await browser.newContext(storage);
        const page = await ctx.newPage();
        for (const d of group.details)
          paths.push(await discover(page, d.from, d.href));
        await ctx.close();
      }
      const failures: string[] = [];
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({
          viewport: { width, height: 900 },
          ...storage,
        });
        const page = await ctx.newPage();
        for (const path of paths) {
          const res = await page.goto(path);
          expect(res?.status(), `${path} @${width}`).toBeLessThan(400);
          const { sw, cw } = await page.evaluate(() => ({
            sw: document.documentElement.scrollWidth,
            cw: document.documentElement.clientWidth,
          }));
          if (sw > cw + 1)
            failures.push(`${path} @${width}px: content ${sw}px wide`);
          if (width === 320 || width === 1440) {
            await testInfo.attach(
              `${group.role}${path.replace(/[/?=&]+/g, "_")}@${width}`,
              {
                body: await page.screenshot({ fullPage: true }),
                contentType: "image/png",
              },
            );
          }
        }
        await ctx.close();
      }
      expect(failures, failures.join("\n")).toEqual([]);
    });
  }
});
