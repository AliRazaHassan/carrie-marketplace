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
  const [featured, newest, categories, vendors, promos, testimonials, posts] = await Promise.all([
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
    db.promoBlock.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 3 }),
    db.testimonial.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 6 }),
    db.blogPost.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
      take: 3,
      select: { id: true, slug: true, title: true, excerpt: true, coverUrl: true, authorName: true, publishedAt: true },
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

      {promos.length > 0 && (
        <section className="container-page py-12 sm:py-14">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">This season</h2>
            <p className="mt-1 text-sm text-muted">Campaigns and collections worth a look.</p>
          </div>
          <div className={`grid gap-4 ${promos.length === 1 ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {promos.map((p) => (
              <div key={p.id} className="relative overflow-hidden rounded-2xl border border-line bg-sand/40 p-6 sm:p-8">
                {p.imageUrl && <img src={p.imageUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20" />}
                <div className="relative">
                  <h3 className="text-lg font-semibold tracking-tight">{p.title}</h3>
                  <p className="mt-2 text-sm text-ink-soft">{p.body}</p>
                  {p.ctaLabel && p.ctaUrl && (
                    <Link href={p.ctaUrl} className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline">
                      {p.ctaLabel} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <VendorSpotlight vendors={spotlight} />

      {testimonials.length > 0 && (
        <section className="border-y border-line bg-white/60 py-12 sm:py-14">
          <div className="container-page">
            <div className="mb-8 max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What shoppers say</h2>
              <p className="mt-1 text-sm text-muted">Real feedback from buyers who train and recover with gear from our makers.</p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((t) => (
                <blockquote key={t.id} className="flex flex-col">
                  <div className="text-amber-600" aria-label={`${t.rating} out of 5 stars`}>
                    {"★".repeat(t.rating)}
                    <span className="text-line">{"★".repeat(5 - t.rating)}</span>
                  </div>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-soft">&ldquo;{t.quote}&rdquo;</p>
                  <footer className="mt-4 flex items-center gap-3">
                    {t.avatarUrl ? (
                      <img src={t.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                        {t.authorName.slice(0, 1)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold">{t.authorName}</div>
                      {t.authorRole && <div className="text-xs text-muted">{t.authorRole}</div>}
                    </div>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {posts.length > 0 && (
        <section className="container-page py-12 sm:py-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">From the journal</h2>
              <p className="mt-1 text-sm text-muted">Guides on training, recovery and shopping well.</p>
            </div>
            <Link href="/blog" className="text-sm font-semibold text-brand-700 hover:underline">
              All posts
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const cover = post.coverUrl || photoFor(post.title);
              return (
                <Link key={post.id} href={`/blog/${post.slug}`} className="group block">
                  <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-sand">
                    <img src={cover} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  </div>
                  <div className="mt-3 text-xs text-muted">
                    {post.authorName}
                    {post.publishedAt ? ` · ${post.publishedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                  </div>
                  <h3 className="mt-1 text-lg font-semibold tracking-tight group-hover:text-brand-700">{post.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{post.excerpt}</p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="container-page pb-4">
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-sand/50 px-6 py-8 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Need a product recommendation?</h2>
            <p className="mt-1 text-sm text-muted">Chat with the shopping assistant — it only suggests live listings from this marketplace.</p>
          </div>
          <ButtonLink href="/chat" size="lg">
            Open shopping chat
          </ButtonLink>
        </div>
      </section>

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


