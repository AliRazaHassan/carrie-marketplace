import { POST as sendTemplateTest } from "@/app/api/admin/customize/[key]/test/route";
import { SmtpProvider } from "@/lib/email/smtp";
import {
  upsertIntegration,
  markIntegrationVerified,
} from "@/features/integrations/service";
import { execFileSync } from "node:child_process";
import { afterEach, vi, beforeEach, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  actorOf,
  makeUser,
  makeVendor,
  makeCategory,
  makeProduct,
  resetDb,
} from "../fixtures/factory";
import { saveContent, publishedContent } from "@/features/site-content/service";
import { APPEARANCE } from "@/features/site-content/schemas";
import {
  createHomepageSection,
  publishHomepage,
  updateHomepageSection,
  createHeroSlide,
} from "@/features/homepage-builder/service";
import { loadStorefrontHomepage } from "@/features/homepage-builder/storefront";
import { createSession, SESSION_COOKIE } from "@/lib/auth/sessions";
import { POST as upload } from "@/app/api/uploads/route";
import {
  readUpload,
  readPrivateAttachment,
  storePrivateAttachment,
  MAX_UPLOAD_BYTES,
} from "@/lib/storage";
import { enqueue } from "@/features/notifications/service";
import { EMAIL_DEFAULTS } from "@/features/notifications/editable-templates";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
beforeEach(resetDb);
it("isolates drafts, publishes, restores and prevents stale/nonadmin edits", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  const buyer = actorOf(await makeUser());
  await expect(
    saveContent(buyer, "appearance", 0, "publish", APPEARANCE),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await saveContent(admin, "appearance", 0, "save", {
    ...APPEARANCE,
    background: "#ffffff",
  });
  expect((await publishedContent("appearance", APPEARANCE)).background).toBe(
    APPEARANCE.background,
  );
  await saveContent(admin, "appearance", 1, "publish", {
    ...APPEARANCE,
    background: "#ffffff",
  });
  await expect(
    saveContent(admin, "appearance", 1, "save", APPEARANCE),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await saveContent(admin, "appearance", 2, "publish", APPEARANCE);
  await saveContent(admin, "appearance", 3, "restore", null);
  expect((await publishedContent("appearance", APPEARANCE)).background).toBe(
    "#ffffff",
  );
});
it("keeps homepage edits private and all-hidden layout empty after publish", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  const s = await createHomepageSection(admin, {
    title: "Our collection",
    type: "content",
  });
  await createHeroSlide(admin, {
    headline: "First slide",
    desktopImageUrl: "/uploads/admin/hero.png",
  });
  await publishHomepage(admin);
  await updateHomepageSection(admin, s.id, {
    title: "Draft change",
    enabled: false,
  });
  expect((await loadStorefrontHomepage()).byKey.get(s.key)?.title).toBe(
    "Our collection",
  );
  expect((await loadStorefrontHomepage(true)).order).toEqual([]);
  await publishHomepage(admin);
  expect((await loadStorefrontHomepage()).order).toEqual([]);
});
async function sendImage(token: string | undefined, buffer: Uint8Array = PNG) {
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(buffer)], "product.png", { type: "image/png" }),
  );
  return upload(
    new NextRequest("http://localhost/api/uploads", {
      method: "POST",
      body: form,
      headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {},
    }),
    { params: Promise.resolve({}) },
  );
}
it("uploads vendor product/shop photos durably, rejects buyers, suspended vendors, SVG and oversized files", async () => {
  const v = await makeVendor();
  const session = await createSession(v.owner.id);
  const res = await sendImage(session.token);
  expect(res.status).toBe(200);
  const { url } = await res.json();
  expect(url).toMatch(new RegExp(`^/uploads/vendors/${v.vendor.id}/`));
  expect(await db.storedFile.count()).toBe(1);
  const stored = await readUpload(url.replace("/uploads/", "").split("/"));
  expect(stored?.data).toEqual(PNG);
  expect((await sendImage(undefined)).status).toBe(401);
  const customer = await createSession((await makeUser()).id);
  expect((await sendImage(customer.token)).status).toBe(403);
  expect(
    (
      await sendImage(
        session.token,
        Buffer.from("<svg onload=alert(1)>bad</svg>"),
      )
    ).status,
  ).toBe(422);
  expect(
    (await sendImage(session.token, new Uint8Array(MAX_UPLOAD_BYTES + 1)))
      .status,
  ).toBe(422);
  await db.vendor.update({
    where: { id: v.vendor.id },
    data: { status: "SUSPENDED" },
  });
  expect((await sendImage(session.token)).status).toBe(403);
});
it("private attachments remain inaccessible through public uploads", async () => {
  const stored = await storePrivateAttachment(
    "conversation-test",
    PNG,
    "photo.png",
  );
  expect(await readPrivateAttachment(stored.storageKey)).toEqual(PNG);
  expect(await readUpload(stored.storageKey.split("/"))).toBeNull();
});
it("only published email templates affect newly queued messages", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  const template = {
    ...EMAIL_DEFAULTS["user.registered"],
    subject: "Hello {{name}}",
  };
  await saveContent(admin, "mail.user.registered", 0, "save", template);
  await enqueue(db, {
    toEmail: "test@example.com",
    template: "user.registered",
    data: {
      name: "Ada",
      marketplace: "Exchange",
      url: "https://shop.example/account",
    },
    dedupeKey: "before",
  });
  expect(
    (
      await db.notification.findUniqueOrThrow({
        where: { dedupeKey: "before" },
      })
    ).subject,
  ).toBe("Welcome to Exchange");
  await saveContent(admin, "mail.user.registered", 1, "publish", template);
  await enqueue(db, {
    toEmail: "test@example.com",
    template: "user.registered",
    data: {
      name: "Ada",
      marketplace: "Exchange",
      url: "https://shop.example/account",
    },
    dedupeKey: "after",
  });
  expect(
    (await db.notification.findUniqueOrThrow({ where: { dedupeKey: "after" } }))
      .subject,
  ).toBe("Hello Ada");
});

