import Link from "next/link";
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
        headline={settings.heroHeadline}
        subheadline={settings.heroSubheadline}
        backgroundImage={heroImage}
      />

      {!hasCatalog && (
        <section className="container-page py-14">
          <EmptyState
            title="The catalog is being stocked"
            description="Approved shops are adding their products. Check back soon, or apply to become one of the first sellers."
            action={<ButtonLink href="/sell">Apply to sell</ButtonLink>}
          />
        </section>
      )}

      {categories.length > 0 && (
        <section className="border-b border-line/80 bg-[#f3f7f4]">
          <div className="container-page py-14 sm:py-16">
            <div className="mb-8 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl tracking-tight text-ink sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                  Shop by focus
                </h2>
                <p className="mt-2 max-w-lg text-sm text-muted sm:text-base">Fitness, nutrition, yoga and recovery — pick a lane.</p>
              </div>
              <Link href="/products" className="hidden text-sm font-semibold text-[#1b5c45] underline-offset-4 hover:underline sm:inline">
                All products
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
              {categories.map((c) => {
                const image = c.imageUrl || photoFor(c.name);
                return (
                  <Link key={c.id} href={`/products?category=${c.slug}`} className="group block">
                    <div className="aspect-[3/4] overflow-hidden bg-[#d5e3db]">
                      <img
                        src={image}
                        alt=""
                        className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-[1.05]"
                      />
                    </div>
                    <div className="mt-3 text-sm font-semibold tracking-tight text-ink group-hover:text-[#1b5c45] sm:text-base">{c.name}</div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {productSection.length > 0 && (
        <section className="container-page py-14 sm:py-16">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl tracking-tight sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                {showFeatured ? "Featured picks" : "New arrivals"}
              </h2>
              <p className="mt-2 text-sm text-muted sm:text-base">
                {showFeatured ? "Hand-picked gear, supplements and recovery tools." : "Fresh listings from independent makers."}
              </p>
            </div>
            <Link href={showFeatured ? "/products" : "/products?sort=newest"} className="text-sm font-semibold text-[#1b5c45] underline-offset-4 hover:underline">
              Browse all
            </Link>
          </div>
          <ProductGrid items={productSection} />
        </section>
      )}

      <VendorSpotlight vendors={spotlight} />

      <section className="bg-[#163028] text-[#e7f3ec]">
        <div className="container-page flex flex-col gap-6 py-16 sm:flex-row sm:items-center sm:justify-between sm:py-20">
          <div className="max-w-xl">
            <h2 className="text-3xl tracking-tight sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
              Sell on Vital Market
            </h2>
            <p className="mt-3 text-base leading-relaxed text-white/65">
              Independent fitness and wellness brands — one checkout, reviewed shops. Read the{" "}
              <Link href="/policies/vendor-terms" className="underline underline-offset-2 hover:text-white">
                vendor terms
              </Link>{" "}
              before you apply.
            </p>
          </div>
          <ButtonLink href="/sell" size="lg" className="!rounded-none !bg-[#b8e0cb] !text-[#0c1c17] hover:!bg-white">
            Apply to sell
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
