import Link from "next/link";
import { HomeHero } from "@/components/client/home-hero";
import { VendorSpotlight } from "@/components/client/vendor-spotlight";
import { RevealSection } from "@/components/client/reveal-section";
import { LottieMark } from "@/components/client/lottie-mark";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { formatMoney } from "@/lib/money";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";

export default async function HomePage() {
  const settings = await getPageSettings();
  const [featured, newest, fitness, yoga, nutrition, recovery, topRated, under50, categories, vendors, promos, testimonials, posts] =
    await Promise.all([
      searchProducts({ featuredOnly: true, pageSize: 8 }),
      searchProducts({ sort: "newest", pageSize: 8 }),
      searchProducts({ category: "fitness-equipment", pageSize: 4 }),
      searchProducts({ category: "yoga-mindfulness", pageSize: 4 }),
      searchProducts({ category: "supplements-nutrition", pageSize: 4 }),
      searchProducts({ category: "recovery-self-care", pageSize: 4 }),
      searchProducts({ sort: "rating", pageSize: 8 }),
      searchProducts({ maxPrice: 5000, sort: "price_asc", pageSize: 4 }),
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

  const categoryLottie: Record<string, string> = {
    "fitness-equipment": "/lottie/fitness.json",
    activewear: "/lottie/fitness.json",
    "supplements-nutrition": "/lottie/nutrition.json",
    "yoga-mindfulness": "/lottie/yoga.json",
    "recovery-self-care": "/lottie/recovery.json",
    "wellness-essentials": "/lottie/sparkle.json",
  };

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
        <RevealSection
          title="Shop by focus"
          description="Fitness, nutrition, yoga and recovery."
          href="/products"
          linkLabel="All products"
          lottie="/lottie/shopping.json"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map((c) => {
              const image = c.imageUrl || photoFor(c.name);
              return (
                <Link key={c.id} href={`/products?category=${c.slug}`} className="group block">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-sand">
                    <img src={image} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                    {categoryLottie[c.slug] && (
                      <div className="pointer-events-none absolute bottom-2 right-2 h-10 w-10 rounded-full bg-white/85 p-1 shadow-sm backdrop-blur-sm sm:h-12 sm:w-12">
                        <LottieMark src={categoryLottie[c.slug]} className="h-full w-full" />
                      </div>
                    )}
                  </div>
                  <div className="mt-2 text-sm font-semibold tracking-tight group-hover:text-brand-700">{c.name}</div>
                </Link>
              );
            })}
          </div>
        </RevealSection>
      )}

      {featured.items.length > 0 && (
        <RevealSection
          title="Featured products"
          description="Editor picks from independent makers on Abundance Exchange."
          href="/products"
          linkLabel="Browse all"
          lottie="/lottie/sparkle.json"
          tone="band"
        >
          <ProductGrid items={featured.items} />
        </RevealSection>
      )}

      {newest.items.length > 0 && (
        <RevealSection
          title="New arrivals"
          description="Fresh listings just published by our shops."
          href="/products?sort=newest"
          linkLabel="See newest"
          lottie="/lottie/shopping.json"
        >
          <ProductGrid items={newest.items} />
        </RevealSection>
      )}

      {fitness.items.length > 0 && (
        <RevealSection
          title="Train harder"
          description="Equipment from makers who obsess over every rep."
          href="/products?category=fitness-equipment"
          linkLabel="Shop fitness"
          lottie="/lottie/fitness.json"
          tone="sand"
        >
          <ProductGrid items={fitness.items} />
        </RevealSection>
      )}

      {yoga.items.length > 0 && (
        <RevealSection
          title="Yoga & stillness"
          description="Mats, cushions and tools for practice at home or studio."
          href="/products?category=yoga-mindfulness"
          linkLabel="Shop yoga"
          lottie="/lottie/yoga.json"
        >
          <ProductGrid items={yoga.items} />
        </RevealSection>
      )}

      {nutrition.items.length > 0 && (
        <RevealSection
          title="Fuel clean"
          description="Plant protein, greens and daily supplements without the hype."
          href="/products?category=supplements-nutrition"
          linkLabel="Shop nutrition"
          lottie="/lottie/nutrition.json"
          tone="band"
        >
          <ProductGrid items={nutrition.items} />
        </RevealSection>
      )}

      {recovery.items.length > 0 && (
        <RevealSection
          title="Recover well"
          description="Foam rollers, massage tools and rest-day essentials."
          href="/products?category=recovery-self-care"
          linkLabel="Shop recovery"
          lottie="/lottie/recovery.json"
        >
          <ProductGrid items={recovery.items} />
        </RevealSection>
      )}

      {under50.items.length > 0 && (
        <RevealSection
          title="Under $50"
          description="Smart picks that keep the cart light."
          href="/products?max=50"
          linkLabel="See more deals"
          lottie="/lottie/sparkle.json"
          tone="sand"
        >
          <ProductGrid items={under50.items} />
        </RevealSection>
      )}

      {topRated.items.length > 0 && (
        <RevealSection
          title="Top rated"
          description="Highest-reviewed products from real shoppers."
          href="/products?sort=rating"
          linkLabel="Browse by rating"
          lottie="/lottie/sparkle.json"
        >
          <ProductGrid items={topRated.items} />
        </RevealSection>
      )}

      {promos.length > 0 && (
        <RevealSection title="This season" description="Campaigns and collections worth a look." lottie="/lottie/shopping.json">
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
        </RevealSection>
      )}

      <VendorSpotlight vendors={spotlight} />

      {testimonials.length > 0 && (
        <RevealSection
          title="What shoppers say"
          description="Real feedback from buyers who train and recover with gear from our makers."
          lottie="/lottie/sparkle.json"
          tone="band"
        >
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
        </RevealSection>
      )}

      {posts.length > 0 && (
        <RevealSection title="From the journal" description="Guides on training, recovery and shopping well." href="/blog" linkLabel="All posts" lottie="/lottie/yoga.json">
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
        </RevealSection>
      )}

      <RevealSection title="Need a product recommendation?" description="Chat with the shopping assistant — it only suggests live listings from this marketplace." lottie="/lottie/chat.json">
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-sand/50 px-6 py-8 sm:flex-row sm:items-center sm:px-8">
          <p className="max-w-xl text-sm text-muted">Ask about yoga mats, protein, recovery tools, or your order — answers use this marketplace&apos;s catalog.</p>
          <ButtonLink href="/chat" size="lg">
            Open shopping chat
          </ButtonLink>
        </div>
      </RevealSection>

      <RevealSection title="Sell on Abundance Exchange" description="Reach buyers looking for fitness and wellness products." lottie="/lottie/fitness.json">
        <div className="relative overflow-hidden rounded-[1.75rem]">
          <img src={photoFor("fitness equipment")} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-slate-950/75" />
          <div className="relative flex flex-col items-start gap-4 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <p className="max-w-xl text-white/75">
              Review{" "}
              <Link href="/policies/vendor-terms" className="underline underline-offset-2">
                vendor terms
              </Link>{" "}
              before you apply.
            </p>
            <ButtonLink href="/sell" size="lg" className="!bg-white !text-slate-900 hover:!bg-amber-50">
              Apply to sell
            </ButtonLink>
          </div>
        </div>
      </RevealSection>
    </>
  );
}
