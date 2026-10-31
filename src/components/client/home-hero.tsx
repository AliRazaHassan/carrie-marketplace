"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";
import { ArrowRight, ChevronLeft, ChevronRight, ShoppingBag } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

export type HeroProduct = {
  slug: string;
  title: string;
  imageUrl: string | null;
  vendorName: string;
  priceLabel: string;
};

type Props = {
  brand: string;
  tagline: string;
  headline: string;
  subheadline: string;
  backgroundImage: string;
  products?: HeroProduct[];
  categories?: { name: string; slug: string }[];
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Interactive marketplace hero — logo + shoppable product stage. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  products = [],
  categories = [],
  primaryHref = "/products",
  primaryLabel = "Shop bestsellers",
  secondaryHref = "/vendors",
  secondaryLabel = "Browse shops",
}: Props) {
  const reduce = useReducedMotion();
  const tiles = products.slice(0, 6);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = tiles[active] ?? null;

  useEffect(() => {
    if (tiles.length < 2 || reduce || paused) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % tiles.length), 3800);
    return () => window.clearInterval(t);
  }, [tiles.length, reduce, paused]);

  function prev() {
    setActive((i) => (i - 1 + tiles.length) % tiles.length);
  }
  function next() {
    setActive((i) => (i + 1) % tiles.length);
  }

  return (
    <section className="relative isolate min-h-[min(90vh,54rem)] w-full overflow-hidden bg-[#061428]">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        initial={reduce ? false : { scale: 1.08, opacity: 0.65 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#04101f]/95 via-[#0a2344]/75 to-[#0a2344]/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#04101f] via-[#04101f]/40 to-[#04101f]/20" />
      <div
        className="pointer-events-none absolute right-[-10%] top-[15%] h-[28rem] w-[28rem] rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(79,168,216,0.28), transparent 70%)" }}
        aria-hidden
      />

      <div className="relative z-10 mx-auto grid min-h-[min(90vh,54rem)] w-full max-w-[1440px] grid-cols-1 items-end gap-8 px-4 pb-8 pt-24 sm:px-6 sm:pb-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:px-10 lg:pb-14 lg:pt-28">
        {/* Copy column */}
        <motion.div
          className="max-w-xl"
          initial={reduce ? false : { opacity: 0, y: 20 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="inline-flex max-w-full rounded-xl bg-white p-2.5 shadow-2xl shadow-black/40 ring-1 ring-black/5 sm:p-3">
            <BrandLogo size="hero" href={null} priority className="!h-12 !max-w-[min(100%,16rem)] sm:!h-14 sm:!max-w-[20rem] md:!h-16 md:!max-w-[24rem]" />
            <span className="sr-only">{brand}</span>
          </div>

          <p className="mt-5 text-[0.65rem] font-bold uppercase tracking-[0.32em] text-sky-200 sm:text-[0.7rem]">{tagline}</p>
          <h1 className="mt-3 font-display text-[1.9rem] font-semibold leading-[1.1] tracking-tight text-white sm:text-4xl md:text-[2.75rem]">
            {headline}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/75 sm:text-base">{subheadline}</p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className={clsx(
                "inline-flex h-12 min-w-[10.5rem] items-center justify-center gap-2 rounded-full bg-sky-400 px-7 text-sm font-bold text-[#04101f]",
                "shadow-lg shadow-sky-950/40 transition hover:bg-sky-300",
              )}
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/40 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/18"
            >
              {secondaryLabel}
            </Link>
          </div>

          {categories.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2" aria-label="Quick shop categories">
              {categories.slice(0, 5).map((c) => (
                <Link
                  key={c.slug}
                  href={`/products?category=${c.slug}`}
                  className="rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:border-sky-300/60 hover:bg-sky-400/20"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </motion.div>

        {/* Interactive product stage */}
        {tiles.length > 0 && (
          <motion.div
            className="w-full"
            initial={reduce ? false : { opacity: 0, y: 28 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="text-[0.65rem] font-bold uppercase tracking-[0.28em] text-sky-200/90">Shop live picks</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous product"
                  onClick={prev}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next product"
                  onClick={next}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[1.35rem] bg-white shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-white/40">
              <AnimatePresence mode="wait">
                {current && (
                  <motion.div
                    key={current.slug}
                    initial={reduce ? false : { opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduce ? undefined : { opacity: 0, x: -18 }}
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="grid sm:grid-cols-[1.15fr_0.85fr]"
                  >
                    <Link href={`/products/${current.slug}`} className="relative block aspect-[5/4] overflow-hidden bg-sand sm:aspect-auto sm:min-h-[18rem]">
                      {current.imageUrl ? (
                        <img src={current.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full min-h-[14rem] items-center justify-center text-sm text-muted">No image</div>
                      )}
                      <div className="absolute left-3 top-3 rounded-full bg-brand-900/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                        Featured
                      </div>
                    </Link>
                    <div className="flex flex-col justify-between p-5 sm:p-6">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-500">{current.vendorName}</p>
                        <h2 className="mt-2 font-display text-xl font-semibold leading-snug tracking-tight text-brand-900 sm:text-2xl">
                          <Link href={`/products/${current.slug}`} className="hover:text-brand-700">
                            {current.title}
                          </Link>
                        </h2>
                        <p className="mt-3 text-2xl font-bold tabular-nums text-brand-900">{current.priceLabel}</p>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          href={`/products/${current.slug}`}
                          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-brand-900 px-5 text-sm font-bold text-white transition hover:bg-brand-700 sm:flex-none"
                        >
                          <ShoppingBag className="h-4 w-4" aria-hidden />
                          View product
                        </Link>
                        <Link
                          href={primaryHref}
                          className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-brand-800 hover:bg-sand"
                        >
                          All bestsellers
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6" role="tablist" aria-label="Featured products">
              {tiles.map((p, i) => (
                <button
                  key={p.slug}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-label={p.title}
                  onClick={() => setActive(i)}
                  className={clsx(
                    "group relative overflow-hidden rounded-xl ring-2 transition",
                    i === active ? "ring-sky-400" : "ring-transparent hover:ring-white/40",
                  )}
                >
                  <div className="aspect-square bg-white/10">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : (
                      <div className="h-full bg-white/20" />
                    )}
                  </div>
                  {i === active && <span className="absolute inset-x-0 bottom-0 h-1 bg-sky-400" />}
                </button>
              ))}
            </div>

            {!reduce && !paused && (
              <div className="mt-3 h-0.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
                <motion.div
                  key={active}
                  className="h-full origin-left bg-sky-400"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 3.8, ease: "linear" }}
                />
              </div>
            )}
          </motion.div>
        )}
      </div>
    </section>
  );
}
