import { verifyVendorEmail } from "@/features/auth/email-verification";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resolveSession } from "@/lib/auth/sessions";
import { applyAsVendor, changeVendorStatus } from "@/features/vendors/service";
import { adjustStock, archiveProduct, createProduct, moderateProduct, searchProducts, submitProduct, updateProduct } from "@/features/catalog/service";
import { login, registerCustomer } from "@/features/auth/service";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";

const productInput = (categoryId: string, sku = "MUG-BLUE") => ({
  title: "Hand-thrown stoneware mug",
  description: "A sturdy 12oz stoneware mug glazed in ocean blue, dishwasher safe.",
  categoryId,
  tags: ["mug", "ceramic"],
  variants: [
    { name: "Blue / 12oz", sku, options: { color: "Blue", size: "12oz" }, priceCents: 2800, salePriceCents: null, stock: 5, isActive: true },
    { name: "Blue / 16oz", sku: `${sku}-L`, options: { color: "Blue", size: "16oz" }, priceCents: 3200, salePriceCents: 2900, stock: 0, isActive: true },
  ],
  images: [{ url: "/uploads/seed/mug.svg", alt: "Blue mug" }],
});

beforeEach(resetDb);

describe("UC-01 customer registration & authentication", () => {
  it("registers, creates a session, rejects duplicates and wrong passwords", async () => {
    const { user, session } = await registerCustomer({ name: "Ada Buyer", email: "Ada@Example.test", password: "secure-pass-1" });
    expect(user.email).toBe("ada@example.test");
    expect(user.passwordHash).not.toContain("secure-pass-1");
    const actor = await resolveSession(session.token);
    expect(actor?.role).toBe("CUSTOMER");
    expect(await db.notification.count({ where: { template: "user.registered", userId: user.id } })).toBe(1);
    await expect(registerCustomer({ name: "Ada", email: "ada@example.test", password: "secure-pass-1" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(login({ email: "ada@example.test", password: "wrong-pass-1" })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(login({ email: "nobody@example.test", password: "wrong-pass-1" })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    const ok = await login({ email: "ada@example.test", password: "secure-pass-1" });
    expect(ok.user.id).toBe(user.id);
  });

  it("locks the account after repeated failures", async () => {
    await registerCustomer({ name: "Bob", email: "bob@example.test", password: "secure-pass-1" });
    for (let i = 0; i < 8; i++) await login({ email: "bob@example.test", password: "nope-nope-1" }).catch(() => undefined);
    await expect(login({ email: "bob@example.test", password: "secure-pass-1" })).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("stores non-Latin names and text (database must be UTF-8)", async () => {
    const name = "Zoë Łukasz 李明 → ☕";
    const { user } = await registerCustomer({ name, email: "zoe@example.test", password: "secure-pass-1" });
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe(name);
  });

  it("rejects weak passwords and invalid input", async () => {
    await expect(registerCustomer({ name: "C", email: "c@example.test", password: "short" })).rejects.toThrow();
    await expect(registerCustomer({ name: "Carl", email: "not-an-email", password: "secure-pass-1" })).rejects.toThrow();
  });
});

describe("UC-02/03 vendor application and approval", () => {
  it("applies, gets pending status, is approved by admin, becomes active on first publish", async () => {
    const admin = await makeUser("ADMIN");
    const cat = await makeCategory("Home & Kitchen");
    const { vendor, user, session } = await applyAsVendor(null, {
      name: "Vera Vendor",
      email: "vera@example.test",
      password: "secure-pass-1",
      storeName: "Vera's Pottery",
      businessName: "Vera Pottery LLC",
      businessType: "company",
      country: "us",
      supportEmail: "help@vera.test",
      productCategories: ["Home & Kitchen"],
      productSummary: "Handmade stoneware mugs, bowls and planters fired in our studio.",
      agreeToTerms: true,
    });
    expect(vendor.status).toBe("APPLIED");
    expect(vendor.slug).toBe("vera-s-pottery");
    expect(user.role).toBe("VENDOR");
    let actor = (await resolveSession(session.token))!;
    expect(actor.vendorStatus).toBe("APPLIED");
    await expect(createProduct(actor, productInput(cat.id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.notification.count({ where: { template: "admin.vendor_applied" } })).toBe(1);

    await expect(changeVendorStatus(actorOf(user, vendor), vendor.id, { status: "APPROVED" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(changeVendorStatus(actorOf(admin), vendor.id, { status: "REJECTED" })).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await changeVendorStatus(actorOf(admin), vendor.id, { status: "APPROVED", reason: "Great fit" });
    await expect(changeVendorStatus(actorOf(admin), vendor.id, { status: "APPROVED" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.auditLog.count({ where: { entityId: vendor.id, action: "vendor.status_change" } })).toBe(1);

    actor = (await resolveSession(session.token))!;
    expect(actor.vendorStatus).toBe("APPROVED");

    await expect(createProduct(actor, productInput(cat.id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const verification = await db.notification.findFirstOrThrow({ where: { toEmail: user.email, template: "user.verify_email" } });
    await verifyVendorEmail(new URL((verification.payload as { url: string }).url).hash.slice(1));
    actor = (await resolveSession(session.token))!;
    expect(actor.emailVerified).toBe(true);

    // UC-04/05 product creation and publication with moderation on
    await db.marketplaceSettings.update({ where: { id: 1 }, data: { requireProductModeration: true } });
    const product = await createProduct(actor, productInput(cat.id));
    expect(product!.status).toBe("DRAFT");
    const variants = await db.productVariant.findMany({ where: { productId: product!.id } });
    expect(variants).toHaveLength(2);
    expect(await db.inventoryMovement.count({ where: { reason: "INITIAL" } })).toBe(2);
    expect((await searchProducts({ q: "mug" })).total).toBe(0);

    expect((await submitProduct(actor, product!.id)).status).toBe("PENDING_REVIEW");
    await moderateProduct(actorOf(admin), product!.id, { decision: "approve" });
    expect((await db.vendor.findUniqueOrThrow({ where: { id: vendor.id } })).status).toBe("ACTIVE");

    // UC-06 discovery: search, price filter, sale price, stock
    const found = await searchProducts({ q: "stoneware" });
    expect(found.total).toBe(1);
    expect(found.items[0].minPriceCents).toBe(2800);
    expect(found.items[0].onSale).toBe(true);
    // The 16oz variant's 3200 must not be advertised as the old price of the 2800 one.
    expect(found.items[0].regularPriceCents).toBe(2800);
    // LIKE wildcards in a query are literal text, including when matched against tags.
    expect((await searchProducts({ q: "%" })).total).toBe(0);
    expect((await searchProducts({ q: "ceramic" })).total).toBe(1);
    expect((await searchProducts({ maxPrice: 2000 })).total).toBe(0);
    expect((await searchProducts({ category: cat.slug, inStock: true })).total).toBe(1);

    // Suspension hides products immediately
    await changeVendorStatus(actorOf(admin), vendor.id, { status: "SUSPENDED", reason: "Policy review" });
    expect((await searchProducts({ q: "stoneware" })).total).toBe(0);
    actor = (await resolveSession(session.token))!;
    await expect(createProduct(actor, productInput(cat.id, "MUG-2"))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects duplicate SKUs across the marketplace", async () => {
    const cat = await makeCategory();
    const a = await makeVendor();
    const b = await makeVendor();
    await createProduct(a.actor, productInput(cat.id, "DUP-1"));
    await expect(createProduct(b.actor, productInput(cat.id, "DUP-1"))).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("UC-15 cross-vendor access control", () => {
  it("vendor B cannot read or modify vendor A's products or stock by changing IDs", async () => {
    const cat = await makeCategory();
    const a = await makeVendor();
    const b = await makeVendor();
    const product = await makeProduct(a.vendor.id, cat.id);
    const variant = product.variants[0];
    await expect(updateProduct(b.actor, product.id, productInput(cat.id, "HACK-1"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(archiveProduct(b.actor, product.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(submitProduct(b.actor, product.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(adjustStock(b.actor, variant.id, { delta: -5 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createProduct(b.actor, { ...productInput(cat.id, "IMG-1"), images: [{ url: `/uploads/vendors/${a.vendor.id}/x.png`, alt: "stolen" }] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const unchanged = await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(unchanged.stock).toBe(variant.stock);
  });

  it("stock adjustments are logged and cannot go negative", async () => {
    const cat = await makeCategory();
    const a = await makeVendor();
    const product = await makeProduct(a.vendor.id, cat.id, [{ priceCents: 1000, stock: 3 }]);
    expect((await adjustStock(a.actor, product.variants[0].id, { delta: 7, note: "restock" })).stock).toBe(10);
    await expect(adjustStock(a.actor, product.variants[0].id, { delta: -11 })).rejects.toMatchObject({ code: "CONFLICT" });
    const moves = await db.inventoryMovement.findMany({ where: { variantId: product.variants[0].id } });
    expect(moves.map((m) => [m.delta, m.stockAfter])).toEqual([[7, 10]]);
  });
});
