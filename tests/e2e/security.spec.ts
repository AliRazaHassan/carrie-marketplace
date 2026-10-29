import { expect, test } from "@playwright/test";
import { E2E_BASE_URL } from "../../playwright.config";
import { PASSWORD, STATE } from "./helpers";

test.describe("UC-15 permissions, data isolation and tamper resistance", () => {
  test("role-protected areas redirect guests and forbid the wrong role", async ({ browser }) => {
    const guest = await browser.newContext();
    const g = await guest.newPage();
    await g.goto("/admin");
    await expect(g).toHaveURL(/\/login\?next=%2Fadmin/);
    await guest.close();

    const cust = await browser.newContext({ storageState: STATE.customer });
    const c = await cust.newPage();
    for (const path of ["/admin", "/admin/payouts", "/vendor", "/vendor/products"]) {
      await c.goto(path);
      await expect(c, path).toHaveURL(/\/forbidden/);
    }
    expect((await c.request.get("/api/admin/overview")).status()).toBe(403);
    expect((await c.request.get("/api/vendor/products")).status()).toBe(403);
    await cust.close();
  });

  test("a vendor cannot read or change another vendor's products", async ({ browser }) => {
    const a = await browser.newContext({ storageState: STATE.vendor });
    const { products } = await (await a.request.get("/api/vendor/products")).json();
    const target = products[0] as { id: string; variants: { id: string }[] };
    await a.close();

    const b = await browser.newContext({ storageState: STATE.vendorB });
    const page = await b.newPage();
    expect((await page.goto(`/vendor/products/${target.id}`))?.status()).toBe(404);
    const patch = await b.request.patch(`/api/vendor/products/${target.id}`, { data: { title: "Hijacked title" } });
    expect([403, 404, 422]).toContain(patch.status());
    const stock = await b.request.post(`/api/vendor/variants/${target.variants[0].id}/stock`, { data: { delta: 100 } });
    expect([403, 404]).toContain(stock.status());
    await b.close();
  });

  test("a customer cannot open another customer's order", async ({ browser }) => {
    const ben = await browser.newContext();
    await ben.request.post("/api/auth/login", { data: { email: "ben@example.com", password: PASSWORD } });
    const benPage = await ben.newPage();
    await benPage.goto("/account/orders");
    const number = (await benPage.getByRole("link", { name: /^MP-/ }).first().textContent())!.trim();
    await ben.close();

    const ava = await browser.newContext({ storageState: STATE.customer });
    const page = await ava.newPage();
    expect((await page.goto(`/account/orders/${number}`))?.status()).toBe(404);
    expect((await ava.request.post(`/api/orders/${number}`, { data: { action: "cancel_unpaid" } })).status()).toBe(404);
    await ava.close();
  });

  test("client-supplied prices are ignored and cross-site writes are blocked", async ({ browser }) => {
    const ctx = await browser.newContext();
    const { product } = await (await ctx.request.get("/api/products/speckled-stoneware-mug")).json();
    const variant = product.variants.find((v: { sku: string }) => v.sku === "JCS-MUG-OAT");
    const add = await ctx.request.post("/api/cart/items", { data: { variantId: variant.id, quantity: 1, priceCents: 1, unitPriceCents: 1 } });
    expect(add.ok()).toBeTruthy();
    const { cart } = await (await ctx.request.get("/api/cart")).json();
    const line = cart.groups.flatMap((g: { lines: { variantId: string; unitPriceCents: number }[] }) => g.lines).find((l: { variantId: string }) => l.variantId === variant.id);
    expect(line.unitPriceCents).toBe(3400);

    const csrf = await ctx.request.post("/api/cart/items", { headers: { Origin: "https://evil.example" }, data: { variantId: variant.id, quantity: 1 } });
    expect(csrf.status()).toBe(403);
    await ctx.close();
  });

  test("forged payment webhooks are rejected", async ({ request }) => {
    const res = await request.post(`${E2E_BASE_URL}/api/webhooks/payment`, {
      headers: { "content-type": "application/json", "x-sandbox-signature": "t=1,v1=deadbeef" },
      data: JSON.stringify({ id: "evt_forged", type: "checkout.session.completed", data: { sessionId: "sbx_cs_fake", amountCents: 1 } }),
    });
    expect([400, 401, 403]).toContain(res.status());
  });
});
