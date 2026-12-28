import type { Metadata } from "next";
import Link from "next/link";
import { publishedContent } from "@/features/site-content/service";
import { APPEARANCE } from "@/features/site-content/schemas";
import { HomeHero } from "@/components/client/home-hero";
import { VendorSpotlight } from "@/components/client/vendor-spotlight";
import { getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { formatMoney } from "@/lib/money";
import { ProductGrid } from "@/components/product-card";
import { ButtonLink, EmptyState } from "@/components/ui";
import {
  MarketSection,
  MarketTrustBar,
  ShelfFrame,
} from "@/components/market-section";
import type { ProductCard as CatalogCard } from "@/features/catalog/service";
import {
  loadStorefrontHomepage,
  sectionCopy,
} from "@/features/homepage-builder/storefront";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  const requested = (await searchParams).preview === "1";
  const preview =
    requested &&
    (await (await import("@/lib/auth/server")).getActor())?.role === "ADMIN";
  const [settings, appearance, data] = await Promise.all([
    getPageSettings(),
    publishedContent("appearance", APPEARANCE),
    loadStorefrontHomepage(preview),
  ]);

  const hasCatalog = [
    data.newest,
    data.bestsellers,
    data.fitness,
    data.wellness,
    data.nutrition,
    data.recovery,
    ...Object.values(data.customProducts),
  ].some((result) => result.total > 0);
  const used = new Set<string>();
  const reserve = (items: CatalogCard[], limit?: number) => {
    const fresh: CatalogCard[] = [];
    for (const p of items) {
      const imageUrl = p.imageUrl || photoFor(p.title);
      if (used.has(p.id) || used.has(imageUrl)) continue;
      if (limit != null && fresh.length >= limit) break;
      used.add(p.id);
      used.add(imageUrl);
      fresh.push({ ...p, imageUrl });
    }
    return fresh;
  };
  const splitShelf = (items: CatalogCard[]) => {
    const fresh = reserve(items);
    return { ads: [] as CatalogCard[], grid: fresh };
  };
  const heroPicks = reserve(
    [
      ...data.bestsellers.items,
      ...data.newest.items,
      ...data.fitness.items,
      ...data.recovery.items,
    ],
    2,
  );
  const heroProducts = heroPicks.map((p) => ({
    slug: p.slug,
    title: p.title,
    imageUrl: p.imageUrl || photoFor(p.title),
    vendorName: p.vendorName,
    priceLabel: formatMoney(p.minPriceCents, settings.currency),
  }));
  const bestShelf = {
    ads: [] as CatalogCard[],
    grid: reserve(data.bestsellers.items),
  };
  const newestShelf = splitShelf(data.newest.items);
  const fitnessShelf = splitShelf(data.fitness.items);
  const wellnessShelf = splitShelf(data.wellness.items);
  const nutritionShelf = splitShelf(data.nutrition.items);
  const recoveryShelf = splitShelf(data.recovery.items);
  const ad = (p: CatalogCard | undefined, kicker: string) =>
    p?.imageUrl
      ? {
          href: `/products/${p.slug}`,
          image: p.imageUrl,
          kicker,
          title: p.title,
        }
      : undefined;
  const heroSlide = data.slides[0];
  const heroHeadline = heroSlide?.headline || settings.heroHeadline;
  const heroSubheadline = heroSlide?.subheadline || settings.heroSubheadline;
  const heroPrimaryHref = heroSlide?.ctaUrl || "/products";
  const heroPrimaryLabel = heroSlide?.ctaLabel || "Shop all products";
  const spotlight = data.vendors.map((v) => ({
    id: v.id,
    slug: v.slug,
    name: v.name,
    tagline: v.tagline,
    logoUrl: v.logoUrl,
    bannerUrl: v.bannerUrl || photoFor(v.name),
    productCount: v._count.products,
    products: v.products.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      imageUrl: p.images[0]?.url ?? null,
    })),
  }));

  const shipLabel =
    settings.freeShippingThresholdCents != null &&
    settings.freeShippingThresholdCents > 0
      ? `Free shipping from ${formatMoney(settings.freeShippingThresholdCents, settings.currency)} per shop`
      : "Shipping calculated at checkout";

  const blocks: Record<string, React.ReactNode> = {
    hero: data.showHero ? (
      <>
        <HomeHero
          headline={heroHeadline}
          subheadline={heroSubheadline}
          sceneImage="/brand/hero-host.jpg"
          slides={data.slides.map((s) => ({
            headline: s.headline,
            subheadline: s.subheadline,
            ctaLabel: s.ctaLabel,
            ctaUrl: s.ctaUrl,
            desktopImageUrl: s.desktopImageUrl,
            mobileImageUrl: s.mobileImageUrl,
            overlayIntensity: s.overlayIntensity,
          }))}
          products={heroProducts}
          primaryHref={heroPrimaryHref}
          primaryLabel={heroPrimaryLabel}
        />
        <MarketTrustBar freeShippingLabel={shipLabel} />
      </>
    ) : null,

    categories:
      data.categories.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("categories"),
            "Shop by category",
            "Find gear by how you move, recover and fuel.",
          )}
          href={
            sectionCopy(data.byKey.get("categories"), "").href || "/products"
          }
          linkLabel={
            sectionCopy(data.byKey.get("categories"), "", "").linkLabel ||
            "All products"
          }
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
            {data.categories.map((c) => {
              const image = c.imageUrl || photoFor(c.name);
              return (
                <Link
                  key={c.id}
                  href={`/products?category=${c.slug}`}
                  className="group relative block overflow-hidden rounded-2xl"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-brand-100 lg:aspect-[3/4]">
                    <img
                      src={image}
                      alt=""
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.06]"
                    />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-brand-950/85 via-brand-950/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                    <div className="text-sm font-bold tracking-tight text-white sm:text-base">
                      {c.name}
                    </div>
                    <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200/90 opacity-0 transition group-hover:opacity-100">
                      Shop now
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </MarketSection>
      ) : null,

    bestsellers:
      bestShelf.grid.length > 0 ? (
        <>
          <MarketSection
            {...sectionCopy(
              data.byKey.get("bestsellers"),
              "Featured picks",
              "Fitness and wellness products from independent shops.",
            )}
            href={
              sectionCopy(data.byKey.get("bestsellers"), "").href || "/products"
            }
            linkLabel={
              sectionCopy(data.byKey.get("bestsellers"), "").linkLabel ||
              "Browse all"
            }
            tone="band"
          >
            <ShelfFrame>
              <ProductGrid items={bestShelf.grid} layout="shelf" />
            </ShelfFrame>
          </MarketSection>
        </>
      ) : null,

    newest:
      newestShelf.grid.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("newest"),
            "New arrivals",
            "Just listed by independent shops.",
          )}
          href={
            sectionCopy(data.byKey.get("newest"), "").href ||
            "/products?sort=newest"
          }
          linkLabel={
            sectionCopy(data.byKey.get("newest"), "").linkLabel || "See newest"
          }
        >
          <ShelfFrame
            left={ad(newestShelf.ads[0], "Ad")}
            right={ad(newestShelf.ads[1], "Ad")}
          >
            <ProductGrid items={newestShelf.grid} layout="shelf" />
          </ShelfFrame>
        </MarketSection>
      ) : null,

    fitness:
      fitnessShelf.grid.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("fitness"),
            "Home fitness",
            "Bands, ropes and compact trainers.",
          )}
          href={
            sectionCopy(data.byKey.get("fitness"), "").href ||
            "/products?category=fitness-equipment"
          }
          linkLabel={
            sectionCopy(data.byKey.get("fitness"), "").linkLabel ||
            "Shop fitness"
          }
        >
          <ShelfFrame
            left={ad(fitnessShelf.ads[0], "Ad")}
            right={ad(fitnessShelf.ads[1], "Ad")}
          >
            <ProductGrid items={fitnessShelf.grid} layout="shelf" />
          </ShelfFrame>
        </MarketSection>
      ) : null,

    wellness:
      wellnessShelf.grid.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("wellness"),
            "Daily wellness",
            "Sleep, posture and yoga essentials.",
          )}
          href={
            sectionCopy(data.byKey.get("wellness"), "").href ||
            "/products?q=wellness"
          }
          linkLabel={
            sectionCopy(data.byKey.get("wellness"), "").linkLabel ||
            "Shop wellness"
          }
          tone="band"
        >
          <ShelfFrame
            left={ad(wellnessShelf.ads[0], "Ad")}
            right={ad(wellnessShelf.ads[1], "Ad")}
          >
            <ProductGrid items={wellnessShelf.grid} layout="shelf" />
          </ShelfFrame>
        </MarketSection>
      ) : null,

    nutrition:
      nutritionShelf.grid.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("nutrition"),
            "Fuel & hydration",
            "Protein and electrolytes for training days.",
          )}
          href={
            sectionCopy(data.byKey.get("nutrition"), "").href ||
            "/products?category=supplements-nutrition"
          }
          linkLabel={
            sectionCopy(data.byKey.get("nutrition"), "").linkLabel ||
            "Shop nutrition"
          }
        >
          <ShelfFrame
            left={ad(nutritionShelf.ads[0], "Ad")}
            right={ad(nutritionShelf.ads[1], "Ad")}
          >
            <ProductGrid items={nutritionShelf.grid} layout="shelf" />
          </ShelfFrame>
        </MarketSection>
      ) : null,

    recovery:
      recoveryShelf.grid.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("recovery"),
            "Recover better",
            "Foam rollers, massage guns and more.",
          )}
          href={
            sectionCopy(data.byKey.get("recovery"), "").href ||
            "/products?category=recovery-self-care"
          }
          linkLabel={
            sectionCopy(data.byKey.get("recovery"), "").linkLabel ||
            "Shop recovery"
          }
          tone="band"
        >
          <ShelfFrame
            left={ad(recoveryShelf.ads[0], "Ad")}
            right={ad(recoveryShelf.ads[1], "Ad")}
          >
            <ProductGrid items={recoveryShelf.grid} layout="shelf" />
          </ShelfFrame>
        </MarketSection>
      ) : null,

    promos:
      data.promos.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("promos"),
            "Featured collections",
            "Campaigns worth a look.",
          )}
        >
          <div
            className={`grid gap-4 ${data.promos.length === 1 ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}
          >
            {data.promos.map((p) => (
              <Link
                key={p.id}
                href={p.ctaUrl || "/products"}
                className="group relative block min-h-[14rem] overflow-hidden rounded-2xl bg-brand-900"
              >
                {p.imageUrl && (
                  <img
                    src={p.imageUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover opacity-45 transition duration-500 group-hover:scale-105 group-hover:opacity-55"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-brand-950 via-brand-950/40 to-transparent" />
                <div className="relative flex h-full flex-col justify-end p-6 sm:p-7">
                  <h3 className="text-xl font-bold tracking-tight text-white">
                    {p.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-sm text-white/75">
                    {p.body}
                  </p>
                  {p.ctaLabel && (
                    <span className="mt-4 text-sm font-bold text-sky-300">
                      {p.ctaLabel} →
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </MarketSection>
      ) : null,

    vendors:
      spotlight.length > 0 ? (
        <VendorSpotlight
          vendors={spotlight}
          {...sectionCopy(
            data.byKey.get("vendors"),
            "Featured shops",
            "Independent shops with live listings.",
          )}
        />
      ) : null,

    testimonials:
      appearance.showTestimonials && data.testimonials.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("testimonials"),
            "From real shoppers",
            "Feedback from buyers on this marketplace.",
          )}
          tone="band"
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.testimonials.map((t) => (
              <blockquote
                key={t.id}
                className="flex flex-col rounded-2xl border border-line bg-white p-5"
              >
                <div
                  className="text-amber-500"
                  aria-label={`${t.rating} out of 5 stars`}
                >
                  {"★".repeat(t.rating)}
                  <span className="text-line">{"★".repeat(5 - t.rating)}</span>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-soft">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <footer className="mt-4 flex items-center gap-3">
                  {t.avatarUrl ? (
                    <img
                      src={t.avatarUrl}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
                      {t.authorName.slice(0, 1)}
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-semibold">{t.authorName}</div>
                    {t.authorRole && (
                      <div className="text-xs text-muted">{t.authorRole}</div>
                    )}
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>
        </MarketSection>
      ) : null,

    blog:
      data.posts.length > 0 ? (
        <MarketSection
          {...sectionCopy(
            data.byKey.get("blog"),
            "From the journal",
            "Guides on training, recovery and shopping well.",
          )}
          href={sectionCopy(data.byKey.get("blog"), "").href || "/blog"}
          linkLabel={
            sectionCopy(data.byKey.get("blog"), "").linkLabel || "All posts"
          }
        >
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.posts.map((post) => {
              const cover = post.coverUrl || photoFor(post.title);
              return (
                <Link
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  className="group block"
                >
                  <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-brand-100">
                    <img
                      src={cover}
                      alt=""
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="mt-3 text-xs font-medium uppercase tracking-wider text-muted">
                    {post.authorName}
                    {post.publishedAt
                      ? ` · ${post.publishedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                      : ""}
                  </div>
                  <h3 className="mt-1 text-lg font-bold tracking-tight group-hover:text-brand-700">
                    {post.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-soft">
                    {post.excerpt}
                  </p>
                </Link>
              );
            })}
          </div>
        </MarketSection>
      ) : null,

    chat_cta: data.showChatCta ? (
      <section className="container-page py-10">
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-brand-900 px-6 py-8 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              {
                sectionCopy(
                  data.byKey.get("chat_cta"),
                  "Need a product recommendation?",
                ).title
              }
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-white/70">
              {
                sectionCopy(
                  data.byKey.get("chat_cta"),
                  "",
                  "Ask the shopping assistant — it only suggests live listings from this marketplace.",
                ).description
              }
            </p>
          </div>
          <ButtonLink
            href={sectionCopy(data.byKey.get("chat_cta"), "").href || "/chat"}
            size="lg"
            className="!bg-sky-400 !text-brand-900 hover:!bg-sky-300"
          >
            {sectionCopy(data.byKey.get("chat_cta"), "").linkLabel !== "See all"
              ? sectionCopy(data.byKey.get("chat_cta"), "").linkLabel
              : "Open shopping chat"}
          </ButtonLink>
        </div>
      </section>
    ) : null,

    sell_cta: data.showSellCta ? (
      <section className="container-page pb-16">
        <div className="relative overflow-hidden rounded-[1.5rem]">
          <img
            src={
              data.byKey.get("sell_cta")?.imageUrl ||
              photoFor("fitness equipment")
            }
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-brand-950/80" />
          <div className="relative flex flex-col items-start gap-4 p-8 text-white sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <div>
              <h2 className="font-display text-2xl font-semibold sm:text-3xl">
                {
                  sectionCopy(
                    data.byKey.get("sell_cta"),
                    "Sell on Abundance Exchange",
                  ).title
                }
              </h2>
              <p className="mt-2 max-w-xl text-white/75">
                {
                  sectionCopy(
                    data.byKey.get("sell_cta"),
                    "",
                    "Reach buyers looking for fitness and wellness products. Review vendor terms before you apply.",
                  ).description
                }{" "}
                <Link
                  href="/policies/vendor-terms"
                  className="underline underline-offset-2"
                >
                  vendor terms
                </Link>
                .
              </p>
            </div>
            <ButtonLink
              href={sectionCopy(data.byKey.get("sell_cta"), "").href || "/sell"}
              size="lg"
              className="!bg-white !text-brand-900 hover:!bg-sky-100"
            >
              {sectionCopy(data.byKey.get("sell_cta"), "").linkLabel !==
              "See all"
                ? sectionCopy(data.byKey.get("sell_cta"), "").linkLabel
                : "Apply to sell"}
            </ButtonLink>
          </div>
        </div>
      </section>
    ) : null,
  };

  for (const section of data.byKey.values()) {
    if (!section.key.startsWith("custom_")) continue;
    const copy = sectionCopy(section, section.title);
    blocks[section.key] = (
      <MarketSection key={section.key} {...copy}>
        {section.imageUrl && (
          <img
            src={section.imageUrl}
            alt=""
            className="mb-4 max-h-96 w-full rounded-2xl object-cover"
          />
        )}
        {section.description && (
          <p className="mb-4 whitespace-pre-line text-ink-soft">
            {section.description}
          </p>
        )}
        {data.customProducts[section.key] && (
          <ProductGrid items={data.customProducts[section.key].items} />
        )}
        {section.ctaUrl && (
          <ButtonLink href={section.ctaUrl}>
            {section.ctaLabel || "Browse products"}
          </ButtonLink>
        )}
      </MarketSection>
    );
  }
  return (
    <>
      {preview && (
        <div className="container-page rounded-xl bg-warn-50 p-4 text-warn-700">
          Admin preview · these layout and hero drafts are not published.
        </div>
      )}
      {data.order.map((key) => (
        <div key={key}>
          {data.byKey.get(key)?.imageUrl &&
            key !== "sell_cta" &&
            key !== "hero" &&
            !key.startsWith("custom_") && (
              <div className="container-page pt-6">
                <img
                  src={data.byKey.get(key)!.imageUrl!}
                  alt=""
                  className="max-h-96 w-full rounded-2xl object-cover"
                />
              </div>
            )}
          {blocks[key] ?? null}
        </div>
      ))}

      {!hasCatalog &&
        data.order.some(
          (key) =>
            [
              "bestsellers",
              "newest",
              "fitness",
              "wellness",
              "nutrition",
              "recovery",
            ].includes(key) || !!data.customProducts[key],
        ) && (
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
