import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { askAssistant } from "@/features/ai-concierge/service";
import { addToCart } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { actOnDraft, addManualLead, createInviteLink, generateDraft, researchWebsites, updateDraft } from "@/features/vendor-recruitment/service";
import { setContactPermission } from "@/features/vendor-acquisition/compliance";
import { applyAsVendor } from "@/features/vendors/service";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";

beforeEach(async () => {
  await resetDb();
  process.env.AI_PROVIDER = "none";
});

describe("UC-13 AI product discovery (catalog-grounded)", () => {
  it("recommends only real, in-stock products within budget and links to them", async () => {
    const cat = await makeCategory("Home Decor");
    const v = await makeVendor("ACTIVE", "Nest & Ember");
    await makeProduct(v.vendor.id, cat.id, [{ priceCents: 3200, stock: 4 }], "Soy candle gift set");
    await makeProduct(v.vendor.id, cat.id, [{ priceCents: 8900, stock: 2 }], "Linen throw blanket");
    await makeProduct(v.vendor.id, cat.id, [{ priceCents: 2500, stock: 0 }], "Sold out vase");

    const r = await askAssistant(null, "client-1", { message: "Find a gift under $50" });
    expect(r.mode).toBe("catalog-search");
    expect(r.products.map((p) => p.title)).toEqual(["Soy candle gift set"]);
    expect(r.products.every((p) => p.priceCents <= 5000 && p.inStock)).toBe(true);
    expect(r.reply).toContain("Soy candle gift set");
    expect(r.reply).not.toContain("Sold out vase");

    const follow = await askAssistant(null, "client-1", { message: "Which option is cheaper?", conversationId: r.conversationId });
    expect(follow.reply).toMatch(/most affordable/);

    const none = await askAssistant(null, "client-1", { message: "a diamond tiara under $5" });
    expect(none.products).toEqual([]);
    expect(none.reply).toMatch(/couldn't find/);

    expect(await db.aiMessage.count({ where: { role: "user" } })).toBe(3);
  });

  it("only reveals order status to the signed-in owner", async () => {
    const cat = await makeCategory();
    const v = await makeVendor();
    const p = await makeProduct(v.vendor.id, cat.id);
    const owner = actorOf(await makeUser("CUSTOMER"));
    await addToCart({ userId: owner.userId }, { variantId: p.variants[0].id, quantity: 1 });
    const order = await createCheckout(owner, { idempotencyKey: `k-${randomUUID()}`, address: { fullName: "Olive Owner", line1: "1 Main St", city: "Austin", region: "TX", postalCode: "78701", country: "US" } });

    const anon = await askAssistant(null, "c-anon", { message: `What is the status of order ${order.orderNumber}?` });
    expect(anon.reply).toMatch(/signed in/);
    expect(anon.reply).not.toContain(order.orderNumber);

    const other = actorOf(await makeUser("CUSTOMER"));
    const otherReply = await askAssistant(other, "c-other", { message: `Where is ${order.orderNumber}?` });
    expect(otherReply.reply).not.toContain("Pending payment");

    const mine = await askAssistant(owner, "c-owner", { message: `Where is ${order.orderNumber}?` });
    expect(mine.reply).toContain(order.orderNumber);
    expect(mine.reply).toContain("Pending payment");
  });

  it("does not let a client hijack another client's conversation", async () => {
    const first = await askAssistant(null, "client-a", { message: "hello" });
    const hijack = await askAssistant(null, "client-b", { message: "hello", conversationId: first.conversationId });
    expect(hijack.conversationId).not.toBe(first.conversationId);
  });

  it("enforces the per-client hourly budget", async () => {
    await db.marketplaceSettings.update({ where: { id: 1 }, data: { aiPerClientHourlyLimit: 2 } });
    await askAssistant(null, "limited", { message: "hi" });
    await askAssistant(null, "limited", { message: "hi" });
    await expect(askAssistant(null, "limited", { message: "hi" })).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("UC-14 AI vendor recruitment with human approval", () => {
  it("manages leads, drafts, approval, honest sending, and invite-based onboarding", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const vendorActor = (await makeVendor()).actor;
    await expect(addManualLead(vendorActor, { businessName: "X", sourceUrl: "https://x.test" })).rejects.toMatchObject({ code: "FORBIDDEN" });

    const lead = await addManualLead(admin, { businessName: "Willow Clay Studio", websiteUrl: "https://willowclay.test", sourceUrl: "https://directory.test/ceramics", category: "Ceramics", contactEmail: "hello@willowclay.test" });
    expect(lead.score).toBeGreaterThan(0);
    expect((lead.scoreBreakdown as unknown[]).length).toBe(6);
    await expect(addManualLead(admin, { businessName: "Dup", websiteUrl: "https://www.willowclay.test/shop", sourceUrl: "https://directory.test" })).rejects.toMatchObject({ code: "CONFLICT" });

    // Research refuses private network targets (SSRF protection)
    const blocked = await researchWebsites(admin, { urls: ["http://127.0.0.1/admin", "http://169.254.169.254/latest"] });
    expect(blocked.every((r) => r.status === "failed")).toBe(true);

    const draft = await generateDraft(admin, lead.id);
    expect(draft.generatedBy).toBe("TEMPLATE");
    expect(draft.body).toContain("Willow Clay Studio");
    await expect(actOnDraft(admin, draft.id, { action: "send" })).rejects.toMatchObject({ code: "CONFLICT" }); // not approved
    await updateDraft(admin, draft.id, { subject: "Join our marketplace", body: draft.body + "\nPS edited by a human." });
    await actOnDraft(admin, draft.id, { action: "approve" });
    await expect(updateDraft(admin, draft.id, { subject: "changed", body: "x".repeat(30) })).rejects.toMatchObject({ code: "CONFLICT" });
    // Automated send requires recorded consent before the email provider check.
    await expect(actOnDraft(admin, draft.id, { action: "send" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await setContactPermission(admin, lead.id, { channel: "EMAIL", granted: true, source: "test_consent" });
    await expect(actOnDraft(admin, draft.id, { action: "send" })).rejects.toMatchObject({ code: "INTEGRATION_UNAVAILABLE" });
    expect((await db.outreachDraft.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("APPROVED");
    await actOnDraft(admin, draft.id, { action: "mark_sent_manually" });
    expect((await db.vendorLead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("CONTACTED");

    const { url } = await createInviteLink(admin, lead.id);
    const token = new URL(url).searchParams.get("invite")!;
    await makeCategory("Ceramics");
    const applied = await applyAsVendor(null, {
      name: "Willow", email: "willow@willowclay.test", password: "secure-pass-1", storeName: "Willow Clay", businessName: "Willow Clay Studio",
      businessType: "sole_proprietor", country: "US", supportEmail: "hello@willowclay.test", productCategories: ["Ceramics"],
      productSummary: "Small-batch stoneware mugs and planters made by hand.", agreeToTerms: true, inviteToken: token,
    });
    const updated = await db.vendorLead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(updated.status).toBe("ONBOARDING");
    expect(updated.convertedVendorId).toBe(applied.vendor.id);
    const kinds = (await db.outreachActivity.findMany({ where: { leadId: lead.id }, orderBy: { createdAt: "asc" } })).map((a) => a.type);
    expect(kinds).toEqual(expect.arrayContaining(["CREATED", "DRAFTED", "APPROVED", "SENT_MANUALLY", "INVITE_LINK", "APPLIED"]));
  });
});

describe("rate limiter", () => {
  it("counts atomically within a window", async () => {
    const k = `t:${randomUUID()}`;
    const results = await Promise.all(Array.from({ length: 5 }, () => rateLimit(k, 3, 60)));
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
  });
});
