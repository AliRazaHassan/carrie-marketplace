"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Eye, Heart, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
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
}: {
  headline: string;
  subheadline: string;
  sceneImage: string;
  products: HeroProduct[];
  primaryHref: string;
  primaryLabel: string;
}) {
  const reduce = useReducedMotion();
  const { wished, toggleWish, openQuickView } = useStorefront();
  const picks = products.slice(0, 2);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const featured = picks[active] ?? picks[0];

  useEffect(() => {
    if (reduce || paused || picks.length < 2) return;
    const id = window.setInterval(() => setActive((i) => (i + 1) % picks.length), 4200);
    return () => window.clearInterval(id);
  }, [reduce, paused, picks.length]);

  return (
    <section className="bg-white" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="mx-auto grid max-w-7xl items-stretch gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] lg:gap-5 lg:py-7">
        <div className="relative min-h-[22rem] overflow-hidden rounded-[1.6rem] bg-brand-950 sm:min-h-[28rem]">
          <img src={sceneImage} alt="Trainer in the gym holding a product toward the camera" className="absolute inset-0 h-full w-full object-cover object-[center_20%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-950/80 via-brand-950/10 to-transparent" />
          <div className="relative flex h-full flex-col justify-end p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-200">In the gym</p>
            <h1 className="mt-2 max-w-lg text-3xl font-semibold tracking-tight text-white sm:text-5xl">{headline}</h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">{subheadline}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href={primaryHref}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-brand-950 transition hover:bg-sky-100"
              >
                {primaryLabel}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              {featured && (
                <button
                  type="button"
                  onClick={() => openQuickView(featured.slug)}
                  className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-white/25"
                >
                  <Eye className="h-4 w-4" aria-hidden />
                  Quick look
                </button>
              )}
            </div>
          </div>
          {featured && (
            <AnimatePresence mode="wait">
              <motion.button
                key={featured.slug}
                type="button"
                onClick={() => openQuickView(featured.slug)}
                initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, y: 8 }}
                className="absolute right-4 top-4 hidden w-40 overflow-hidden rounded-2xl bg-white text-left shadow-xl ring-1 ring-black/10 sm:block"
              >
                <div className="aspect-square bg-white p-3">
                  <img src={featured.imageUrl} alt="" className="h-full w-full object-contain" />
                </div>
                <div className="border-t border-line px-3 py-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-brand-500">Showing you</div>
                  <div className="line-clamp-2 text-xs font-semibold text-ink">{featured.title}</div>
                </div>
              </motion.button>
            </AnimatePresence>
          )}
        </div>

        <div className="grid content-stretch gap-4 sm:grid-cols-2 lg:grid-cols-1" role="tablist" aria-label="Featured products">
          {picks.map((p, i) => {
            const on = i === active;
            const saved = wished(p.slug);
            return (
              <article
                key={p.slug}
                role="tab"
                aria-selected={on}
                tabIndex={0}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActive(i);
                  }
                }}
                className={`group flex cursor-pointer items-center gap-4 rounded-[1.4rem] bg-white p-3 ring-1 transition ${
                  on ? "ring-brand-800 shadow-[0_16px_40px_-24px_rgba(10,35,68,0.45)]" : "ring-line hover:ring-brand-300"
                }`}
              >
                <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-white ring-1 ring-line sm:h-32 sm:w-32">
                  <img src={p.imageUrl} alt="" className="h-full w-full object-contain p-2 transition duration-500 group-hover:scale-105" />
                </div>
                <div className="min-w-0 flex-1 py-1 pr-1">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-500">{p.vendorName}</div>
                  <Link href={`/products/${p.slug}`} className="mt-1 line-clamp-2 block text-base font-semibold leading-snug text-ink hover:text-brand-800">
                    {p.title}
                  </Link>
                  <div className="mt-2 text-lg font-bold tabular-nums text-brand-900">{p.priceLabel}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openQuickView(p.slug);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-brand-900 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
                      Quick view
                    </button>
                    <button
                      type="button"
                      aria-pressed={saved}
                      aria-label={saved ? `Remove ${p.title} from wishlist` : `Save ${p.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWish(p.slug, p.title);
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white ring-1 ring-line"
                    >
                      <Heart className={`h-3.5 w-3.5 ${saved ? "fill-brand-800 text-brand-800" : "text-brand-800"}`} aria-hidden />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
