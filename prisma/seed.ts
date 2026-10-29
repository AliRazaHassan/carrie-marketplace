/**
 * Development / demo seed. Every record created here is FICTITIOUS demo data:
 * - all emails use the reserved example.com domain (never deliverable)
 * - recruitment leads use reserved .example / .test domains
 * - product images are generated placeholder SVGs
 * Data is created through the real domain services (applications, moderation, checkout,
 * signed sandbox payment webhooks, fulfillment, refunds, payouts) so every derived figure —
 * totals, commissions, ledger, balances — is computed by the application itself.
 *
 * Usage:  npm run db:seed            (only runs on an empty database)
 *         npm run db:seed -- --reset (local databases only: wipes all data first)
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Role, VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { hashPassword } from "@/lib/auth/password";
import { setPaymentProviderForTests } from "@/lib/payments";
import { SANDBOX_SIGNATURE_HEADER, SandboxPaymentProvider, signSandboxPayload, type SandboxEventBody } from "@/lib/payments/sandbox";
import { uploadRoot } from "@/lib/storage";
import { getSettings } from "@/features/settings/service";
import { setCategoryCommission, setDefaultCommission } from "@/features/commissions/service";
import { upsertCategory } from "@/features/catalog/categories";
import { applyAsVendor, changeVendorStatus, setVendorCommissionOverride } from "@/features/vendors/service";
import { adjustStock, createProduct, moderateProduct, submitProduct } from "@/features/catalog/service";
import type { ProductInput } from "@/features/catalog/schemas";
import { addToCart } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { processPaymentEvent } from "@/features/payments/webhook";
import { updateFulfillment } from "@/features/orders/service";
import { createReview } from "@/features/reviews/service";
import { decideRefund, requestRefund } from "@/features/refunds/service";
import { actOnPayout, requestPayout } from "@/features/payouts/service";
import { createTicket, replyToTicket } from "@/features/support/service";
import { addManualLead, generateDraft, updateLead } from "@/features/vendor-recruitment/service";
import { saveAddress } from "@/features/account/service";

const DEMO_PASSWORD = "DemoPass-2026!";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "AdminPass-2026!";

function actorOf(user: { id: string; email: string; name: string; role: Role }, vendor?: { id: string; status: VendorStatus }): Actor {
  return { userId: user.id, email: user.email, name: user.name, role: user.role, vendorId: vendor?.id ?? null, vendorStatus: vendor?.status ?? null };
}

/** Returns false when the database is already populated and `--if-empty` asked to skip seeding. */
async function guard(): Promise<boolean> {
  const url = process.env.DATABASE_URL ?? "";
  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
  if (process.env.NODE_ENV === "production" && !process.env.SEED_ALLOW_PRODUCTION) throw new Error("Refusing to seed demo data in production (set SEED_ALLOW_PRODUCTION=1 for a staging demo).");
  const users = await db.user.count();
  if (users > 0 && process.argv.includes("--if-empty")) return false;
  if (process.argv.includes("--reset")) {
    if (!local) throw new Error("--reset is only allowed against a localhost database.");
    const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    console.log("Local database wiped (--reset).");
  } else if (users > 0) {
    throw new Error(`Database already has ${users} users. The seed only runs on an empty database (use --reset on a local database).`);
  }
  return true;
}

/** Re-creates the demo placeholder images (hosts with ephemeral disks lose them on redeploy). */
async function restorePlaceholders() {
  let img = 0;
  for (const v of VENDORS) {
    const vendor = await db.vendor.findFirst({ where: { owner: { email: v.email } }, select: { slug: true } });
    if (!vendor) {
      img += 2 + v.products.length;
      continue;
    }
    await placeholder(`logo-${vendor.slug}`, v.store, img++);
    await placeholder(`banner-${vendor.slug}`, v.store, img++);
    for (const p of v.products) await placeholder(p.variants[0].sku.toLowerCase(), p.title, img++);
  }
  console.log("Database already populated; demo seed skipped and placeholder images restored.");
}

