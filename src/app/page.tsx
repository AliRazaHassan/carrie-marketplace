import Link from "next/link";
import { ShieldCheck, Store, Truck } from "lucide-react";
import { Suspense } from "react";
import { SearchBox } from "@/components/client/header-parts";
import { HomeHero } from "@/components/client/home-hero";
import { VendorSpotlight } from "@/components/client/vendor-spotlight";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";

export default async function HomePage() {
  const settings = await getPageSettings();
  const [featured, newest, categories, vendors, promos] = await Promise.all([
    searchProducts({ featuredOnly: true, pageSize: 8 }),
    searchProducts({ sort: "newest", pageSize: 8 }),
    db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }], take: 6, select: { id: true, slug: true, name: true, description: true, imageUrl: true } }),
    db.vendor.findMany({
      where: { status: { in: ["APPROVED", "ACTIVE"] }, products: { some: { status: "PUBLISHED" } } },
      orderBy: { approvedAt: "desc" },
      take: 4,
      select: {
        id: true,
        slug: true,
        name: true,
        tagline: true,
        logoUrl: true,
        bannerUrl: true,
        _count: { select: { products: { where: { status: "PUBLISHED" } } } },
        products: {
          where: { status: "PUBLISHED" },
          orderBy: { publishedAt: "desc" },
          take: 4,
          select: { id: true, slug: true, title: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
        },
      },
    }),
    db.promoBlock.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, take: 3 }),
  ]);
  const hasCatalog = newest.total > 0;
  const heroImage = photoFor("marketplace hero");
  const spotlight = vendors.map((v) => ({
    id: v.id,
    slug: v.slug,
    name: v.name,
    tagline: v.tagline,
    logoUrl: v.logoUrl,
    bannerUrl: v.bannerUrl || photoFor(v.name),
    productCount: v._count.products,
    products: v.products.map((p) => ({ id: p.id, slug: p.slug, title: p.title, imageUrl: p.images[0]?.url ?? null })),
  }));
  const promoBanners = [
    {
      id: "promo-fitness",
      title: "Fitness Equipment",
      body: "Dumbbells, bands and training tools for home and garage gyms.",
      ctaLabel: "Shop Fitness",
      ctaUrl: "/products?category=fitness-equipment",
      image: photoFor("fitness equipment"),
    },
    {
      id: "promo-wellness",
      title: "Yoga & Recovery",
      body: "Mats, cushions and recovery tools for mindful training.",
      ctaLabel: "Shop Yoga",
      ctaUrl: "/products?category=yoga-mindfulness",
      image: photoFor("yoga mindfulness"),
    },
    ...promos.slice(0, 1).map((p) => ({
      id: p.id,
      title: p.title,
      body: p.body,
      ctaLabel: p.ctaLabel ?? "Browse shops",
      ctaUrl: p.ctaUrl ?? "/vendors",
      image: photoFor("marketplace shop"),
    })),
  ];

  return (
    <>
      <HomeHero
        brand={settings.marketplaceName}
        tagline={settings.tagline}
        headline={settings.heroHeadline}
        subheadline={settings.heroSubheadline}
        backgroundImage={heroImage}
      />

      <section className="border-b border-line bg-white/50">
        <div className="container-page flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <Suspense>
              <SearchBox id="home-search" prominent label="Search the marketplace" />
            </Suspense>
          </div>
          {categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((c) => (
                <Link key={c.id} href={`/products?category=${c.slug}`} className="shrink-0 rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-soft hover:border-ink-soft hover:text-ink">
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="container-page grid gap-4 py-8 sm:grid-cols-3">
        {[
          { icon: ShieldCheck, title: "One secure checkout", text: "Pay once for items from several shops. Card details are handled by our payment provider." },
          { icon: Truck, title: "Tracking for every shop", text: "Each shop ships its part of your order and you can follow every shipment." },
          { icon: Store, title: "Reviewed independent sellers", text: "Every shop is reviewed and approved by our team before it can sell." },
        ].map((f) => (
          <div key={f.title} className="glass flex gap-3 rounded-2xl p-4">
            <f.icon className="mt-0.5 h-6 w-6 shrink-0 text-slate-800" aria-hidden />
            <div>
              <div className="font-semibold">{f.title}</div>
              <p className="text-sm text-muted">{f.text}</p>
            </div>
          </div>
        ))}
      </section>

      {!hasCatalog && (
        <section className="container-page py-8">
          <EmptyState title="The catalog is being stocked" description="Approved shops are adding their products. Check back soon, or apply to become one of the first sellers." action={<ButtonLink href="/sell">Apply to sell</ButtonLink>} />
        </section>
      )}

      {categories.length > 0 && (
        <section className="container-page py-8">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Shop by category</h2>
            <Link href="/products" className="text-sm font-medium text-slate-800 hover:underline">All products</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((c) => {
              const image = c.imageUrl || photoFor(c.name);
              return (
                <Link key={c.id} href={`/products?category=${c.slug}`} className="group relative overflow-hidden rounded-3xl">
                  <div className="aspect-[4/5]">
                    <img src={image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <div className="text-lg font-semibold">{c.name}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {featured.items.length > 0 && (
        <section className="container-page py-8">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Featured</h2>
            <Link href="/products" className="text-sm font-medium text-slate-800 hover:underline">Browse all</Link>
          </div>
          <ProductGrid items={featured.items} />
        </section>
      )}

      {promoBanners.length > 0 && (
        <section className="container-page grid gap-4 py-8 lg:grid-cols-2">
          {promoBanners.slice(0, 2).map((p) => (
            <Link key={p.id} href={p.ctaUrl || "/products"} className="group relative min-h-64 overflow-hidden rounded-[2rem]">
              <img src={p.image} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/45 to-transparent" />
              <div className="relative flex h-full min-h-64 flex-col justify-end p-6 text-white sm:p-8">
                <h3 className="text-2xl font-semibold sm:text-3xl">{p.title}</h3>
                <p className="mt-2 max-w-md text-sm text-white/80">{p.body}</p>
                {p.ctaLabel && <span className="mt-5 inline-flex w-fit rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-900">{p.ctaLabel}</span>}
              </div>
            </Link>
          ))}
        </section>
      )}

      {newest.items.length > 0 && (
        <section className="container-page py-8">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">New arrivals</h2>
            <Link href="/products?sort=newest" className="text-sm font-medium text-slate-800 hover:underline">See all</Link>
          </div>
          <ProductGrid items={newest.items} />
        </section>
      )}

      <VendorSpotlight vendors={spotlight} />

      <section className="container-page py-10">
        <div className="relative overflow-hidden rounded-[2rem]">
          <img src={photoFor("marketplace shop")} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-slate-950/70" />
          <div className="relative flex flex-col items-start gap-4 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <div>
              <h2 className="text-2xl font-semibold sm:text-3xl">Run an independent shop?</h2>
              <p className="mt-2 max-w-xl text-white/80">
                Reach new customers without building your own checkout. Review the{" "}
                <Link href="/policies/vendor-terms" className="underline underline-offset-2">vendor terms</Link>
                {" "}and{" "}
                <Link href="/policies/vendor-returns" className="underline underline-offset-2">vendor return policy</Link>
                {" "}before you apply.
              </p>
            </div>
            <ButtonLink href="/sell" size="lg">Apply to sell</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
