/**
 * Development / demo seed. Every record created here is FICTITIOUS demo data:
 * - all emails use the reserved example.com domain (never deliverable)
 * - recruitment leads use reserved .example / .test domains
 * - product photos are stock images until the client supplies their own
 * Data is created through the real domain services (applications, moderation, checkout,
 * signed sandbox payment webhooks, fulfillment, refunds, payouts) so every derived figure —
 * totals, commissions, ledger, balances — is computed by the application itself.
 *
 * Usage:  npm run db:seed            (only runs on an empty database)
 *         npm run db:seed -- --reset (local databases only: wipes all data first)
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import type { Role, VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { hashPassword } from "@/lib/auth/password";
import { setPaymentProviderForTests } from "@/lib/payments";
import { SANDBOX_SIGNATURE_HEADER, SandboxPaymentProvider, signSandboxPayload, type SandboxEventBody } from "@/lib/payments/sandbox";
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
import { photoFor } from "@/lib/demo-imagery";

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
  const products = await db.product.count();
  const force = process.argv.includes("--force") || process.env.SEED_FORCE === "1";
  if (force) {
    if (!local && !process.env.SEED_ALLOW_PRODUCTION) throw new Error("--force / SEED_FORCE requires SEED_ALLOW_PRODUCTION=1 outside localhost.");
    const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    if (tables.length) {
      await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
      console.log("Database wiped (--force / SEED_FORCE); reseeding.");
    }
    return true;
  }
  if (process.argv.includes("--if-empty")) {
    if (products > 0) return false;
    // A prior deploy may have created users then failed mid-seed; wipe so demo data can load.
    if (users > 0 && process.env.SEED_ALLOW_PRODUCTION) {
      const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
      if (tables.length) {
        await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
        console.log("Incomplete demo seed cleared; reseeding.");
      }
    }
    return true;
  }
  if (process.argv.includes("--reset")) {
    if (!local) throw new Error("--reset is only allowed against a localhost database.");
    const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    console.log("Local database wiped (--reset).");
  } else if (users > 0) {
    throw new Error(`Database already has ${users} users. The seed only runs on an empty database (use --reset on a local database, or SEED_FORCE=1 with SEED_ALLOW_PRODUCTION on staging).`);
  }
  return true;
}

/** Retitle soft demo SKUs into gym accessories without a full wipe. */
async function refreshGymDemoProducts() {
  const rewrites: { match: string; title: string; description: string; tags: string[] }[] = [
    {
      match: "Herbal Wellness Tea",
      title: "Protein Shaker Bottle",
      description: "Leak-proof 28 oz shaker with mixing ball and wide mouth. Fits most gym-bag side pockets.",
      tags: ["shaker", "protein", "gym accessory"],
    },
    {
      match: "Essential Oil Roller Trio",
      title: "Lifting Straps Pair",
      description: "Cotton deadlift straps with reinforced stitching. Lock in heavy pulls without grip failure.",
      tags: ["lifting straps", "strength", "gym accessory"],
    },
    {
      match: "Meditation Cushion",
      title: "Wrist Wraps",
      description: "Stiff cotton wraps with thumb loop for heavy presses. Adjustable velcro closure.",
      tags: ["wrist wraps", "strength", "gym accessory"],
    },
    {
      match: "Cork Yoga Mat",
      title: "Pull-Up Assist Band",
      description: "Heavy-duty latex band for assisted pull-ups, mobility and warm-ups. Colour-coded resistance.",
      tags: ["pull-up band", "bands", "gym accessory"],
    },
    {
      match: "Gratitude Habit Journal",
      title: "Gym Lifting Gloves",
      description: "Padded palm gloves with wrist support for bar work and machine rows. Breathable mesh back.",
      tags: ["gym gloves", "lifting", "gym accessory"],
    },
    {
      match: "Magnesium Sleep Sachet Set",
      title: "Ab Roller Wheel",
      description: "Dual-wheel ab roller with non-slip grips. Compact core tool for home or commercial floors.",
      tags: ["ab roller", "core", "gym accessory"],
    },
    {
      match: "Greens Superfood Blend",
      title: "Creatine Monohydrate",
      description: "Micronized creatine for strength blocks. Unflavoured — mix into water or your shaker.",
      tags: ["creatine", "strength", "supplements"],
    },
    {
      match: "Daily Multivitamin",
      title: "Electrolyte Training Packs",
      description: "Single-serve electrolyte sachets for long sessions. Sodium, potassium and magnesium.",
      tags: ["electrolyte", "hydration", "training"],
    },
  ];
  for (const r of rewrites) {
    const rows = await db.product.findMany({ where: { title: r.match }, select: { id: true } });
    for (const row of rows) {
      await db.product.update({ where: { id: row.id }, data: { title: r.title, description: r.description, tags: r.tags } });
    }
  }
  await db.vendor.updateMany({
    where: { name: "Lotus Breath" },
    data: {
      tagline: "Lifting straps, wraps and gym-bag essentials for serious training.",
      description: "Gym accessories for lifters — straps, wraps, bands and gloves built for bar work and high-volume sessions.",
    },
  });
}