// ───────────── Placeholder images ─────────────

const PALETTES = [["#1f4d45", "#e8d9b5"], ["#7a3e2b", "#f1e3d3"], ["#33415c", "#dbe4f0"], ["#5b4b2a", "#efe6cf"], ["#4a2f4f", "#eadcf0"], ["#2e5233", "#dcebd8"]];

async function placeholder(name: string, label: string, i: number) {
  const [fg, bg] = PALETTES[i % PALETTES.length];
  const initials = label.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800" role="img" aria-label="${label} placeholder">
<rect width="800" height="800" fill="${bg}"/>
<circle cx="${260 + (i * 47) % 300}" cy="${300 + (i * 31) % 200}" r="${180 + (i * 13) % 80}" fill="${fg}" opacity="0.18"/>
<rect x="${120 + (i * 29) % 200}" y="${380 + (i * 17) % 120}" width="360" height="220" rx="28" fill="${fg}" opacity="0.28"/>
<text x="400" y="430" text-anchor="middle" font-family="Georgia, serif" font-size="150" fill="${fg}">${initials}</text>
<text x="400" y="740" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" fill="${fg}" opacity="0.7">DEMO PLACEHOLDER IMAGE</text>
</svg>`;
  const dir = path.join(uploadRoot(), "seed");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${name}.svg`), svg, "utf8");
  return `/uploads/seed/${name}.svg`;
}

// ───────────── Payments (sandbox only) ─────────────

async function payOrder(orderId: string, type: SandboxEventBody["type"] = "checkout.session.completed") {
  const payment = await db.payment.findFirstOrThrow({ where: { orderId }, orderBy: { createdAt: "desc" } });
  const body: SandboxEventBody = {
    id: `evt_seed_${randomUUID()}`,
    type,
    data: { sessionId: payment.providerRef, paymentRef: `sbx_pi_seed_${randomUUID().slice(0, 8)}`, amountCents: payment.amountCents, currency: payment.currency, failureReason: type === "payment.failed" ? "Card declined (sandbox demo)" : null },
  };
  const raw = JSON.stringify(body);
  const event = await new SandboxPaymentProvider().parseWebhook(raw, new Headers({ [SANDBOX_SIGNATURE_HEADER]: signSandboxPayload(raw) }));
  return processPaymentEvent("sandbox", event);
}

// ───────────── Catalog definition (demo) ─────────────

type DemoProduct = { title: string; cat: string; description: string; tags: string[]; variants: { name: string; sku: string; price: number; sale?: number; stock: number; options?: Record<string, string> }[]; publish?: "publish" | "pending" | "draft" };

const CATEGORIES = [
  { name: "Home & Living", slug: "home-living", isFeatured: true },
  { name: "Ceramics", slug: "ceramics", parent: "home-living" },
  { name: "Textiles", slug: "textiles", parent: "home-living" },
  { name: "Jewelry", slug: "jewelry", isFeatured: true },
  { name: "Bath & Body", slug: "bath-body", isFeatured: true },
  { name: "Stationery", slug: "stationery", isFeatured: true },
  { name: "Art & Prints", slug: "art-prints" },
];

