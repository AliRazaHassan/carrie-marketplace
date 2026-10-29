import Link from "next/link";
import { ShieldCheck, Store, Truck } from "lucide-react";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { getPageSettings, money } from "@/lib/page-data";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";
import { plural } from "@/lib/text";

export default async function HomePage() {
  const [settings, fmt] = await Promise.all([getPageSettings(), money()]);
  const [featured, newest, categories, vendors, promos] = await Promise.all([
    searchProducts({ featuredOnly: true, pageSize: 8 }),
    searchProducts({ sort: "newest", pageSize: 8 }),
    db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }], take: 6, select: { id: true, slug: true, name: true, description: true, imageUrl: true } }),
    db.vendor.findMany({
      where: { status: { in: ["APPROVED", "ACTIVE"] }, products: { some: { status: "PUBLISHED" } } },
      orderBy: { approvedAt: "desc" },
      take: 4,
      select: { id: true, slug: true, name: true, tagline: true, logoUrl: true, bannerUrl: true, _count: { select: { products: { where: { status: "PUBLISHED" } } } } },
    }),
    db.promoBlock.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, take: 3 }),
  ]);
  const hasCatalog = newest.total > 0;

  return (
    <>
      <section className="border-b border-line bg-gradient-to-b from-brand-50 to-paper">
        <div className="container-page grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">{settings.tagline}</p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight text-brand-900 sm:text-5xl">{settings.heroHeadline}</h1>
            <p className="mt-4 max-w-xl text-lg text-ink-soft">{settings.heroSubheadline}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/products" size="lg">Start shopping</ButtonLink>
              <ButtonLink href="/sell" size="lg" variant="secondary">Sell with us</ButtonLink>
            </div>
          </div>
          {featured.items.length + newest.items.length > 0 && (
            <div className="grid grid-cols-2 gap-3" aria-hidden>
              {[...featured.items, ...newest.items].slice(0, 4).map((p, i) => (
                <div key={p.id + i} className={`overflow-hidden rounded-2xl border border-line bg-sand ${i % 2 ? "translate-y-6" : ""}`}>
                  {p.imageUrl && <img src={p.imageUrl} alt="" className="aspect-square h-full w-full object-cover" />}
                </div>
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
          <div key={f.title} className="flex gap-3 rounded-2xl p-2">
            <f.icon className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" aria-hidden />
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
            <Link href="/products" className="text-sm font-medium text-brand-700 hover:underline">All products</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => (
              <Link key={c.id} href={`/products?category=${c.slug}`} className="group overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand-200">
                <div className="aspect-[4/3] bg-sand">{c.imageUrl && <img src={c.imageUrl} alt="" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />}</div>
                <div className="p-3 text-sm font-medium">{c.name}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {featured.items.length > 0 && (
        <section className="container-page py-8">
          <h2 className="mb-5 text-2xl font-semibold">Featured</h2>
          <ProductGrid items={featured.items} fmt={fmt} />
        </section>
      )}

      {promos.length > 0 && (
        <section className="container-page grid gap-4 py-8 md:grid-cols-3">
          {promos.map((p) => (
            <div key={p.id} className="flex flex-col justify-between rounded-2xl bg-brand-800 p-6 text-white">
              <div>
                <h3 className="text-xl font-semibold">{p.title}</h3>
                <p className="mt-2 text-sm text-brand-100">{p.body}</p>
              </div>
              {p.ctaUrl && p.ctaLabel && (
                <Link href={p.ctaUrl} className="mt-4 inline-flex w-fit rounded-lg bg-white px-4 py-2 text-sm font-medium text-brand-800 hover:bg-brand-50">
                  {p.ctaLabel}
                </Link>
              )}
            </div>
          ))}
        </section>
      )}

      {newest.items.length > 0 && (
        <section className="container-page py-8">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">New arrivals</h2>
            <Link href="/products?sort=newest" className="text-sm font-medium text-brand-700 hover:underline">See all</Link>
          </div>
          <ProductGrid items={newest.items} fmt={fmt} />
        </section>
      )}

      {vendors.length > 0 && (
        <section className="container-page py-8">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-2xl font-semibold">Meet the shops</h2>
            <Link href="/vendors" className="text-sm font-medium text-brand-700 hover:underline">All shops</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {vendors.map((v) => (
              <Link key={v.id} href={`/vendors/${v.slug}`} className="overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand-200">
                <div className="h-24 bg-brand-100">{v.bannerUrl && <img src={v.bannerUrl} alt="" className="h-full w-full object-cover" />}</div>
                <div className="p-4">
                  <div className="font-semibold">{v.name}</div>
                  {v.tagline && <p className="mt-1 line-clamp-2 text-sm text-muted">{v.tagline}</p>}
                  <div className="mt-2 text-xs text-muted">{plural(v._count.products, "product")}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container-page py-10">
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-accent-100 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Run an independent shop?</h2>
            <p className="mt-1 text-ink-soft">Reach new customers without building your own checkout. Apply in a few minutes.</p>
          </div>
          <ButtonLink href="/sell" size="lg">Apply to sell</ButtonLink>
        </div>
      </section>
    </>
  );
}