/** Points demo listings at stock photography (also used after ephemeral-disk deploys). */
async function restorePlaceholders() {
  await refreshGymDemoProducts();
  const products = await db.product.findMany({ select: { id: true, title: true, images: { select: { id: true, url: true } } } });
  for (const p of products) {
    const url = photoFor(p.title);
    if (p.images.length === 0) {
      await db.productImage.create({ data: { productId: p.id, url, alt: p.title, sortOrder: 0 } });
      continue;
    }
    for (const image of p.images) await db.productImage.update({ where: { id: image.id }, data: { url, alt: p.title } });
  }
  const vendors = await db.vendor.findMany({ select: { id: true, name: true } });
  for (const v of vendors) {
    await db.vendor.update({ where: { id: v.id }, data: { logoUrl: photoFor(`${v.name} logo`), bannerUrl: photoFor(`${v.name} shop banner`) } });
  }
  const categories = await db.category.findMany({ where: { parentId: null }, select: { id: true, name: true } });
  for (const c of categories) await db.category.update({ where: { id: c.id }, data: { imageUrl: photoFor(c.name) } });
  await ensureCmsContent();
  await db.marketplaceSettings.updateMany({
    where: { id: 1 },
    data: {
      marketplaceName: "Abundance Exchange",
      tagline: "Gym gear & training accessories from independent makers.",
      heroHeadline: "Built for the gym — straps, wraps, bells and more",
      heroSubheadline: "Shop lifting accessories, strength tools and recovery gear from makers who train.",
    },
  });
  console.log("Database already populated; demo seed skipped and placeholder images restored.");
}

const DEMO_BLOG_COVERS: Record<string, string> = {
  "how-to-choose-a-yoga-mat": "/demo/yoga-mat.jpg",
  "protein-without-the-hype": "/demo/protein.jpg",
  "desk-day-recovery-kit": "/demo/foam-roller.jpg",
};