const VENDORS: { store: string; owner: string; email: string; region: string; summary: string; categories: string[]; products: DemoProduct[] }[] = [
  {
    store: "Juniper Clay Studio",
    owner: "Mara Jensen",
    email: "mara@juniper-clay.example.com",
    region: "OR",
    summary: "Small-batch wheel-thrown stoneware made in a two-person studio. Mugs, bowls and planters glazed in-house.",
    categories: ["Ceramics"],
    products: [
      { title: "Speckled Stoneware Mug", cat: "ceramics", tags: ["mug", "stoneware", "coffee"], description: "A 12 oz wheel-thrown mug in speckled stoneware with a satin glaze. Dishwasher and microwave safe; each piece varies slightly.", variants: [{ name: "Oat", sku: "JCS-MUG-OAT", price: 3400, stock: 18, options: { color: "Oat" } }, { name: "Sea glass", sku: "JCS-MUG-SEA", price: 3400, stock: 3, options: { color: "Sea glass" } }, { name: "Charcoal", sku: "JCS-MUG-CHR", price: 3600, sale: 2900, stock: 9, options: { color: "Charcoal" } }] },
      { title: "Nesting Serving Bowls", cat: "ceramics", tags: ["bowl", "serving", "kitchen"], description: "Set of three nesting bowls for salads, fruit and sides. Food safe glaze, hand wash recommended to keep the finish bright.", variants: [{ name: "Set of 3", sku: "JCS-BOWL-SET3", price: 8800, stock: 6 }] },
      { title: "Hanging Planter", cat: "ceramics", tags: ["planter", "plants"], description: "Small hanging planter with a drainage hole and natural jute cord. Fits a 4 inch nursery pot.", variants: [{ name: "Small", sku: "JCS-PLANT-S", price: 2800, stock: 12, options: { size: "Small" } }, { name: "Large", sku: "JCS-PLANT-L", price: 3900, stock: 0, options: { size: "Large" } }] },
      { title: "Bud Vase Trio", cat: "ceramics", tags: ["vase", "decor"], description: "Three small bud vases in complementary glazes, perfect for single stems and dried flowers on a windowsill.", variants: [{ name: "Trio", sku: "JCS-VASE-3", price: 4200, stock: 7 }], publish: "pending" },
    ],
  },
  {
    store: "Northwind Textiles",
    owner: "Sam Okafor",
    email: "sam@northwind-textiles.example.com",
    region: "MN",
    summary: "Woven linen and wool home textiles, designed and finished in a Minnesota workshop.",
    categories: ["Textiles"],
    products: [
      { title: "Washed Linen Tea Towels", cat: "textiles", tags: ["linen", "kitchen", "towel"], description: "Pair of stonewashed European linen tea towels with a hanging loop. Highly absorbent and soften with every wash.", variants: [{ name: "Natural", sku: "NWT-TEA-NAT", price: 2600, stock: 25, options: { color: "Natural" } }, { name: "Rust", sku: "NWT-TEA-RST", price: 2600, stock: 14, options: { color: "Rust" } }] },
      { title: "Merino Throw Blanket", cat: "textiles", tags: ["wool", "blanket", "throw"], description: "Soft merino wool throw woven in a classic herringbone. 50 x 60 inches with hand-knotted fringe.", variants: [{ name: "Fog", sku: "NWT-THROW-FOG", price: 16500, stock: 4, options: { color: "Fog" } }, { name: "Moss", sku: "NWT-THROW-MOS", price: 16500, sale: 13900, stock: 5, options: { color: "Moss" } }] },
      { title: "Linen Cushion Cover", cat: "textiles", tags: ["linen", "cushion"], description: "Envelope-back linen cushion cover with hidden closure. Insert not included.", variants: [{ name: "18 in", sku: "NWT-CUSH-18", price: 3800, stock: 16, options: { size: "18 in" } }, { name: "22 in", sku: "NWT-CUSH-22", price: 4400, stock: 8, options: { size: "22 in" } }] },
    ],
  },
  {
    store: "Saltmarsh Apothecary",
    owner: "Priya Raman",
    email: "priya@saltmarsh.example.com",
    region: "ME",
    summary: "Cold-process soaps, balms and bath soaks made with coastal botanicals in small batches.",
    categories: ["Bath & Body"],
    products: [
      { title: "Sea Salt & Sage Soap", cat: "bath-body", tags: ["soap", "vegan", "sage"], description: "Cold-process bar soap with olive oil, sea salt and garden sage. Cured six weeks for a long-lasting, gentle lather.", variants: [{ name: "Single bar", sku: "SMA-SOAP-1", price: 900, stock: 60 }, { name: "Three bars", sku: "SMA-SOAP-3", price: 2400, stock: 20 }] },
      { title: "Lavender Bath Soak", cat: "bath-body", tags: ["bath", "lavender", "relax"], description: "Epsom and sea salt soak with lavender buds and essential oil. One jar holds about six baths.", variants: [{ name: "8 oz jar", sku: "SMA-SOAK-8", price: 1800, stock: 30 }] },
      { title: "Beeswax Hand Balm", cat: "bath-body", tags: ["balm", "beeswax"], description: "Rich balm for dry hands made with local beeswax, shea butter and calendula-infused oil.", variants: [{ name: "Unscented", sku: "SMA-BALM-UN", price: 1400, stock: 2 }, { name: "Citrus", sku: "SMA-BALM-CI", price: 1400, stock: 22 }] },
    ],
  },
  {
    store: "Paper Fox Press",
    owner: "Leo Hart",
    email: "leo@paperfox.example.com",
    region: "NY",
    summary: "Letterpress cards, notebooks and art prints printed on a 1930s press using recycled cotton paper.",
    categories: ["Stationery", "Art & Prints"],
    products: [
      { title: "Letterpress Notebook", cat: "stationery", tags: ["notebook", "letterpress"], description: "A5 lay-flat notebook with a letterpress cover and 120 pages of dot-grid recycled paper.", variants: [{ name: "Dot grid", sku: "PFP-NB-DOT", price: 2200, stock: 40, options: { paper: "Dot grid" } }, { name: "Blank", sku: "PFP-NB-BLK", price: 2200, stock: 35, options: { paper: "Blank" } }] },
      { title: "Botanical Art Print", cat: "art-prints", tags: ["print", "botanical", "wall art"], description: "Two-color letterpress botanical print on heavyweight cotton paper. Ships flat, unframed.", variants: [{ name: "8x10", sku: "PFP-PRINT-810", price: 3000, stock: 15, options: { size: "8x10" } }, { name: "11x14", sku: "PFP-PRINT-1114", price: 4800, stock: 10, options: { size: "11x14" } }] },
      { title: "Thank You Card Set", cat: "stationery", tags: ["cards", "gift"], description: "Set of eight letterpress thank-you cards with kraft envelopes, blank inside.", variants: [{ name: "Set of 8", sku: "PFP-CARDS-8", price: 1800, stock: 50 }] },
      { title: "Desk Calendar 2027", cat: "stationery", tags: ["calendar"], description: "Monthly desk calendar with a reusable wooden stand. Draft listing waiting for final artwork.", variants: [{ name: "Standard", sku: "PFP-CAL-27", price: 2600, stock: 0 }], publish: "draft" },
    ],
  },
];

