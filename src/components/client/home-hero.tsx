"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Heart, ShoppingBag } from "lucide-react";
import { useStorefront } from "./storefront-provider";

export type HeroProduct = {
  slug: string;
  title: string;
  imageUrl: string;
  vendorName: string;
  priceLabel: string;
};

export function HomeHero({
  headline,
  subheadline,
  sceneImage,
  products,
  primaryHref,
  primaryLabel,
  slides = [],
}: {
  headline: string;
  subheadline: string;
  sceneImage: string;
  products: HeroProduct[];
  primaryHref: string;
  primaryLabel: string;
  slides?: {
    headline: string;
    subheadline: string | null;
    ctaLabel: string | null;
    ctaUrl: string | null;
    desktopImageUrl: string | null;
    mobileImageUrl: string | null;
    overlayIntensity: number;
  }[];
}) {
  const { wished, toggleWish, openQuickView } = useStorefront();
  const picks = products.slice(0, 2);
  const [index, setIndex] = useState(0);
  const slide = slides[Math.min(index, slides.length - 1)];
  headline = slide?.headline || headline;
  subheadline = slide ? slide.subheadline || "" : subheadline;
  primaryHref = slide ? slide.ctaUrl || "/products" : primaryHref;
  primaryLabel = slide ? slide.ctaLabel || "Shop all products" : primaryLabel;
  sceneImage = slide?.desktopImageUrl || sceneImage;

  return (
    <section className="bg-paper">
      <div
        className={`mx-auto grid max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:py-7 ${picks.length ? "lg:grid-cols-[minmax(0,2.4fr)_minmax(16rem,1fr)]" : ""}`}
      >
        <div className="relative isolate flex min-h-64 items-center overflow-hidden rounded-3xl bg-brand-900 text-white sm:min-h-80 lg:min-h-100">
          <picture>
            {slide?.mobileImageUrl && (
              <source
                media="(max-width: 639px)"
                srcSet={slide.mobileImageUrl}
              />
            )}
            <img
              src={sceneImage}
              alt=""
              fetchPriority="high"
              className="absolute inset-y-0 right-0 -z-20 h-full w-[42%] object-cover object-[58%_24%] sm:w-[58%] lg:w-[66%]"
            />
          </picture>
          <div
            style={{ opacity: slide ? slide.overlayIntensity / 100 : 1 }}
            className="absolute inset-y-0 right-0 -z-10 w-[43%] bg-gradient-to-r from-brand-900 via-brand-900/30 to-transparent sm:w-[59%] lg:w-[67%]"
          />
          <div className="w-[72%] px-5 py-6 sm:w-[62%] sm:p-8 lg:p-10">
            <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-semibold leading-tight tracking-tight lg:text-5xl">
              {headline}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/85 sm:text-base">
              {subheadline}
            </p>
            <Link
              href={primaryHref}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-900 hover:bg-sky-100 sm:mt-6"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
            {slides.length > 1 && (
              <div className="mt-4 flex gap-2" aria-label="Hero slides">
                {slides.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Show slide ${i + 1}`}
                    aria-pressed={index === i}
                    onClick={() => setIndex(i)}
                    className="min-h-10 min-w-10 rounded-full border border-white/60 px-3"
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {picks.length > 0 && (
          <div
            className="hidden content-center gap-3 lg:grid"
            aria-label="Featured products"
          >
            {picks.map((product) => {
              const saved = wished(product.slug);
              return (
                <article
                  key={product.slug}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-white xl:h-24 xl:w-24">
                    <img
                      src={product.imageUrl}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted">
                      {product.vendorName}
                    </div>
                    <Link
                      href={`/products/${product.slug}`}
                      className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-ink hover:underline"
                    >
                      {product.title}
                    </Link>
                    <div className="mt-1 text-sm font-bold tabular-nums text-brand-900">
                      {product.priceLabel}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openQuickView(product.slug)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-semibold text-brand-800 hover:bg-sand"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
                        Quick view
                      </button>
                      <button
                        type="button"
                        aria-pressed={saved}
                        aria-label={
                          saved
                            ? `Remove ${product.title} from wishlist`
                            : `Save ${product.title}`
                        }
                        onClick={() => toggleWish(product.slug, product.title)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white hover:bg-sand"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 text-brand-800 ${saved ? "fill-brand-800" : ""}`}
                          aria-hidden
                        />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