/** Demo homepage CMS rows when tables are empty (safe on every deploy). Also refreshes demo blog cover photos. */
async function ensureCmsContent() {
  if ((await db.promoBlock.count()) === 0) {
    await db.promoBlock.createMany({
      data: [
        { title: "Train with independent brands", body: "Fitness gear, clean nutrition and recovery tools from reviewed makers — one cart, one checkout. (Demo promo — edit in Admin → Homepage.)", ctaLabel: "Browse shops", ctaUrl: "/vendors", sortOrder: 0, isActive: true },
        { title: "Recovery week essentials", body: "Foam rollers, massage tools and sleep support from makers who obsess over rest days. (Demo promo.)", ctaLabel: "Shop recovery", ctaUrl: "/products?category=recovery", sortOrder: 1, isActive: true },
      ],
    });
  }
  if ((await db.testimonial.count()) === 0) {
    await db.testimonial.createMany({
      data: [
        { quote: "Found a yoga mat and plant protein in one checkout — shipping was clear and the shops felt legit.", authorName: "Maya R.", authorRole: "Runner · Brooklyn", rating: 5, sortOrder: 0, isActive: true },
        { quote: "The shopping chat pointed me to a foam roller that actually matched my desk job back pain. No fluff.", authorName: "Jordan K.", authorRole: "Strength coach · Austin", rating: 5, sortOrder: 1, isActive: true },
        { quote: "Love supporting small fitness brands without juggling five different carts. Refunds were painless when I needed one.", authorName: "Priya S.", authorRole: "Pilates instructor · Denver", rating: 5, sortOrder: 2, isActive: true },
      ],
    });
  }
  if ((await db.blogPost.count()) === 0) {
    const blogNow = new Date();
    await db.blogPost.createMany({
      data: [
        {
          slug: "how-to-choose-a-yoga-mat",
          title: "How to choose a yoga mat that lasts",
          excerpt: "Thickness, grip and materials matter more than color. A short guide for studio and home practice.",
          body: "A good yoga mat should stay put through sun salutations and wipe clean after hot classes.\n\nStart with thickness: 4–5mm for joint comfort, thinner if you travel often. Look for natural rubber or quality TPE with a closed-cell surface so sweat does not soak in.\n\nOn Abundance Exchange you will find mats from independent makers — compare grip notes and care instructions on each listing before you buy.",
          coverUrl: DEMO_BLOG_COVERS["how-to-choose-a-yoga-mat"],
          authorName: "Abundance Exchange",
          published: true,
          publishedAt: new Date(blogNow.getTime() - 3 * 86_400_000),
          sortOrder: 0,
        },
        {
          slug: "protein-without-the-hype",
          title: "Plant protein without the hype",
          excerpt: "What to check on a label when you shop clean nutrition from indie brands.",
          body: "Skip the mega-influencer tubs. Look for clear serving size, third-party testing when claimed, and ingredients you can pronounce.\n\nPea and rice blends often hit a complete amino profile. Check sweetener type if you train fasted — some brands use stevia, others cane sugar.\n\nBrowse our Supplements & Nutrition shops and use the shopping chat if you want options under a price cap.",
          coverUrl: DEMO_BLOG_COVERS["protein-without-the-hype"],
          authorName: "Abundance Exchange",
          published: true,
          publishedAt: new Date(blogNow.getTime() - 7 * 86_400_000),
          sortOrder: 1,
        },
        {
          slug: "desk-day-recovery-kit",
          title: "A desk-day recovery kit that fits in a drawer",
          excerpt: "Three compact tools for tight hips and shoulders after long screen days.",
          body: "You do not need a full gym corner. A compact foam roller, a lacrosse ball and a simple stretch strap cover most desk-day tightness.\n\nRoll calves and upper back for two minutes each, then open the chest with doorway stretches. Consistency beats intensity.\n\nShop Recovery on Abundance Exchange for tools from makers who design for home use — not warehouse-sized machines.",
          coverUrl: DEMO_BLOG_COVERS["desk-day-recovery-kit"],
          authorName: "Abundance Exchange",
          published: true,
          publishedAt: new Date(blogNow.getTime() - 14 * 86_400_000),
          sortOrder: 2,
        },
      ],
    });
  } else {
    // Refresh seed demo covers to real JPG photos (skip custom /uploads covers).
    for (const [slug, coverUrl] of Object.entries(DEMO_BLOG_COVERS)) {
      await db.blogPost.updateMany({
        where: {
          slug,
          OR: [{ coverUrl: null }, { coverUrl: { startsWith: "/demo/" } }, { coverUrl: { startsWith: "/demo/products/" } }],
        },
        data: { coverUrl },
      });
    }
  }
}

// ───────────── Placeholder images ─────────────