async function main() {
  if (!(await guard())) return restorePlaceholders();
  setPaymentProviderForTests(new SandboxPaymentProvider());
  const settings = await getSettings();
  // Demo-only: no payout hold, so the walkthrough has an available balance immediately. Restored at the end.
  await db.marketplaceSettings.update({ where: { id: 1 }, data: { payoutHoldDays: 0 } });

  const admin = await db.user.create({ data: { email: "admin@example.com", name: "Demo Admin", role: "ADMIN", passwordHash: await hashPassword(ADMIN_PASSWORD) } });
  const adminA = actorOf(admin);
  await setDefaultCommission(adminA, 1000);

  const catIds = new Map<string, string>();
  for (const [i, c] of CATEGORIES.entries()) {
    const cat = await upsertCategory(adminA, null, { name: c.name, slug: c.slug, parentId: c.parent ? catIds.get(c.parent) : null, sortOrder: i, isActive: true, isFeatured: !!c.isFeatured, description: null });
    catIds.set(c.slug, cat.id);
  }
  await setCategoryCommission(adminA, catIds.get("jewelry")!, { rateBps: 1200, note: "Demo override — placeholder rate" });

  // Vendors: apply → admin approval → products → moderation (vendor becomes Active on first publish)
  const vendors: { actor: Actor; id: string; products: Awaited<ReturnType<typeof createProduct>>[] }[] = [];
  let img = 0;
  for (const v of VENDORS) {
    const applied = await applyAsVendor(null, {
      name: v.owner, email: v.email, password: DEMO_PASSWORD, storeName: v.store, businessName: `${v.store} LLC (demo)`, businessType: "company", country: "US", region: v.region,
      supportEmail: v.email, productCategories: v.categories, productSummary: v.summary, estimatedSkuCount: 20, fulfillmentMethod: "self_ship", agreeToTerms: true,
    });
    await db.session.deleteMany({ where: { userId: applied.user.id } });
    await changeVendorStatus(adminA, applied.vendor.id, { status: "UNDER_REVIEW" });
    await changeVendorStatus(adminA, applied.vendor.id, { status: "APPROVED", reason: "Demo approval" });
    await db.vendor.update({ where: { id: applied.vendor.id }, data: { description: v.summary, logoUrl: await placeholder(`logo-${applied.vendor.slug}`, v.store, img++), bannerUrl: await placeholder(`banner-${applied.vendor.slug}`, v.store, img++) } });
    const actor = actorOf(applied.user, { id: applied.vendor.id, status: "APPROVED" });
    const created = [];
    for (const p of v.products) {
      const input: ProductInput = {
        title: p.title, description: p.description, categoryId: catIds.get(p.cat)!, tags: p.tags, shippingInfo: "Ships within 3 business days (demo text).", returnInfo: null,
        variants: p.variants.map((x) => ({ name: x.name, sku: x.sku, options: x.options ?? {}, priceCents: x.price, salePriceCents: x.sale ?? null, stock: x.stock, isActive: true })),
        images: [{ url: await placeholder(p.variants[0].sku.toLowerCase(), p.title, img++), alt: `${p.title} (placeholder image)`, variantSku: null }],
      };
      const product = await createProduct(actor, input);
      if (p.publish !== "draft") await submitProduct(actor, product.id);
      if (!p.publish || p.publish === "publish") await moderateProduct(adminA, product.id, { decision: "approve" });
      created.push(product);
    }
    vendors.push({ actor, id: applied.vendor.id, products: created });
  }
  const [juniper, northwind, saltmarsh, paperfox] = vendors;
  await setVendorCommissionOverride(adminA, northwind.id, 800, "Demo launch-partner rate — placeholder");
  for (const p of [juniper.products[0], northwind.products[1], paperfox.products[1]]) await moderateProduct(adminA, p.id, { decision: "feature" });
  await adjustStock(saltmarsh.actor, (await db.productVariant.findFirstOrThrow({ where: { sku: "SMA-SOAP-1" } })).id, { delta: 12, note: "Demo restock from new batch" });

  // Pending applicants for the admin review queue
  await applyAsVendor(null, { name: "Rosa Delgado", email: "rosa@sunthread.example.com", password: DEMO_PASSWORD, storeName: "Sunthread Jewelry", businessName: "Sunthread Jewelry (demo)", businessType: "sole_proprietor", country: "US", region: "NM", supportEmail: "rosa@sunthread.example.com", productCategories: ["Jewelry"], productSummary: "Hand-forged silver rings and earrings with recycled metals and ethically sourced stones.", estimatedSkuCount: 35, fulfillmentMethod: "self_ship", agreeToTerms: true });
  const review = await applyAsVendor(null, { name: "Tom Becker", email: "tom@oakline.example.com", password: DEMO_PASSWORD, storeName: "Oakline Woodshop", businessName: "Oakline Woodshop (demo)", businessType: "individual", country: "US", region: "VT", supportEmail: "tom@oakline.example.com", productCategories: ["Home & Living"], productSummary: "Cutting boards, spoons and serving trays carved from reclaimed hardwood offcuts.", estimatedSkuCount: 12, agreeToTerms: true });
  await changeVendorStatus(adminA, review.vendor.id, { status: "UNDER_REVIEW", reason: "Asked for product photos" });
  await db.session.deleteMany({ where: { user: { email: { in: ["rosa@sunthread.example.com", "tom@oakline.example.com"] } } } });

  // Customers
  const customers = [];
  for (const [name, email] of [["Ava Thompson", "ava@example.com"], ["Ben Carter", "ben@example.com"], ["Chloe Nguyen", "chloe@example.com"]] as const) {
    const u = await db.user.create({ data: { email, name, role: "CUSTOMER", passwordHash: await hashPassword(DEMO_PASSWORD) } });
    customers.push(actorOf(u));
  }
  const [ava, ben, chloe] = customers;
  const address = { fullName: "Ava Thompson", line1: "100 Demo Street", city: "Portland", region: "OR", postalCode: "97201", country: "US", phone: null, line2: null };
  await saveAddress(ava, null, { ...address, isDefault: true });

  const sku = async (s: string) => (await db.productVariant.findFirstOrThrow({ where: { sku: s } })).id;
  async function order(who: Actor, lines: [string, number][], addr = address) {
    for (const [s, q] of lines) await addToCart({ userId: who.userId }, { variantId: await sku(s), quantity: q });
    const res = await createCheckout(who, { idempotencyKey: `seed-${randomUUID()}`, address: { ...addr, fullName: who.name } });
    return db.order.findUniqueOrThrow({ where: { id: res.orderId }, include: { vendorOrders: { include: { items: true } } } });
  }
  const vo = (o: { vendorOrders: { id: string; vendorId: string; items: { id: string }[] }[] }, vendorId: string) => o.vendorOrders.find((x) => x.vendorId === vendorId)!;

  // 1. Delivered multi-vendor order with reviews and a completed partial refund
  const o1 = await order(ava, [["JCS-MUG-OAT", 2], ["NWT-TEA-NAT", 1], ["SMA-SOAP-3", 1]]);
  await payOrder(o1.id);
  for (const [v, carrier, tracking] of [[juniper, "USPS", "9400100000000000000001"], [northwind, "UPS", "1Z999AA10000000001"], [saltmarsh, "USPS", "9400100000000000000002"]] as const) {
    await updateFulfillment(v.actor, vo(o1, v.id).id, { status: "SHIPPED", carrier, trackingNumber: tracking });
    await updateFulfillment(v.actor, vo(o1, v.id).id, { status: "DELIVERED" });
  }
  await createReview(ava, { orderItemId: vo(o1, juniper.id).items[0].id, rating: 5, title: "My new favourite mug", body: "Beautiful glaze and a really comfortable handle. Arrived well packed." });
  await createReview(ava, { orderItemId: vo(o1, northwind.id).items[0].id, rating: 4, title: "Lovely linen", body: "Soft and absorbent. Slightly smaller than I expected but great quality." });
  const r1 = await requestRefund(ava, o1.number, { vendorOrderId: vo(o1, juniper.id).id, items: [{ orderItemId: vo(o1, juniper.id).items[0].id, quantity: 1 }], reason: "One mug arrived chipped (demo)" });
  await decideRefund(adminA, r1.id, { decision: "approve", restock: false });

  // 2. Delivered order awaiting a refund decision
  const o2 = await order(ben, [["PFP-NB-DOT", 2], ["PFP-PRINT-1114", 1]]);
  await payOrder(o2.id);
  await updateFulfillment(paperfox.actor, vo(o2, paperfox.id).id, { status: "SHIPPED", carrier: "USPS", trackingNumber: "9400100000000000000003" });
  await updateFulfillment(paperfox.actor, vo(o2, paperfox.id).id, { status: "DELIVERED" });
  await requestRefund(ben, o2.number, { vendorOrderId: vo(o2, paperfox.id).id, items: [{ orderItemId: vo(o2, paperfox.id).items[0].id, quantity: 1 }], reason: "Print arrived creased (demo)" });

  // 3. Paid order waiting for vendors to ship
  const o3 = await order(chloe, [["NWT-THROW-MOS", 1], ["SMA-SOAK-8", 2], ["JCS-BOWL-SET3", 1]]);
  await payOrder(o3.id);
  await updateFulfillment(northwind.actor, vo(o3, northwind.id).id, { status: "PROCESSING" });

  // 4. Shipped order in transit
  const o4 = await order(ben, [["SMA-BALM-CI", 2], ["PFP-CARDS-8", 1]]);
  await payOrder(o4.id);
  await updateFulfillment(saltmarsh.actor, vo(o4, saltmarsh.id).id, { status: "SHIPPED", carrier: "USPS", trackingNumber: "9400100000000000000004" });

  // 5. Declined payment (customer can retry from the order page)
  const o5 = await order(chloe, [["PFP-PRINT-810", 1]]);
  await payOrder(o5.id, "payment.failed");

  // 6. Checkout started but never paid (stock reserved until it expires)
  await order(ava, [["NWT-CUSH-22", 1]]);

  // Payouts: one paid (manually recorded), one awaiting approval
  const p1 = await requestPayout(northwind.actor, { amountCents: 2500 });
  await actOnPayout(adminA, p1.id, { action: "approve" });
  await actOnPayout(adminA, p1.id, { action: "record_payment", method: "BANK_TRANSFER", reference: "DEMO-TRX-0001" });
  await requestPayout(saltmarsh.actor, { amountCents: 2500 });

  // Support
  const t = await createTicket(ben, { name: ben.name, email: ben.email, subject: "Where is my soap order?", message: "Hi, my tracking hasn't updated in two days. Can you check? (demo ticket)", orderNumber: o4.number });
  await replyToTicket(adminA, t.id, { body: "Thanks Ben — the carrier shows it in transit. We'll keep an eye on it. (demo reply)", status: "IN_PROGRESS" });
  await createTicket(null, { name: "Guest Visitor", email: "guest@example.com", subject: "Do you ship to Canada?", message: "I'd like to order a throw blanket to Toronto. Is that possible? (demo ticket)" });

  // Recruitment: fictitious leads on reserved domains — no real businesses or contact details
  const lead1 = await addManualLead(adminA, { businessName: "Demo Lead: Copperleaf Candles", websiteUrl: "https://copperleaf-candles.example", sourceUrl: "https://copperleaf-candles.example", category: "Home & Living", location: "Austin, TX", contactEmail: "hello@copperleaf-candles.example", description: "FICTITIOUS demo lead for walkthrough. Hand-poured soy candles in reusable ceramic vessels.", notes: "Demo record — not a real business." });
  await generateDraft(adminA, lead1.id);
  const lead2 = await addManualLead(adminA, { businessName: "Demo Lead: Willow & Wren Prints", sourceUrl: "https://willow-wren.test/shop", websiteUrl: "https://willow-wren.test", category: "Art & Prints", location: "Denver, CO", description: "FICTITIOUS demo lead. Screen-printed botanical posters." });
  await updateLead(adminA, lead2.id, { status: "QUALIFIED", followUpAt: new Date(Date.now() - 86_400_000).toISOString(), notes: "Follow up about wholesale minimums (demo)." });

  await db.promoBlock.create({ data: { title: "Meet the makers", body: "Every shop on the marketplace is an independent business. Browse the makers behind the goods. (Demo promo — edit in Admin → Content.)", ctaLabel: "Browse shops", ctaUrl: "/vendors", sortOrder: 0, isActive: true } });

  await db.marketplaceSettings.update({ where: { id: 1 }, data: { payoutHoldDays: settings.payoutHoldDays } });

  console.log(`
Demo data created (all fictitious, placeholder business settings).
  Admin:     admin@example.com / ${process.env.SEED_ADMIN_PASSWORD ? "(SEED_ADMIN_PASSWORD)" : ADMIN_PASSWORD}
  Vendors:   ${VENDORS.map((v) => v.email).join(", ")} / ${DEMO_PASSWORD}
  Customers: ava@example.com, ben@example.com, chloe@example.com / ${DEMO_PASSWORD}
`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
