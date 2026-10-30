import Link from "next/link";
import { HomeHero } from "@/components/client/home-hero";
import { VendorSpotlight } from "@/components/client/vendor-spotlight";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { formatMoney } from "@/lib/money";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";

export default async function HomePage() {
  const settings = await getPageSettings();
  const [featured, newest, categories, vendors] = await Promise.all([
    searchProducts({ featuredOnly: true, pageSize: 8 }),
    searchProducts({ sort: "newest", pageSize: 8 }),
    db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }],
      take: 6,
      select: { id: true, slug: true, name: true, imageUrl: true },
    }),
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
  ]);
  const hasCatalog = newest.total > 0;
  const heroImage = photoFor("marketplace hero");
  const heroPool = [...featured.items];
  for (const p of newest.items) {
    if (heroPool.length >= 4) break;
    if (!heroPool.some((x) => x.id === p.id)) heroPool.push(p);
  }
  const heroProducts = heroPool.slice(0, 4).map((p) => ({
    slug: p.slug,
    title: p.title,
    imageUrl: p.imageUrl || photoFor(p.title),
    vendorName: p.vendorName,
    priceLabel: formatMoney(p.minPriceCents, settings.currency),
  }));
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
  const showFeatured = featured.items.length > 0;
  const productSection = showFeatured ? featured.items : newest.items;

  return (
    <>
      <HomeHero
        brand={settings.marketplaceName}
        tagline={settings.tagline}
        headline={settings.heroHeadline}
        subheadline={settings.heroSubheadline}
        backgroundImage={heroImage}
        products={heroProducts}
      />

      {!hasCatalog && (
        <section className="container-page py-12">
          <EmptyState
            title="Catalog coming soon"
            description="Approved shops are stocking products. Apply to sell if you make fitness or wellness goods."
            action={<ButtonLink href="/sell">Apply to sell</ButtonLink>}
          />
        </section>
      )}

      {categories.length > 0 && (
        <section className="container-page py-12 sm:py-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Shop by focus</h2>
              <p className="mt-1 text-sm text-muted">Fitness, nutrition, yoga and recovery.</p>
            </div>
            <Link href="/products" className="text-sm font-semibold text-brand-700 hover:underline">
              All products
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => {
              const image = c.imageUrl || photoFor(c.name);
              return (
                <Link key={c.id} href={`/products?category=${c.slug}`} className="group block">
                  <div className="aspect-[3/4] overflow-hidden rounded-2xl bg-sand">
                    <img src={image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                  </div>
                  <div className="mt-2 text-sm font-semibold tracking-tight group-hover:text-brand-700">{c.name}</div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {productSection.length > 0 && (
        <section className="border-y border-line bg-white/60 py-12 sm:py-14">
          <div className="container-page">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{showFeatured ? "Featured products" : "New arrivals"}</h2>
                <p className="mt-1 text-sm text-muted">Real listings from independent makers on Abundance Exchange.</p>
              </div>
              <Link href="/products" className="text-sm font-semibold text-brand-700 hover:underline">
                Browse all
              </Link>
            </div>
            <ProductGrid items={productSection} />
          </div>
        </section>
      )}

      <VendorSpotlight vendors={spotlight} />

      <section className="container-page py-12 sm:py-16">
        <div className="relative overflow-hidden rounded-[1.75rem]">
          <img src={photoFor("fitness equipment")} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-slate-950/75" />
          <div className="relative flex flex-col items-start gap-4 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <div>
              <h2 className="text-2xl font-semibold sm:text-3xl">Sell on Abundance Exchange</h2>
              <p className="mt-2 max-w-xl text-white/75">
                Reach buyers looking for fitness and wellness products. Review{" "}
                <Link href="/policies/vendor-terms" className="underline underline-offset-2">
                  vendor terms
                </Link>{" "}
                before you apply.
              </p>
            </div>
            <ButtonLink href="/sell" size="lg" className="!bg-white !text-slate-900 hover:!bg-amber-50">
              Apply to sell
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