it("redeploy seeding preserves vendor images, catalog edits and admin settings", async () => {
  const v = await makeVendor();
  const category = await makeCategory();
  const p = await makeProduct(v.vendor.id, category.id);
  await db.vendor.update({
    where: { id: v.vendor.id },
    data: {
      logoUrl: "/uploads/vendors/custom-logo.png",
      bannerUrl: "/uploads/vendors/custom-banner.png",
    },
  });
  await db.marketplaceSettings.update({
    where: { id: 1 },
    data: { heroHeadline: "Owner edited homepage heading" },
  });
  execFileSync(
    process.execPath,
    ["node_modules/tsx/dist/cli.mjs", "prisma/seed.ts", "--if-empty"],
    { env: { ...process.env,NODE_ENV:"production",SEED_ALLOW_PRODUCTION:"" }, stdio: "pipe", timeout: 20000 },
  );
  const shop = await db.vendor.findUniqueOrThrow({
    where: { id: v.vendor.id },
  });
  expect(shop.logoUrl).toBe("/uploads/vendors/custom-logo.png");
  expect(shop.bannerUrl).toBe("/uploads/vendors/custom-banner.png");
  expect(
    (await db.marketplaceSettings.findUniqueOrThrow({ where: { id: 1 } }))
      .heroHeadline,
  ).toBe("Owner edited homepage heading");
  expect(
    (await db.product.findUniqueOrThrow({ where: { id: p.id } })).title,
  ).toBe(p.title);
  expect(await db.promoBlock.count()).toBe(0);
});

it("keeps new informational pages and URL redirects private until published", async () => {
  const admin = actorOf(await makeUser("ADMIN"));
  const page = {
    title: "About us",
    summary: "Our marketplace",
    body: "Independent vendors shipping their own quality products.",
    imageUrl: "",
  };
  await saveContent(admin, "page.about-us", 0, "save", page);
  expect(await publishedContent("page.about-us", null)).toBeNull();
  await saveContent(admin, "page.about-us", 1, "publish", page);
  expect(await publishedContent("page.about-us", null)).toMatchObject({
    title: "About us",
  });
  await saveContent(admin, "redirects", 0, "publish", {
    from1: "/old-about",
    to1: "/pages/about-us",
  });
  expect(await publishedContent("redirects", null)).toMatchObject({
    from1: "/old-about",
    to1: "/pages/about-us",
  });
});

afterEach(() => vi.restoreAllMocks());
it("sends a labelled sample only through the configured provider after admin authorization", async () => {
  const user = await makeUser("ADMIN");
  const admin = actorOf(user);
  const session = await createSession(user.id);
  await upsertIntegration(admin, "email", {
    enabled: true,
    publicConfig: {
      provider: "smtp",
      fromEmail: "care@shop.example",
      smtpHost: "smtp.shop.example",
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: "care@shop.example",
    },
    secrets: { smtpPass: "test-only" },
  });
  await markIntegrationVerified(admin, "email", true);
  const send = vi.spyOn(SmtpProvider.prototype, "send").mockResolvedValue();
  const req = new NextRequest(
    "http://localhost/api/admin/customize/mail.order.confirmed/test",
    {
      method: "POST",
      headers: {
        cookie: `${SESSION_COOKIE}=${session.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        toEmail: "inbox@real-shop.com",
        data: EMAIL_DEFAULTS["order.confirmed"],
      }),
    },
  );
  const response = await sendTemplateTest(req, {
    params: Promise.resolve({ key: "mail.order.confirmed" }),
  });
  expect(response.status).toBe(200);
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      to: "inbox@real-shop.com",
      subject: expect.stringContaining("[TEST]"),
      text: expect.stringContaining("$38.99"),
    }),
  );
});
