import type { HomepageSection, HeroSlide } from "@prisma/client";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { listHeroSlides } from "./service";

export type SectionConfig = {
  source?: string;
  category?: string;
  query?: string;
  limit?: number;
  featuredOnly?: boolean;
  productIds?: string[];
};

function cfg(section: HomepageSection): SectionConfig {
  const raw = section.config;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as SectionConfig;
}

function limitOf(section: HomepageSection, fallback: number) {
  const n = cfg(section).limit;
  if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
  return Math.min(24, Math.max(1, Math.floor(n)));
}

/** Loads homepage content driven by HomepageSection / HeroSlide. Falls back to legacy full layout when no sections exist. */
export async function loadStorefrontHomepage(preview = false) {
  const snapshot = await db.siteDocument.findUnique({
    where: { key: "homepage" },
  });
  const live = (preview ? null : snapshot?.publishedJson) as unknown as {
    sections: HomepageSection[];
    slides: HeroSlide[];
  } | null;
  const [draftSections, draftSlides] = live
    ? [live.sections, live.slides]
    : await Promise.all([
        db.homepageSection.findMany({ orderBy: { sortOrder: "asc" } }),
        listHeroSlides(false),
      ]);
  const sections = draftSections
    .filter((s) => s.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const slides = draftSlides
    .filter((s) => s.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const useBuilder = !!live || draftSections.length > 0;
  const enabled = useBuilder ? new Set(sections.map((s) => s.key)) : null;
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const order = useBuilder ? sections.map((s) => s.key) : DEFAULT_ORDER;

  const need = (key: string) => !enabled || enabled.has(key);
  const filters = (key: string) => {
    const c = cfg(byKey.get(key) ?? stub(key));
    return {
      ...(c.category ? { category: c.category } : {}),
      ...(c.query ? { q: c.query } : {}),
      ...(typeof c.featuredOnly === "boolean"
        ? { featuredOnly: c.featuredOnly }
        : {}),
    };
  };

  const [
    bestsellers,
    newest,
    fitness,
    wellness,
    nutrition,
    recovery,
    categories,
    vendors,
    promos,
    testimonials,
    posts,
  ] = await Promise.all([
    need("bestsellers")
      ? searchProducts({
          featuredOnly:
            cfg(byKey.get("bestsellers") ?? stub("bestsellers"))
              .featuredOnly !== false,
          pageSize: limitOf(byKey.get("bestsellers") ?? stub("bestsellers"), 8),
          ...filters("bestsellers"),
          ...(cfg(byKey.get("bestsellers") ?? stub("bestsellers")).category
            ? { category: cfg(byKey.get("bestsellers")!).category }
            : {}),
          ...(cfg(byKey.get("bestsellers") ?? stub("bestsellers")).query
            ? { q: cfg(byKey.get("bestsellers")!).query }
            : {}),
        })
      : emptyProducts(),
    need("newest")
      ? searchProducts({
          sort: "newest",
          pageSize: limitOf(byKey.get("newest") ?? stub("newest"), 8),
          ...filters("newest"),
        })
      : emptyProducts(),
    need("fitness")
      ? searchProducts({
          category:
            cfg(byKey.get("fitness") ?? stub("fitness")).category ??
            "fitness-equipment",
          pageSize: limitOf(byKey.get("fitness") ?? stub("fitness"), 4),
          ...filters("fitness"),
        })
      : emptyProducts(),
    need("wellness")
      ? searchProducts({
          q:
            cfg(byKey.get("wellness") ?? stub("wellness")).query ??
            "sleep mask posture yoga wellness compression",
          pageSize: limitOf(byKey.get("wellness") ?? stub("wellness"), 4),
          ...filters("wellness"),
        })
      : emptyProducts(),
    need("nutrition")
      ? searchProducts({
          category:
            cfg(byKey.get("nutrition") ?? stub("nutrition")).category ??
            "supplements-nutrition",
          pageSize: limitOf(byKey.get("nutrition") ?? stub("nutrition"), 4),
          ...filters("nutrition"),
        })
      : emptyProducts(),
    need("recovery")
      ? searchProducts({
          category:
            cfg(byKey.get("recovery") ?? stub("recovery")).category ??
            "recovery-self-care",
          pageSize: limitOf(byKey.get("recovery") ?? stub("recovery"), 4),
          ...filters("recovery"),
        })
      : emptyProducts(),
    need("categories")
      ? db.category.findMany({
          where: { isActive: true, parentId: null },
          orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
          take: limitOf(byKey.get("categories") ?? stub("categories"), 6),
          select: { id: true, slug: true, name: true, imageUrl: true },
        })
      : Promise.resolve([]),
    need("vendors")
      ? db.vendor.findMany({
          where: {
            status: { in: ["APPROVED", "ACTIVE"] },
            products: { some: { status: "PUBLISHED" } },
          },
          orderBy: { approvedAt: "desc" },
          take: limitOf(byKey.get("vendors") ?? stub("vendors"), 4),
          select: {
            id: true,
            slug: true,
            name: true,
            tagline: true,
            logoUrl: true,
            bannerUrl: true,
            _count: {
              select: { products: { where: { status: "PUBLISHED" } } },
            },
            products: {
              where: { status: "PUBLISHED" },
              orderBy: { publishedAt: "desc" },
              take: 4,
              select: {
                id: true,
                slug: true,
                title: true,
                images: {
                  orderBy: { sortOrder: "asc" },
                  take: 1,
                  select: { url: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    need("promos")
      ? db.promoBlock.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          take: limitOf(byKey.get("promos") ?? stub("promos"), 3),
        })
      : Promise.resolve([]),
    need("testimonials")
      ? db.testimonial.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          take: limitOf(byKey.get("testimonials") ?? stub("testimonials"), 6),
        })
      : Promise.resolve([]),
    need("blog")
      ? db.blogPost.findMany({
          where: { published: true },
          orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
          take: limitOf(byKey.get("blog") ?? stub("blog"), 3),
          select: {
            id: true,
            slug: true,
            title: true,
            excerpt: true,
            coverUrl: true,
            authorName: true,
            publishedAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const customProducts = Object.fromEntries(
    await Promise.all(
      sections
        .filter(
          (s) => s.key.startsWith("custom_") && cfg(s).source === "products",
        )
        .map(
          async (s) =>
            [
              s.key,
              await searchProducts({
                q: cfg(s).query,
                category: cfg(s).category,
                pageSize: limitOf(s, 8),
              }),
            ] as const,
        ),
    ),
  );
  return {
    customProducts,
    useBuilder,
    order,
    byKey,
    slides: slides as HeroSlide[],
    showHero: !enabled || enabled.has("hero"),
    bestsellers,
    newest,
    fitness,
    wellness,
    nutrition,
    recovery,
    categories,
    vendors,
    promos,
    testimonials,
    posts,
    showChatCta: !enabled || enabled.has("chat_cta"),
    showSellCta: !enabled || enabled.has("sell_cta"),
  };
}

const DEFAULT_ORDER = [
  "hero",
  "categories",
  "bestsellers",
  "newest",
  "fitness",
  "wellness",
  "nutrition",
  "recovery",
  "promos",
  "vendors",
  "testimonials",
  "blog",
  "chat_cta",
  "sell_cta",
];

function stub(key: string): HomepageSection {
  return {
    id: key,
    key,
    title: key,
    subtitle: null,
    description: null,
    ctaLabel: null,
    ctaUrl: null,
    imageUrl: null,
    enabled: true,
    sortOrder: 0,
    config: {},
    publishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function emptyProducts() {
  return {
    items: [] as Awaited<ReturnType<typeof searchProducts>>["items"],
    total: 0,
    page: 1,
    pageSize: 0,
    pages: 0,
  };
}

export function sectionCopy(
  section: HomepageSection | undefined,
  fallbackTitle: string,
  fallbackDescription?: string,
) {
  return {
    title: section?.title?.trim() || fallbackTitle,
    description:
      section?.subtitle?.trim() ||
      section?.description?.trim() ||
      fallbackDescription,
    href: section?.ctaUrl?.trim() || undefined,
    linkLabel: section?.ctaLabel?.trim() || "See all",
  };
}