function placeholder(label: string) {
  return photoFor(label);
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

type DemoProduct = { title: string; cat: string; description: string; tags: string[]; variants: { name: string; sku: string; price: number; sale?: number; stock: number; options?: Record<string, string> }[]; publish?: "publish" | "pending" | "draft"; returnInfo?: string };

/** Niche: Health + Wellness + Fitness (client brief). */
const CATEGORIES: { name: string; slug: string; isFeatured?: boolean; parent?: string }[] = [
  { name: "Fitness Equipment", slug: "fitness-equipment", isFeatured: true },
  { name: "Activewear", slug: "activewear", isFeatured: true },
  { name: "Supplements & Nutrition", slug: "supplements-nutrition", isFeatured: true },
  { name: "Yoga & Mindfulness", slug: "yoga-mindfulness", isFeatured: true },
  { name: "Recovery & Self-Care", slug: "recovery-self-care", isFeatured: true },
  { name: "Wellness Essentials", slug: "wellness-essentials" },
];

const VENDORS: { store: string; owner: string; email: string; region: string; summary: string; categories: string[]; products: DemoProduct[] }[] = [
  {
    store: "Peak Form Co",
    owner: "Jordan Hale",
    email: "jordan@peak-form.example.com",
    region: "CO",
    summary: "Training gear for home and garage gyms — dumbbells, bands, ropes and bottles built for daily workouts.",
    categories: ["Fitness Equipment", "Activewear"],
    products: [
      { title: "Adjustable Dumbbell Pair", cat: "fitness-equipment", tags: ["dumbbell", "strength", "home gym"], description: "Compact adjustable dumbbells that replace a full rack. Dial in weight quickly for strength sessions at home.", variants: [{ name: "5–25 lb", sku: "PFC-DB-25", price: 14900, stock: 12, options: { range: "5–25 lb" } }, { name: "5–50 lb", sku: "PFC-DB-50", price: 24900, sale: 21900, stock: 6, options: { range: "5–50 lb" } }], returnInfo: "30-day returns if unused in original packaging. Final sale once seals are broken." },
      { title: "Resistance Band Set", cat: "fitness-equipment", tags: ["bands", "mobility", "strength"], description: "Five latex-free resistance bands with carry pouch and door anchor. Colour-coded from light to extra-heavy.", variants: [{ name: "5-pack", sku: "PFC-BAND-5", price: 3200, stock: 40 }] },
      { title: "Speed Jump Rope", cat: "fitness-equipment", tags: ["cardio", "rope"], description: "Ball-bearing jump rope with adjustable cable length. Ideal for HIIT and warm-ups.", variants: [{ name: "Black", sku: "PFC-ROPE-BK", price: 1800, stock: 55, options: { color: "Black" } }, { name: "Teal", sku: "PFC-ROPE-TL", price: 1800, stock: 28, options: { color: "Teal" } }] },
      { title: "Insulated Training Bottle", cat: "fitness-equipment", tags: ["hydration", "bottle"], description: "24 oz stainless bottle that keeps drinks cold for hours. Leak-proof lid and wide mouth for ice.", variants: [{ name: "Slate", sku: "PFC-BTL-SL", price: 2800, stock: 0, options: { color: "Slate" } }], publish: "pending" },
      { title: "Training Shorts", cat: "activewear", tags: ["shorts", "activewear"], description: "Lightweight 7-inch training shorts with zip pocket and four-way stretch. Quick-dry knit.", variants: [{ name: "S", sku: "PFC-SH-S", price: 4200, stock: 20, options: { size: "S" } }, { name: "M", sku: "PFC-SH-M", price: 4200, stock: 24, options: { size: "M" } }, { name: "L", sku: "PFC-SH-L", price: 4200, stock: 18, options: { size: "L" } }] },
    ],
  },
  {
    store: "Vital Roots",
    owner: "Priya Raman",
    email: "priya@vital-roots.example.com",
    region: "CA",
    summary: "Clean supplements, plant proteins and daily wellness blends formulated for active lifestyles.",
    categories: ["Supplements & Nutrition", "Wellness Essentials"],
    products: [
      { title: "Plant Protein Powder", cat: "supplements-nutrition", tags: ["protein", "vegan", "nutrition"], description: "Pea and rice protein blend with 20g protein per serving. Unflavoured and chocolate options. Third-party tested (demo claim).", variants: [{ name: "Chocolate 1 lb", sku: "VR-PRO-CH", price: 3900, stock: 35, options: { flavor: "Chocolate" } }, { name: "Vanilla 1 lb", sku: "VR-PRO-VN", price: 3900, stock: 22, options: { flavor: "Vanilla" } }], returnInfo: "Unopened jars only within 30 days. Opened supplements are final sale." },
      { title: "Electrolyte Training Packs", cat: "supplements-nutrition", tags: ["electrolyte", "hydration", "training"], description: "Single-serve electrolyte sachets for long sessions. Sodium, potassium and magnesium.", variants: [{ name: "20 packs", sku: "VR-ELEC-20", price: 2400, stock: 50 }] },
      { title: "Creatine Monohydrate", cat: "supplements-nutrition", tags: ["creatine", "strength", "supplements"], description: "Micronized creatine for strength blocks. Unflavoured — mix into water or your shaker.", variants: [{ name: "300 g", sku: "VR-CREAT-300", price: 2900, sale: 2500, stock: 28 }] },
      { title: "Protein Shaker Bottle", cat: "fitness-equipment", tags: ["shaker", "protein", "gym accessory"], description: "Leak-proof 28 oz shaker with mixing ball and wide mouth. Fits most gym-bag side pockets.", variants: [{ name: "Black", sku: "VR-SHK-BK", price: 1600, stock: 60, options: { color: "Black" } }] },
    ],
  },

  {
    store: "Lotus Breath",
    owner: "Maya Chen",
    email: "maya@lotus-breath.example.com",
    region: "OR",
    summary: "Gym accessories for lifters — straps, wraps, assist bands and gloves for bar work.",
    categories: ["Fitness Equipment", "Activewear"],
    products: [
      { title: "Pull-Up Assist Band", cat: "fitness-equipment", tags: ["pull-up band", "bands", "gym accessory"], description: "Heavy-duty latex band for assisted pull-ups, mobility and warm-ups. Colour-coded resistance.", variants: [{ name: "Light", sku: "LB-BAND-L", price: 2200, stock: 20, options: { resistance: "Light" } }, { name: "Heavy", sku: "LB-BAND-H", price: 2800, stock: 14, options: { resistance: "Heavy" } }], returnInfo: "30-day returns if unused with tags." },
      { title: "Wrist Wraps", cat: "fitness-equipment", tags: ["wrist wraps", "strength", "gym accessory"], description: "Stiff cotton wraps with thumb loop for heavy presses. Adjustable velcro closure.", variants: [{ name: "Pair", sku: "LB-WRAP-1", price: 2400, stock: 35 }] },
      { title: "Lifting Straps Pair", cat: "fitness-equipment", tags: ["lifting straps", "strength", "gym accessory"], description: "Cotton deadlift straps with reinforced stitching. Lock in heavy pulls without grip failure.", variants: [{ name: "Standard", sku: "LB-STRAP-1", price: 1800, stock: 40 }] },
      { title: "Gym Lifting Gloves", cat: "activewear", tags: ["gym gloves", "lifting", "gym accessory"], description: "Padded palm gloves with wrist support for bar work and machine rows. Breathable mesh back.", variants: [{ name: "M", sku: "LB-GLV-M", price: 2600, stock: 18, options: { size: "M" } }, { name: "L", sku: "LB-GLV-L", price: 2600, stock: 16, options: { size: "L" } }], publish: "draft" },
    ],
  },
  {
    store: "Restore Lab",
    owner: "Sam Okonkwo",
    email: "sam@restore-lab.example.com",
    region: "TX",
    summary: "Recovery and core tools for athletes — rollers, percussion massage and ab training.",
    categories: ["Recovery & Self-Care", "Fitness Equipment"],
    products: [
      { title: "High-Density Foam Roller", cat: "recovery-self-care", tags: ["foam roller", "mobility"], description: "36-inch firm foam roller for myofascial release. Textured surface for deeper work.", variants: [{ name: "Firm", sku: "RL-ROLL-F", price: 3400, stock: 30 }] },
      { title: "Percussion Massage Gun", cat: "recovery-self-care", tags: ["massage", "recovery"], description: "Quiet brushless motor with 5 speeds and 4 heads. USB-C rechargeable; carry case included.", variants: [{ name: "Standard kit", sku: "RL-GUN-1", price: 12900, sale: 10900, stock: 10 }], returnInfo: "14-day returns if unused. Electronics must be unopened." },
      { title: "Cast Iron Kettlebell", cat: "fitness-equipment", tags: ["kettlebell", "strength"], description: "Powder-coated cast iron kettlebell with flat base. Single piece, no weak welds.", variants: [{ name: "16 kg", sku: "RL-KB-16", price: 5900, stock: 14, options: { weight: "16 kg" } }, { name: "24 kg", sku: "RL-KB-24", price: 7900, stock: 8, options: { weight: "24 kg" } }] },
      { title: "Ab Roller Wheel", cat: "fitness-equipment", tags: ["ab roller", "core", "gym accessory"], description: "Dual-wheel ab roller with non-slip grips. Compact core tool for home or commercial floors.", variants: [{ name: "Dual wheel", sku: "RL-AB-1", price: 2800, stock: 45 }] },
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
  await setCategoryCommission(adminA, catIds.get("supplements-nutrition")!, { rateBps: 1200, note: "Demo override — supplements category" });
  await db.marketplaceSettings.update({
    where: { id: 1 },
    data: {
      marketplaceName: "Abundance Exchange",
      tagline: "Gym gear & training accessories from independent makers.",
      heroHeadline: "Built for the gym — straps, wraps, bells and more",
      heroSubheadline: "Shop lifting accessories, strength tools and recovery gear from makers who train.",
      recruitmentCategories: ["Fitness", "Gym Accessories", "Nutrition", "Strength", "Recovery"],
    },
  });

  // Vendors: apply → admin approval → products → moderation
  const vendors: { actor: Actor; id: string; products: Awaited<ReturnType<typeof createProduct>>[] }[] = [];
  for (const v of VENDORS) {
    const applied = await applyAsVendor(null, {
      name: v.owner, email: v.email, password: DEMO_PASSWORD, storeName: v.store, businessName: `${v.store} LLC (demo)`, businessType: "company", country: "US", region: v.region,
      supportEmail: v.email, productCategories: v.categories, productSummary: v.summary, estimatedSkuCount: 20, fulfillmentMethod: "self_ship", agreeToTerms: true,
    });
    await db.session.deleteMany({ where: { userId: applied.user.id } });
    await changeVendorStatus(adminA, applied.vendor.id, { status: "UNDER_REVIEW" });
    await changeVendorStatus(adminA, applied.vendor.id, { status: "APPROVED", reason: "Demo approval" });
    await db.vendor.update({ where: { id: applied.vendor.id }, data: { description: v.summary, logoUrl: placeholder(`${v.store} logo`), bannerUrl: placeholder(`${v.store} shop banner`) } });
    const actor = actorOf(applied.user, { id: applied.vendor.id, status: "APPROVED" });
    const created = [];
    for (const p of v.products) {
      const input: ProductInput = {
        title: p.title, description: p.description, categoryId: catIds.get(p.cat)!, tags: p.tags,
        shippingInfo: "Ships within 3 business days (demo text).",
        returnInfo: p.returnInfo ?? "Follows marketplace return window unless marked final sale.",
        variants: p.variants.map((x) => ({ name: x.name, sku: x.sku, options: x.options ?? {}, priceCents: x.price, salePriceCents: x.sale ?? null, stock: x.stock, isActive: true })),
        images: [{ url: placeholder(p.title), alt: p.title, variantSku: null }],
      };
      const product = await createProduct(actor, input);
      if (p.publish !== "draft") await submitProduct(actor, product.id);
      if (!p.publish || p.publish === "publish") await moderateProduct(adminA, product.id, { decision: "approve" });
      created.push(product);
    }
    vendors.push({ actor, id: applied.vendor.id, products: created });
  }
  const [peak, vital, lotus, restore] = vendors;
  await setVendorCommissionOverride(adminA, vital.id, 800, "Demo launch-partner rate — placeholder");
  for (const p of [peak.products[0], vital.products[0], lotus.products[0]]) await moderateProduct(adminA, p.id, { decision: "feature" });
  await adjustStock(vital.actor, (await db.productVariant.findFirstOrThrow({ where: { sku: "VR-MULTI-60" } })).id, { delta: 12, note: "Demo restock" });

  // Pending applicants for the admin review queue
  await applyAsVendor(null, { name: "Rosa Delgado", email: "rosa@flow-studio.example.com", password: DEMO_PASSWORD, storeName: "Flow Studio Wear", businessName: "Flow Studio Wear (demo)", businessType: "sole_proprietor", country: "US", region: "CA", supportEmail: "rosa@flow-studio.example.com", productCategories: ["Activewear"], productSummary: "Sustainable yoga apparel and studio-ready sets made from recycled fibres.", estimatedSkuCount: 35, fulfillmentMethod: "self_ship", agreeToTerms: true });
  const review = await applyAsVendor(null, { name: "Tom Becker", email: "tom@trailfuel.example.com", password: DEMO_PASSWORD, storeName: "Trail Fuel Bars", businessName: "Trail Fuel Bars (demo)", businessType: "individual", country: "US", region: "CO", supportEmail: "tom@trailfuel.example.com", productCategories: ["Supplements & Nutrition"], productSummary: "Small-batch energy bars for hikers and endurance athletes.", estimatedSkuCount: 12, agreeToTerms: true });
  await changeVendorStatus(adminA, review.vendor.id, { status: "UNDER_REVIEW", reason: "Asked for lab test docs" });
  await db.session.deleteMany({ where: { user: { email: { in: ["rosa@flow-studio.example.com", "tom@trailfuel.example.com"] } } } });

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
  const o1 = await order(ava, [["PFC-BAND-5", 1], ["VR-TEA-20", 2], ["LB-MAT-68", 1]]);
  await payOrder(o1.id);
  for (const [v, carrier, tracking] of [[peak, "UPS", "1Z999AA10000000001"], [vital, "USPS", "9400100000000000000001"], [lotus, "USPS", "9400100000000000000002"]] as const) {
    await updateFulfillment(v.actor, vo(o1, v.id).id, { status: "SHIPPED", carrier, trackingNumber: tracking });
    await updateFulfillment(v.actor, vo(o1, v.id).id, { status: "DELIVERED" });
  }
  await createReview(ava, { orderItemId: vo(o1, peak.id).items[0].id, rating: 5, title: "Great bands", body: "Solid resistance and the door anchor is sturdy. Perfect for travel workouts." });
  await createReview(ava, { orderItemId: vo(o1, lotus.id).items[0].id, rating: 5, title: "Grip when sweaty", body: "Cork surface stays grippy through vinyasa. Love the natural feel." });
  const r1 = await requestRefund(ava, o1.number, { vendorOrderId: vo(o1, vital.id).id, items: [{ orderItemId: vo(o1, vital.id).items[0].id, quantity: 1 }], reason: "Tea box arrived crushed (demo)" });
  await decideRefund(adminA, r1.id, { decision: "approve", restock: false });

  // 2. Delivered order awaiting a refund decision
  const o2 = await order(ben, [["RL-GUN-1", 1], ["RL-ROLL-F", 1]]);
  await payOrder(o2.id);
  await updateFulfillment(restore.actor, vo(o2, restore.id).id, { status: "SHIPPED", carrier: "UPS", trackingNumber: "1Z999AA10000000002" });
  await updateFulfillment(restore.actor, vo(o2, restore.id).id, { status: "DELIVERED" });
  await requestRefund(ben, o2.number, { vendorOrderId: vo(o2, restore.id).id, items: [{ orderItemId: vo(o2, restore.id).items[0].id, quantity: 1 }], reason: "Massage gun battery issue (demo)" });

  // 3. Paid order waiting for vendors to ship
  const o3 = await order(chloe, [["VR-PRO-CH", 1], ["PFC-DB-25", 1], ["LB-CUSH-IN", 1]]);
  await payOrder(o3.id);
  await updateFulfillment(vital.actor, vo(o3, vital.id).id, { status: "PROCESSING" });

  // 4. Shipped order in transit
  const o4 = await order(ben, [["RL-SLEEP-7", 2], ["PFC-ROPE-TL", 1]]);
  await payOrder(o4.id);
  await updateFulfillment(restore.actor, vo(o4, restore.id).id, { status: "SHIPPED", carrier: "USPS", trackingNumber: "9400100000000000000004" });

  // 5. Declined payment
  const o5 = await order(chloe, [["VR-GREEN-30", 1]]);
  await payOrder(o5.id, "payment.failed");

  // 6. Checkout started but never paid
  await order(ava, [["PFC-SH-M", 1]]);

  // Payouts
  const p1 = await requestPayout(vital.actor, { amountCents: 2500 });
  await actOnPayout(adminA, p1.id, { action: "approve" });
  await actOnPayout(adminA, p1.id, { action: "record_payment", method: "BANK_TRANSFER", reference: "DEMO-TRX-0001" });
  await requestPayout(restore.actor, { amountCents: 2500 });

  // Support
  const t = await createTicket(ben, { name: ben.name, email: ben.email, subject: "Where is my recovery order?", message: "Hi, my tracking hasn't updated in two days. Can you check? (demo ticket)", orderNumber: o4.number });
  await replyToTicket(adminA, t.id, { body: "Thanks Ben — the carrier shows it in transit. We'll keep an eye on it. (demo reply)", status: "IN_PROGRESS" });
  await createTicket(null, { name: "Guest Visitor", email: "guest@example.com", subject: "Do you ship protein to Canada?", message: "I'd like to order plant protein to Toronto. Is that possible? (demo ticket)" });

  // Recruitment leads (fictitious)
  const lead1 = await addManualLead(adminA, { businessName: "Demo Lead: Summit Electrolytes", websiteUrl: "https://summit-electrolytes.example", sourceUrl: "https://summit-electrolytes.example", category: "Supplements & Nutrition", location: "Boulder, CO", contactEmail: "hello@summit-electrolytes.example", description: "FICTITIOUS demo lead. Clean electrolyte mixes for endurance athletes.", notes: "Demo record — not a real business." });
  await generateDraft(adminA, lead1.id);
  const lead2 = await addManualLead(adminA, { businessName: "Demo Lead: Align Reformer Wear", sourceUrl: "https://align-reformer.test/shop", websiteUrl: "https://align-reformer.test", category: "Activewear", location: "Austin, TX", description: "FICTITIOUS demo lead. Pilates studio apparel line." });
  await updateLead(adminA, lead2.id, { status: "QUALIFIED", followUpAt: new Date(Date.now() - 86_400_000).toISOString(), notes: "Follow up about wholesale minimums (demo)." });

  await ensureCmsContent();

  // Category images
  for (const c of CATEGORIES) {
    const id = catIds.get(c.slug);
    if (id) await db.category.update({ where: { id }, data: { imageUrl: placeholder(c.name) } });
  }

  await db.marketplaceSettings.update({ where: { id: 1 }, data: { payoutHoldDays: settings.payoutHoldDays } });

  console.log(`
Demo data created — Health + Wellness + Fitness niche (fictitious).
  Admin:     admin@example.com / ${process.env.SEED_ADMIN_PASSWORD ? "(SEED_ADMIN_PASSWORD)" : ADMIN_PASSWORD}
  Vendors:   ${VENDORS.map((v) => `${v.email} (${v.store})`).join("\n             ")}
             password: ${DEMO_PASSWORD}
  Customers: ava@example.com, ben@example.com, chloe@example.com / ${DEMO_PASSWORD}
`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());


