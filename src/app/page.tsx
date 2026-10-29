import Link from "next/link";
import { ShieldCheck, Store, Truck } from "lucide-react";
import { Suspense } from "react";
import { SearchBox } from "@/components/client/header-parts";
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
      id: "promo-home",
      title: "Home & Living",
      body: "Ceramics, textiles and pieces for the table — from independent makers.",
      ctaLabel: "Shop Home",
      ctaUrl: "/products?category=home-living",
      image: photoFor("home living"),
    },
    {
      id: "promo-bath",
      title: "Bath & Body",
      body: "Soaps, soaks and balms made in small batches.",
      ctaLabel: "Shop Bath",
      ctaUrl: "/products?category=bath-body",
      image: photoFor("bath body"),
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
      <section className="relative isolate min-h-[72vh] overflow-hidden">
        <img src={heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/55 to-slate-950/25" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.12),transparent_45%)]" />
        <div className="container-page relative grid min-h-[72vh] items-center gap-10 py-16 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="max-w-xl text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">{settings.tagline}</p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">{settings.heroHeadline}</h1>
            <p className="mt-5 text-lg text-white/80">{settings.heroSubheadline}</p>
            <div className="mt-8">
              <Suspense>
                <SearchBox id="hero-search" prominent label="Find a product" />
              </Suspense>
            </div>
            {categories.length > 0 && (
              <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
                {categories.map((c) => (
                  <Link key={c.id} href={`/products?category=${c.slug}`} className="shrink-0 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur hover:bg-white/20">
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/products" size="lg">Start shopping</ButtonLink>
              <Link href="/sell" className="inline-flex h-12 items-center justify-center rounded-lg border border-white/40 px-6 text-base font-medium text-white hover:bg-white/10">
                Sell with us
              </Link>
            </div>
          </div>
          {featured.items.length > 0 && (
            <div className="hidden gap-3 lg:grid lg:grid-cols-2" aria-label="Featured products">
              {featured.items.slice(0, 4).map((p, i) => (
                <Link key={p.id} href={`/products/${p.slug}`} className={`overflow-hidden rounded-3xl border border-white/20 bg-white/10 p-2 backdrop-blur ${i === 0 ? "row-span-2" : ""}`}>
                  {p.imageUrl && <img src={p.imageUrl} alt={p.title} className={`w-full rounded-2xl object-cover ${i === 0 ? "h-full min-h-72" : "aspect-square"}`} />}
                  <div className="px-2 py-2 text-sm font-medium text-white">{p.title}</div>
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
              <p className="mt-2 max-w-xl text-white/80">Reach new customers without building your own checkout. Apply in a few minutes.</p>
            </div>
            <ButtonLink href="/sell" size="lg">Apply to sell</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
