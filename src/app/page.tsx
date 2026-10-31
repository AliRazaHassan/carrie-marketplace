import Link from "next/link";
import { HomeHero } from "@/components/client/home-hero";
import { HeroSlides } from "@/components/client/hero-slides";
import { VendorSpotlight } from "@/components/client/vendor-spotlight";
import { getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { formatMoney } from "@/lib/money";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";
import { loadStorefrontHomepage, sectionCopy } from "@/features/homepage-builder/storefront";

function Section({
  title,
  description,
  href,
  linkLabel = "See all",
  tone,
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  tone?: "band" | "sand";
  children: React.ReactNode;
}) {
  return (
    <section className={tone === "band" ? "border-y border-line bg-white/60" : tone === "sand" ? "bg-sand/40" : undefined}>
      <div className="container-page py-12 sm:py-14">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          {href && (
            <Link href={href} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
              {linkLabel}
            </Link>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const settings = await getPageSettings();
  const data = await loadStorefrontHomepage();

  const hasCatalog = data.newest.total > 0 || data.bestsellers.total > 0;
  const heroImage = photoFor("wellness marketplace hero");
  const shelf = [...data.bestsellers.items, ...data.recovery.items, ...data.fitness.items, ...data.wellness.items, ...data.newest.items];
  const heroPool: typeof data.bestsellers.items = [];
  for (const p of shelf) {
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
  const spotlight = data.vendors.map((v) => ({
    id: v.id,
    slug: v.slug,
    name: v.name,
    tagline: v.tagline,
    logoUrl: v.logoUrl,
    bannerUrl: v.bannerUrl || photoFor(v.name),
    productCount: v._count.products,
    products: v.products.map((p) => ({ id: p.id, slug: p.slug, title: p.title, imageUrl: p.images[0]?.url ?? null })),
  }));

  const blocks: Record<string, React.ReactNode> = {
    hero: data.showHero ? (
      data.slides.length > 0 ? (
        <HeroSlides
          brand={settings.marketplaceName}
          tagline={settings.tagline}
          slides={data.slides.map((s) => ({
            id: s.id,
            headline: s.headline,
            subheadline: s.subheadline,
            ctaLabel: s.ctaLabel,
            ctaUrl: s.ctaUrl,
            desktopImageUrl: s.desktopImageUrl,
            mobileImageUrl: s.mobileImageUrl,
            overlayIntensity: s.overlayIntensity,
          }))}
          fallbackImage={heroImage}
        />
      ) : (
        <HomeHero
          brand={settings.marketplaceName}
          tagline={settings.tagline}
          headline={settings.heroHeadline}
          subheadline={settings.heroSubheadline}
          backgroundImage={heroImage}
          products={heroProducts}
        />
      )
    ) : null,

    categories:
      data.categories.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("categories"), "Shop by focus", "Fitness, yoga, nutrition, recovery and daily wellness.")}
          href={sectionCopy(data.byKey.get("categories"), "").href || "/products"}
          linkLabel={sectionCopy(data.byKey.get("categories"), "", "").linkLabel || "All products"}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {data.categories.map((c) => {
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
        </Section>
      ) : null,

    bestsellers:
      data.bestsellers.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("bestsellers"), "Best sellers", "US shoppers reorder these — recovery tools, home fitness and wellness essentials.")}
          href={sectionCopy(data.byKey.get("bestsellers"), "").href || "/products"}
          linkLabel={sectionCopy(data.byKey.get("bestsellers"), "").linkLabel || "Browse all"}
          tone="band"
        >
          <ProductGrid items={data.bestsellers.items} />
        </Section>
      ) : null,

    newest:
      data.newest.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("newest"), "New arrivals", "Fresh listings just published by our shops.")}
          href={sectionCopy(data.byKey.get("newest"), "").href || "/products?sort=newest"}
          linkLabel={sectionCopy(data.byKey.get("newest"), "").linkLabel || "See newest"}
        >
          <ProductGrid items={data.newest.items} />
        </Section>
      ) : null,

    fitness:
      data.fitness.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("fitness"), "Home fitness", "Bands, ropes and compact trainers for everyday movement.")}
          href={sectionCopy(data.byKey.get("fitness"), "").href || "/products?category=fitness-equipment"}
          linkLabel={sectionCopy(data.byKey.get("fitness"), "").linkLabel || "Shop fitness"}
          tone="sand"
        >
          <ProductGrid items={data.fitness.items} />
        </Section>
      ) : null,

    wellness:
      data.wellness.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("wellness"), "Daily wellness", "Sleep masks, posture support and yoga essentials.")}
          href={sectionCopy(data.byKey.get("wellness"), "").href || "/products?q=wellness"}
          linkLabel={sectionCopy(data.byKey.get("wellness"), "").linkLabel || "Shop wellness"}
        >
          <ProductGrid items={data.wellness.items} />
        </Section>
      ) : null,

    nutrition:
      data.nutrition.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("nutrition"), "Fuel & hydration", "Plant protein and electrolytes for training days.")}
          href={sectionCopy(data.byKey.get("nutrition"), "").href || "/products?category=supplements-nutrition"}
          linkLabel={sectionCopy(data.byKey.get("nutrition"), "").linkLabel || "Shop nutrition"}
          tone="band"
        >
          <ProductGrid items={data.nutrition.items} />
        </Section>
      ) : null,

    recovery:
      data.recovery.items.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("recovery"), "Recover better", "Foam rollers, massage guns, heating pads and more.")}
          href={sectionCopy(data.byKey.get("recovery"), "").href || "/products?category=recovery-self-care"}
          linkLabel={sectionCopy(data.byKey.get("recovery"), "").linkLabel || "Shop recovery"}
        >
          <ProductGrid items={data.recovery.items} />
        </Section>
      ) : null,

    promos:
      data.promos.length > 0 ? (
        <Section {...sectionCopy(data.byKey.get("promos"), "This season", "Campaigns and collections worth a look.")}>
          <div className={`grid gap-4 ${data.promos.length === 1 ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {data.promos.map((p) => (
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
        </Section>
      ) : null,

    vendors: spotlight.length > 0 ? <VendorSpotlight vendors={spotlight} /> : null,

    testimonials:
      data.testimonials.length > 0 ? (
        <Section {...sectionCopy(data.byKey.get("testimonials"), "What shoppers say", "Feedback from buyers who train and recover with gear from our makers.")} tone="band">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.testimonials.map((t) => (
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
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{t.authorName.slice(0, 1)}</div>
                  )}
                  <div>
                    <div className="text-sm font-semibold">{t.authorName}</div>
                    {t.authorRole && <div className="text-xs text-muted">{t.authorRole}</div>}
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>
        </Section>
      ) : null,

    blog:
      data.posts.length > 0 ? (
        <Section
          {...sectionCopy(data.byKey.get("blog"), "From the journal", "Guides on training, recovery and shopping well.")}
          href={sectionCopy(data.byKey.get("blog"), "").href || "/blog"}
          linkLabel={sectionCopy(data.byKey.get("blog"), "").linkLabel || "All posts"}
        >
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.posts.map((post) => {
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
        </Section>
      ) : null,

    chat_cta: data.showChatCta ? (
      <section className="container-page py-10">
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-line bg-sand/50 px-6 py-8 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              {sectionCopy(data.byKey.get("chat_cta"), "Need a product recommendation?").title}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {sectionCopy(data.byKey.get("chat_cta"), "", "Ask the shopping assistant — it only suggests live listings from this marketplace.").description}
            </p>
          </div>
          <ButtonLink href={sectionCopy(data.byKey.get("chat_cta"), "").href || "/chat"} size="lg">
            {sectionCopy(data.byKey.get("chat_cta"), "").linkLabel !== "See all"
              ? sectionCopy(data.byKey.get("chat_cta"), "").linkLabel
              : "Open shopping chat"}
          </ButtonLink>
        </div>
      </section>
    ) : null,

    sell_cta: data.showSellCta ? (
      <section className="container-page pb-16">
        <div className="relative overflow-hidden rounded-[1.75rem]">
          <img src={data.byKey.get("sell_cta")?.imageUrl || photoFor("fitness equipment")} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-slate-950/75" />
          <div className="relative flex flex-col items-start gap-4 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <div>
              <h2 className="text-2xl font-semibold sm:text-3xl">
                {sectionCopy(data.byKey.get("sell_cta"), "Sell on Abundance Exchange").title}
              </h2>
              <p className="mt-2 max-w-xl text-white/75">
                {sectionCopy(
                  data.byKey.get("sell_cta"),
                  "",
                  "Reach buyers looking for fitness and wellness products. Review vendor terms before you apply.",
                ).description}{" "}
                <Link href="/policies/vendor-terms" className="underline underline-offset-2">
                  vendor terms
                </Link>
                .
              </p>
            </div>
            <ButtonLink href={sectionCopy(data.byKey.get("sell_cta"), "").href || "/sell"} size="lg" className="!bg-white !text-slate-900 hover:!bg-amber-50">
              {sectionCopy(data.byKey.get("sell_cta"), "").linkLabel !== "See all"
                ? sectionCopy(data.byKey.get("sell_cta"), "").linkLabel
                : "Apply to sell"}
            </ButtonLink>
          </div>
        </div>
      </section>
    ) : null,
  };

  return (
    <>
      {data.order.map((key) => (
        <div key={key}>{blocks[key] ?? null}</div>
      ))}

      {!hasCatalog && (
        <section className="container-page py-12">
          <EmptyState
            title="Catalog coming soon"
            description="Approved shops are stocking products. Apply to sell if you make fitness or wellness goods."
            action={<ButtonLink href="/sell">Apply to sell</ButtonLink>}
          />
        </section>
      )}
    </>
  );
}
