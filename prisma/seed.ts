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
import { uniqueSlug } from "@/lib/slug";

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
    // Refuse silent TRUNCATE when users already exist (audit G04). Use SEED_FORCE=1 for an intentional wipe.
    if (users > 0) {
      console.warn("Users exist but catalog is empty; refusing automatic truncate. Set SEED_FORCE=1 (with SEED_ALLOW_PRODUCTION) to wipe and reseed.");
      return false;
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

/** US dropship H&W/fitness bestsellers — retitle + reprice by SKU without a full wipe. */
const BESTSELLER_BY_SKU: Record<
  string,
  { title: string; description: string; tags: string[]; price: number; sale?: number; featured?: boolean; categorySlug: string; variantName: string; options?: Record<string, string> }
> = {
  "PFC-DB-25": {
    title: "Foldable Push-Up Board",
    description: "Colour-coded push-up board with multiple grip positions for chest, shoulders and triceps. Folds flat for travel — a top US home-fitness seller.",
    tags: ["push-up board", "home fitness", "bestseller"],
    price: 2999,
    sale: 2499,
    featured: true,
    categorySlug: "fitness-equipment",
    variantName: "Standard",
    options: { kit: "Standard" },
  },
  "PFC-DB-50": {
    title: "Foldable Push-Up Board",
    description: "Colour-coded push-up board with multiple grip positions for chest, shoulders and triceps. Folds flat for travel — a top US home-fitness seller.",
    tags: ["push-up board", "home fitness", "bestseller"],
    price: 4199,
    sale: 3499,
    categorySlug: "fitness-equipment",
    variantName: "Pro kit",
    options: { kit: "Pro" },
  },
  "PFC-BAND-5": {
    title: "Resistance Band Set",
    description: "Five latex resistance bands with handles, door anchor and carry bag. Strength, mobility and rehab in one kit — consistent US bestseller.",
    tags: ["resistance bands", "home fitness", "bestseller"],
    price: 2499,
    sale: 1999,
    featured: true,
    categorySlug: "fitness-equipment",
    variantName: "5-pack",
  },
  "PFC-ROPE-BK": {
    title: "Adjustable Speed Jump Rope",
    description: "Ball-bearing speed rope with adjustable cable. Ideal for HIIT, warm-ups and cardio at home.",
    tags: ["jump rope", "cardio", "bestseller"],
    price: 1299,
    categorySlug: "fitness-equipment",
    variantName: "Black",
    options: { color: "Black" },
  },
  "PFC-ROPE-TL": {
    title: "Adjustable Speed Jump Rope",
    description: "Ball-bearing speed rope with adjustable cable. Ideal for HIIT, warm-ups and cardio at home.",
    tags: ["jump rope", "cardio", "bestseller"],
    price: 1299,
    categorySlug: "fitness-equipment",
    variantName: "Teal",
    options: { color: "Teal" },
  },
  "PFC-BTL-SL": {
    title: "Insulated Training Bottle",
    description: "24 oz stainless bottle that keeps drinks cold for hours. Leak-proof lid and wide mouth for ice.",
    tags: ["hydration", "bottle", "fitness"],
    price: 2299,
    categorySlug: "fitness-equipment",
    variantName: "Slate",
    options: { color: "Slate" },
  },
  "PFC-SH-S": {
    title: "Training Shorts",
    description: "Lightweight 7-inch training shorts with zip pocket and four-way stretch. Quick-dry knit.",
    tags: ["shorts", "activewear"],
    price: 3299,
    categorySlug: "activewear",
    variantName: "S",
    options: { size: "S" },
  },
  "PFC-SH-M": {
    title: "Training Shorts",
    description: "Lightweight 7-inch training shorts with zip pocket and four-way stretch. Quick-dry knit.",
    tags: ["shorts", "activewear"],
    price: 3299,
    categorySlug: "activewear",
    variantName: "M",
    options: { size: "M" },
  },
  "PFC-SH-L": {
    title: "Training Shorts",
    description: "Lightweight 7-inch training shorts with zip pocket and four-way stretch. Quick-dry knit.",
    tags: ["shorts", "activewear"],
    price: 3299,
    categorySlug: "activewear",
    variantName: "L",
    options: { size: "L" },
  },
  "VR-PRO-CH": {
    title: "Plant Protein Powder",
    description: "Pea and rice protein blend with 20g protein per serving. Chocolate option. Clean nutrition shoppers reorder.",
    tags: ["protein", "vegan", "nutrition", "bestseller"],
    price: 3899,
    featured: true,
    categorySlug: "supplements-nutrition",
    variantName: "Chocolate 1 lb",
    options: { flavor: "Chocolate" },
  },
  "VR-PRO-VN": {
    title: "Plant Protein Powder",
    description: "Pea and rice protein blend with 20g protein per serving. Vanilla option. Clean nutrition shoppers reorder.",
    tags: ["protein", "vegan", "nutrition", "bestseller"],
    price: 3899,
    categorySlug: "supplements-nutrition",
    variantName: "Vanilla 1 lb",
    options: { flavor: "Vanilla" },
  },
  "VR-TEA-20": {
    title: "3D Contoured Sleep Mask",
    description: "Soft blackout sleep mask with contoured eye cups — no pressure on eyelids. A top US wellness accessory.",
    tags: ["sleep mask", "wellness", "bestseller"],
    price: 1499,
    sale: 1299,
    featured: true,
    categorySlug: "wellness-essentials",
    variantName: "Black",
    options: { color: "Black" },
  },
  "VR-GREEN-30": {
    title: "Copper Compression Socks",
    description: "Graduated compression socks for travel, standing shifts and recovery days. Moisture-wicking knit.",
    tags: ["compression socks", "recovery", "bestseller"],
    price: 1699,
    featured: true,
    categorySlug: "recovery-self-care",
    variantName: "Pair",
  },
  "VR-ELEC-20": {
    title: "Electrolyte Training Packs",
    description: "Single-serve electrolyte sachets for long sessions. Sodium, potassium and magnesium.",
    tags: ["electrolyte", "hydration", "training"],
    price: 2499,
    categorySlug: "supplements-nutrition",
    variantName: "20 packs",
  },
  "VR-MULTI-60": {
    title: "Electrolyte Training Packs",
    description: "Single-serve electrolyte sachets for long sessions. Sodium, potassium and magnesium.",
    tags: ["electrolyte", "hydration", "training"],
    price: 2499,
    categorySlug: "supplements-nutrition",
    variantName: "20 packs",
  },
  "VR-CREAT-300": {
    title: "Creatine Monohydrate",
    description: "Micronized creatine for strength blocks. Unflavoured — mix into water or your shaker.",
    tags: ["creatine", "strength", "supplements"],
    price: 2499,
    sale: 2199,
    categorySlug: "supplements-nutrition",
    variantName: "300 g",
  },
  "VR-SHK-BK": {
    title: "Protein Shaker Bottle",
    description: "Leak-proof 28 oz shaker with mixing ball and wide mouth. Fits most gym-bag side pockets.",
    tags: ["shaker", "protein", "fitness"],
    price: 1499,
    categorySlug: "fitness-equipment",
    variantName: "Black",
    options: { color: "Black" },
  },
  "LB-MAT-68": {
    title: "Extra-Thick Yoga Mat",
    description: "Non-slip ½\" yoga mat with alignment markers. Extra cushion for joints — perennial US yoga bestseller.",
    tags: ["yoga mat", "yoga", "bestseller"],
    price: 3499,
    sale: 2999,
    featured: true,
    categorySlug: "yoga-mindfulness",
    variantName: '68"',
    options: { length: '68"' },
  },
  "LB-MAT-74": {
    title: "Extra-Thick Yoga Mat",
    description: "Non-slip ½\" yoga mat with alignment markers. Extra cushion for joints — perennial US yoga bestseller.",
    tags: ["yoga mat", "yoga", "bestseller"],
    price: 3999,
    categorySlug: "yoga-mindfulness",
    variantName: '74"',
    options: { length: '74"' },
  },
  "LB-CUSH-IN": {
    title: "Adjustable Posture Corrector",
    description: "Breathable posture brace with adjustable straps for desk days and light activity. Top wellness search item.",
    tags: ["posture corrector", "wellness", "bestseller"],
    price: 1999,
    sale: 1699,
    featured: true,
    categorySlug: "wellness-essentials",
    variantName: "S/M",
    options: { size: "S/M" },
  },
  "LB-CUSH-SD": {
    title: "Adjustable Posture Corrector",
    description: "Breathable posture brace with adjustable straps for desk days and light activity. Top wellness search item.",
    tags: ["posture corrector", "wellness", "bestseller"],
    price: 2199,
    categorySlug: "wellness-essentials",
    variantName: "L/XL",
    options: { size: "L/XL" },
  },
  "LB-BAND-L": {
    title: "Pull-Up Assist Band",
    description: "Heavy-duty latex band for assisted pull-ups, mobility and warm-ups. Colour-coded resistance.",
    tags: ["pull-up band", "bands", "fitness"],
    price: 2299,
    categorySlug: "fitness-equipment",
    variantName: "Light",
    options: { resistance: "Light" },
  },
  "LB-BAND-H": {
    title: "Pull-Up Assist Band",
    description: "Heavy-duty latex band for assisted pull-ups, mobility and warm-ups. Colour-coded resistance.",
    tags: ["pull-up band", "bands", "fitness"],
    price: 2899,
    categorySlug: "fitness-equipment",
    variantName: "Heavy",
    options: { resistance: "Heavy" },
  },
  "LB-WRAP-1": {
    title: "Electric Heating Pad",
    description: "Large heating pad with multiple heat settings and auto shut-off. Desk-day and recovery staple.",
    tags: ["heating pad", "recovery", "bestseller"],
    price: 2499,
    sale: 2199,
    featured: true,
    categorySlug: "recovery-self-care",
    variantName: "Standard",
  },
  "LB-STRAP-1": {
    title: "Neck & Shoulder Massager",
    description: "Shiatsu-style neck massager with heat for tight shoulders after screen time. High-volume wellness SKU.",
    tags: ["neck massager", "recovery", "bestseller"],
    price: 3999,
    sale: 3499,
    featured: true,
    categorySlug: "recovery-self-care",
    variantName: "Standard",
  },
  "LB-GLV-M": {
    title: "Non-Slip Yoga Socks",
    description: "Grip-sole yoga and Pilates socks with silicone dots. Studio and home practice favourite.",
    tags: ["yoga socks", "yoga", "bestseller"],
    price: 1299,
    categorySlug: "yoga-mindfulness",
    variantName: "M",
    options: { size: "M" },
  },
  "LB-GLV-L": {
    title: "Non-Slip Yoga Socks",
    description: "Grip-sole yoga and Pilates socks with silicone dots. Studio and home practice favourite.",
    tags: ["yoga socks", "yoga", "bestseller"],
    price: 1299,
    categorySlug: "yoga-mindfulness",
    variantName: "L",
    options: { size: "L" },
  },
  "RL-ROLL-F": {
    title: "High-Density Foam Roller",
    description: "Firm foam roller for myofascial release after workouts and desk days. One of the highest-volume US fitness accessories.",
    tags: ["foam roller", "recovery", "bestseller"],
    price: 2299,
    sale: 1899,
    featured: true,
    categorySlug: "recovery-self-care",
    variantName: 'Firm 18"',
  },
  "RL-GUN-1": {
    title: "Deep Tissue Massage Gun",
    description: "Quiet brushless percussion massager with multiple speeds and heads. Carry case included — dropship recovery favourite.",
    tags: ["massage gun", "recovery", "bestseller"],
    price: 4999,
    sale: 3999,
    featured: true,
    categorySlug: "recovery-self-care",
    variantName: "Standard kit",
  },
  "RL-KB-16": {
    title: "Electric Heating Pad",
    description: "Large heating pad with multiple heat settings and auto shut-off for sore backs and tight hips.",
    tags: ["heating pad", "recovery", "bestseller"],
    price: 2799,
    categorySlug: "recovery-self-care",
    variantName: "Standard",
  },
  "RL-KB-24": {
    title: "Electric Heating Pad",
    description: "XL heating pad with multiple heat settings and auto shut-off for full-back coverage.",
    tags: ["heating pad", "recovery", "bestseller"],
    price: 3499,
    categorySlug: "recovery-self-care",
    variantName: "XL",
  },
  "RL-SLEEP-7": {
    title: "Blackout Sleep Mask Pack",
    description: "Soft contoured sleep masks (pack) for travel and night-shift recovery. Lightweight wellness bestseller.",
    tags: ["sleep mask", "wellness", "bestseller"],
    price: 1299,
    featured: true,
    categorySlug: "wellness-essentials",
    variantName: "2-pack",
  },
  "RL-AB-1": {
    title: "Ab Roller Wheel",
    description: "Dual-wheel ab roller with non-slip grips. Compact core tool for home floors.",
    tags: ["ab roller", "core", "fitness"],
    price: 1899,
    categorySlug: "fitness-equipment",
    variantName: "Dual wheel",
  },
};

async function refreshDropshipBestsellers() {
  const categories = await db.category.findMany({ select: { id: true, slug: true } });
  const catId = new Map(categories.map((c) => [c.slug, c.id]));
  const updatedProducts = new Set<string>();

  for (const [sku, meta] of Object.entries(BESTSELLER_BY_SKU)) {
    const variant = await db.productVariant.findFirst({ where: { sku }, select: { id: true, productId: true } });
    if (!variant) continue;
    await db.productVariant.update({
      where: { id: variant.id },
      data: {
        name: meta.variantName,
        options: meta.options ?? {},
        priceCents: meta.price,
        salePriceCents: meta.sale ?? null,
      },
    });

    if (!updatedProducts.has(variant.productId)) {
      const categoryId = catId.get(meta.categorySlug);
      const slug = await uniqueSlug(meta.title, async (s) => {
        const clash = await db.product.findFirst({ where: { slug: s, NOT: { id: variant.productId } }, select: { id: true } });
        return !!clash;
      });
      await db.product.update({
        where: { id: variant.productId },
        data: {
          title: meta.title,
          slug,
          description: meta.description,
          tags: meta.tags,
          shippingInfo: "Ships within 3 business days.",
          isFeatured: meta.featured ?? false,
          ...(categoryId ? { categoryId } : {}),
        },
      });
      updatedProducts.add(variant.productId);
    } else if (meta.featured) {
      await db.product.update({ where: { id: variant.productId }, data: { isFeatured: true } });
    }
  }

  await db.vendor.updateMany({
    where: { name: "Peak Form Co" },
    data: {
      tagline: "Home fitness bestsellers — bands, ropes and push-up trainers.",
      description: "Portable training gear US shoppers reorder: resistance bands, jump ropes and foldable push-up boards.",
    },
  });
  await db.vendor.updateMany({
    where: { name: "Vital Roots" },
    data: {
      tagline: "Clean nutrition and daily wellness essentials.",
      description: "Plant protein, electrolytes, sleep masks and compression socks for active recovery.",
    },
  });
  await db.vendor.updateMany({
    where: { name: "Lotus Breath" },
    data: {
      tagline: "Yoga mats, posture support and desk-day wellness.",
      description: "Yoga mats, posture correctors, heating pads and neck massagers for home practice and recovery.",
    },
  });
  await db.vendor.updateMany({
    where: { name: "Restore Lab" },
    data: {
      tagline: "Recovery tools that sell — rollers, massage guns and sleep support.",
      description: "Foam rollers, percussion massage guns and sleep essentials for athletes and desk workers.",
    },
  });
}

/** Points demo listings at stock photography (also used after ephemeral-disk deploys). */
async function restorePlaceholders() {
  await refreshDropshipBestsellers();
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
      tagline: "Health, wellness & fitness bestsellers from independent makers.",
      heroHeadline: "Feel better. Move better. Shop bestsellers.",
      heroSubheadline: "Recovery tools, home fitness and daily wellness picks that shoppers actually reorder — from reviewed independent brands.",
      recruitmentCategories: ["Health & Wellness", "Fitness", "Recovery", "Nutrition", "Yoga"],
    },
  });
  console.log("Database already populated; dropship bestsellers refreshed and placeholder images restored.");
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
        { title: "Shop US bestsellers", body: "Massage guns, foam rollers, yoga mats, sleep masks and resistance bands from reviewed makers — one cart, one checkout.", ctaLabel: "Browse shops", ctaUrl: "/vendors", sortOrder: 0, isActive: true },
        { title: "Recovery week essentials", body: "Foam rollers, massage guns, heating pads and sleep support from makers who obsess over rest days.", ctaLabel: "Shop recovery", ctaUrl: "/products?category=recovery-self-care", sortOrder: 1, isActive: true },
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
  // Strip internal editing instructions from public promo copy (audit L07).
  const promos = await db.promoBlock.findMany({ select: { id: true, body: true } });
  for (const p of promos) {
    const cleaned = p.body.replace(/\s*\(Demo promo[^)]*\)\.?/gi, "").replace(/\s*\(demo[^)]*\)\.?/gi, "").trim();
    if (cleaned !== p.body) await db.promoBlock.update({ where: { id: p.id }, data: { body: cleaned } });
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

