import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";

// Read the current catalog at request time; build workers may not reach the private database.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl().replace(/\/$/, "");
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/vendors`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/blog`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${base}/sell`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/support`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/chat`, changeFrequency: "monthly", priority: 0.4 },
  ];

  try {
    const [products, vendors, posts, pages, categories] = await Promise.all([
      db.product.findMany({
        where: {
          status: "PUBLISHED",
          seoNoIndex: false,
          vendor: { status: { in: ["APPROVED", "ACTIVE"] } },
        },
        select: { slug: true, updatedAt: true },
        take: 5000,
        orderBy: { updatedAt: "desc" },
      }),
      db.vendor.findMany({
        where: { status: { in: ["APPROVED", "ACTIVE"] } },
        select: { slug: true, updatedAt: true },
        take: 1000,
      }),
      db.blogPost.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
        take: 500,
      }),
      db.siteDocument.findMany({
        where: { key: { startsWith: "page." }, publishedAt: { not: null } },
        select: { key: true, publishedAt: true },
        take: 1000,
      }),
      db.category.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
        take: 200,
      }),
    ]);

    return [
      ...staticRoutes,
      ...pages.map((p) => ({
        url: `${base}/pages/${p.key.slice(5)}`,
        lastModified: p.publishedAt ?? undefined,
        changeFrequency: "monthly" as const,
        priority: 0.4,
      })),
      ...categories.map((c) => ({
        url: `${base}/products?category=${c.slug}`,
        lastModified: c.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
      ...products.map((p) => ({
        url: `${base}/products/${p.slug}`,
        lastModified: p.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
      ...vendors.map((v) => ({
        url: `${base}/vendors/${v.slug}`,
        lastModified: v.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.65,
      })),
      ...posts.map((p) => ({
        url: `${base}/blog/${p.slug}`,
        lastModified: p.updatedAt,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
    ];
  } catch {
    return staticRoutes;
  }
}