/** US market dropship bestsellers (Health & Wellness + Fitness) with realistic retail rates. */
const VENDORS: { store: string; owner: string; email: string; region: string; summary: string; categories: string[]; products: DemoProduct[] }[] = [
  {
    store: "Peak Form Co",
    owner: "Jordan Hale",
    email: "jordan@peak-form.example.com",
    region: "CO",
    summary: "Portable home-fitness bestsellers — push-up boards, resistance bands and jump ropes US shoppers reorder.",
    categories: ["Fitness Equipment", "Activewear"],
    products: [
      { title: "Foldable Push-Up Board", cat: "fitness-equipment", tags: ["push-up board", "home fitness", "bestseller"], description: "Colour-coded push-up board with multiple grip positions for chest, shoulders and triceps. Folds flat for travel — a top US home-fitness seller.", variants: [{ name: "Standard", sku: "PFC-DB-25", price: 2999, sale: 2499, stock: 40, options: { kit: "Standard" } }, { name: "Pro kit", sku: "PFC-DB-50", price: 4199, sale: 3499, stock: 22, options: { kit: "Pro" } }], returnInfo: "30-day returns if unused in original packaging." },
      { title: "Resistance Band Set", cat: "fitness-equipment", tags: ["resistance bands", "home fitness", "bestseller"], description: "Five latex resistance bands with handles, door anchor and carry bag. Strength, mobility and rehab in one kit.", variants: [{ name: "5-pack", sku: "PFC-BAND-5", price: 2499, sale: 1999, stock: 80 }] },
      { title: "Adjustable Speed Jump Rope", cat: "fitness-equipment", tags: ["jump rope", "cardio", "bestseller"], description: "Ball-bearing speed rope with adjustable cable. Ideal for HIIT, warm-ups and cardio at home.", variants: [{ name: "Black", sku: "PFC-ROPE-BK", price: 1299, stock: 90, options: { color: "Black" } }, { name: "Teal", sku: "PFC-ROPE-TL", price: 1299, stock: 55, options: { color: "Teal" } }] },
      { title: "Insulated Training Bottle", cat: "fitness-equipment", tags: ["hydration", "bottle", "fitness"], description: "24 oz stainless bottle that keeps drinks cold for hours. Leak-proof lid and wide mouth for ice.", variants: [{ name: "Slate", sku: "PFC-BTL-SL", price: 2299, stock: 0, options: { color: "Slate" } }], publish: "pending" },
      { title: "Training Shorts", cat: "activewear", tags: ["shorts", "activewear"], description: "Lightweight 7-inch training shorts with zip pocket and four-way stretch. Quick-dry knit.", variants: [{ name: "S", sku: "PFC-SH-S", price: 3299, stock: 20, options: { size: "S" } }, { name: "M", sku: "PFC-SH-M", price: 3299, stock: 24, options: { size: "M" } }, { name: "L", sku: "PFC-SH-L", price: 3299, stock: 18, options: { size: "L" } }] },
    ],
  },
  {
    store: "Vital Roots",
    owner: "Priya Raman",
    email: "priya@vital-roots.example.com",
    region: "CA",
    summary: "Clean nutrition plus daily wellness bestsellers — sleep masks, compression socks and plant protein.",
    categories: ["Supplements & Nutrition", "Wellness Essentials"],
    products: [
      { title: "Plant Protein Powder", cat: "supplements-nutrition", tags: ["protein", "vegan", "nutrition", "bestseller"], description: "Pea and rice protein blend with 20g protein per serving. Chocolate and vanilla. Clean nutrition shoppers reorder.", variants: [{ name: "Chocolate 1 lb", sku: "VR-PRO-CH", price: 3899, stock: 45, options: { flavor: "Chocolate" } }, { name: "Vanilla 1 lb", sku: "VR-PRO-VN", price: 3899, stock: 30, options: { flavor: "Vanilla" } }], returnInfo: "Unopened jars only within 30 days. Opened supplements are final sale." },
      { title: "3D Contoured Sleep Mask", cat: "wellness-essentials", tags: ["sleep mask", "wellness", "bestseller"], description: "Soft blackout sleep mask with contoured eye cups — no pressure on eyelids. A top US wellness accessory.", variants: [{ name: "Black", sku: "VR-TEA-20", price: 1499, sale: 1299, stock: 120, options: { color: "Black" } }] },
      { title: "Copper Compression Socks", cat: "recovery-self-care", tags: ["compression socks", "recovery", "bestseller"], description: "Graduated compression socks for travel, standing shifts and recovery days. Moisture-wicking knit.", variants: [{ name: "Pair", sku: "VR-GREEN-30", price: 1699, stock: 90 }] },
      { title: "Electrolyte Training Packs", cat: "supplements-nutrition", tags: ["electrolyte", "hydration", "training"], description: "Single-serve electrolyte sachets for long sessions. Sodium, potassium and magnesium.", variants: [{ name: "20 packs", sku: "VR-ELEC-20", price: 2499, stock: 60 }] },
      { title: "Protein Shaker Bottle", cat: "fitness-equipment", tags: ["shaker", "protein", "fitness"], description: "Leak-proof 28 oz shaker with mixing ball and wide mouth. Fits most gym-bag side pockets.", variants: [{ name: "Black", sku: "VR-SHK-BK", price: 1499, stock: 70, options: { color: "Black" } }] },
    ],
  },
  {
    store: "Lotus Breath",
    owner: "Maya Chen",
    email: "maya@lotus-breath.example.com",
    region: "OR",
    summary: "Yoga mats, posture support and desk-day wellness — bestsellers for home practice and recovery.",
    categories: ["Yoga & Mindfulness", "Recovery & Self-Care"],
    products: [
      { title: "Extra-Thick Yoga Mat", cat: "yoga-mindfulness", tags: ["yoga mat", "yoga", "bestseller"], description: "Non-slip ½\" yoga mat with alignment markers. Extra cushion for joints — perennial US yoga bestseller.", variants: [{ name: "68\"", sku: "LB-MAT-68", price: 3499, sale: 2999, stock: 35, options: { length: "68\"" } }, { name: "74\"", sku: "LB-MAT-74", price: 3999, stock: 20, options: { length: "74\"" } }], returnInfo: "30-day returns if unused with tags." },
      { title: "Adjustable Posture Corrector", cat: "wellness-essentials", tags: ["posture corrector", "wellness", "bestseller"], description: "Breathable posture brace with adjustable straps for desk days and light activity. Top wellness search item.", variants: [{ name: "S/M", sku: "LB-CUSH-IN", price: 1999, sale: 1699, stock: 50, options: { size: "S/M" } }, { name: "L/XL", sku: "LB-CUSH-SD", price: 2199, stock: 40, options: { size: "L/XL" } }] },
      { title: "Electric Heating Pad", cat: "recovery-self-care", tags: ["heating pad", "recovery", "bestseller"], description: "Large heating pad with multiple heat settings and auto shut-off. Desk-day and recovery staple.", variants: [{ name: "Standard", sku: "LB-WRAP-1", price: 2499, sale: 2199, stock: 40 }] },
      { title: "Neck & Shoulder Massager", cat: "recovery-self-care", tags: ["neck massager", "recovery", "bestseller"], description: "Shiatsu-style neck massager with heat for tight shoulders after screen time. High-volume wellness SKU.", variants: [{ name: "Standard", sku: "LB-STRAP-1", price: 3999, sale: 3499, stock: 28 }], returnInfo: "14-day returns if unused. Electronics must be unopened." },
      { title: "Non-Slip Yoga Socks", cat: "yoga-mindfulness", tags: ["yoga socks", "yoga", "bestseller"], description: "Grip-sole yoga and Pilates socks with silicone dots. Studio and home practice favourite.", variants: [{ name: "M", sku: "LB-GLV-M", price: 1299, stock: 45, options: { size: "M" } }, { name: "L", sku: "LB-GLV-L", price: 1299, stock: 40, options: { size: "L" } }], publish: "draft" },
    ],
  },
  {
    store: "Restore Lab",
    owner: "Sam Okonkwo",
    email: "sam@restore-lab.example.com",
    region: "TX",
    summary: "Recovery bestsellers — foam rollers, massage guns and sleep support for athletes and desk workers.",
    categories: ["Recovery & Self-Care", "Fitness Equipment"],
    products: [
      { title: "High-Density Foam Roller", cat: "recovery-self-care", tags: ["foam roller", "recovery", "bestseller"], description: "Firm foam roller for myofascial release after workouts and desk days. One of the highest-volume US fitness accessories.", variants: [{ name: "Firm 18\"", sku: "RL-ROLL-F", price: 2299, sale: 1899, stock: 55 }] },
      { title: "Deep Tissue Massage Gun", cat: "recovery-self-care", tags: ["massage gun", "recovery", "bestseller"], description: "Quiet brushless percussion massager with multiple speeds and heads. Carry case included — dropship recovery favourite.", variants: [{ name: "Standard kit", sku: "RL-GUN-1", price: 4999, sale: 3999, stock: 25 }], returnInfo: "14-day returns if unused. Electronics must be unopened." },
      { title: "Blackout Sleep Mask Pack", cat: "wellness-essentials", tags: ["sleep mask", "wellness", "bestseller"], description: "Soft contoured sleep masks (pack) for travel and night-shift recovery. Lightweight wellness bestseller.", variants: [{ name: "2-pack", sku: "RL-SLEEP-7", price: 1299, stock: 100 }] },
      { title: "Ab Roller Wheel", cat: "fitness-equipment", tags: ["ab roller", "core", "fitness"], description: "Dual-wheel ab roller with non-slip grips. Compact core tool for home floors.", variants: [{ name: "Dual wheel", sku: "RL-AB-1", price: 1899, stock: 60 }] },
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
      tagline: "Health, wellness & fitness bestsellers from independent makers.",
      heroHeadline: "Feel better. Move better. Shop bestsellers.",
      heroSubheadline: "Recovery tools, home fitness and daily wellness picks that shoppers actually reorder — from reviewed independent brands.",
      recruitmentCategories: ["Health & Wellness", "Fitness", "Recovery", "Nutrition", "Yoga"],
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
        shippingInfo: "Ships within 3 business days.",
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
  // Feature US dropship bestsellers on the homepage Best sellers shelf
  for (const p of [
    peak.products[0], // push-up board
    peak.products[1], // resistance bands
    vital.products[0], // plant protein
    vital.products[1], // sleep mask
    vital.products[2], // compression socks
    lotus.products[0], // yoga mat
    lotus.products[1], // posture corrector
    lotus.products[2], // heating pad
    lotus.products[3], // neck massager
    restore.products[0], // foam roller
    restore.products[1], // massage gun
    restore.products[2], // sleep mask pack
  ]) {
    await moderateProduct(adminA, p.id, { decision: "feature" });
  }
  await adjustStock(vital.actor, (await db.productVariant.findFirstOrThrow({ where: { sku: "VR-ELEC-20" } })).id, { delta: 12, note: "Demo restock" });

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
  await createReview(ava, { orderItemId: vo(o1, peak.id).items[0].id, rating: 5, title: "Great bands", body: "Solid resistance and the door anchor is sturdy. Perfect for home workouts." });
  await createReview(ava, { orderItemId: vo(o1, lotus.id).items[0].id, rating: 5, title: "Cushion that lasts", body: "Extra-thick mat stays grippy through vinyasa. Knees thank me on longer flows." });
  const r1 = await requestRefund(ava, o1.number, { vendorOrderId: vo(o1, vital.id).id, items: [{ orderItemId: vo(o1, vital.id).items[0].id, quantity: 1 }], reason: "Sleep mask packing crushed (demo)" });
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


