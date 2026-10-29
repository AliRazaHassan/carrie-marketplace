"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";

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
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Full-bleed hero with live product tiles ? Abundance Exchange. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  products = [],
  primaryHref = "/products",
  primaryLabel = "Shop products",
  secondaryHref = "/vendors",
  secondaryLabel = "Browse shops",
}: Props) {
  const reduce = useReducedMotion();
  const tiles = products.slice(0, 4);

  return (
    <section className="relative isolate flex min-h-[88vh] w-full flex-col justify-end overflow-hidden">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        initial={reduce ? false : { scale: 1.08, opacity: 0.75 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/30" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(255,255,255,0.12),transparent_42%)]" />

      <div className="relative z-10 w-full px-4 pb-10 pt-28 sm:px-6 sm:pb-14 lg:px-8">
        <motion.div
          className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="min-w-0 max-w-xl">
            <p className="text-[clamp(2.4rem,6.5vw,4.5rem)] font-semibold leading-[0.95] tracking-tight text-white" style={{ fontFamily: "var(--font-display)" }}>
              {brand}
            </p>
            <p className="mt-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-white/65 sm:text-xs">{tagline}</p>
            <h1 className="mt-4 text-xl font-medium leading-snug text-white/95 sm:text-2xl md:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
              {headline}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/75 sm:text-base">{subheadline}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={primaryHref}
                className={clsx(
                  "inline-flex h-12 items-center justify-center rounded-full bg-white px-7 text-sm font-semibold text-slate-900",
                  "shadow-lg shadow-black/20 transition hover:bg-amber-50",
                )}
              >
                {primaryLabel}
              </Link>
              <Link
                href={secondaryHref}
                className="inline-flex h-12 items-center justify-center rounded-full border border-white/40 px-6 text-sm font-medium text-white backdrop-blur hover:bg-white/10"
              >
                {secondaryLabel}
              </Link>
            </div>
          </div>

          {tiles.length > 0 && (
            <motion.div
              className="grid w-full max-w-xl grid-cols-2 gap-3 sm:gap-4"
              initial={reduce ? false : { opacity: 0, y: 24 }}
              animate={reduce ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {tiles.map((p, i) => (
                <Link
                  key={p.slug}
                  href={`/products/${p.slug}`}
                  className={clsx(
                    "group overflow-hidden rounded-2xl border border-white/20 bg-white/10 shadow-lg shadow-black/25 backdrop-blur-md transition hover:bg-white/15",
                    i === 0 && "sm:translate-y-2",
                    i === 1 && "sm:-translate-y-1",
                    i === 2 && "sm:-translate-y-2",
                    i === 3 && "sm:translate-y-1",
                  )}
                >
                  <div className="aspect-[4/3] overflow-hidden bg-slate-800/40">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
                    ) : null}
                  </div>
                  <div className="p-3 text-white">
                    <div className="truncate text-sm font-semibold">{p.title}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-white/70">
                      <span className="truncate">{p.vendorName}</span>
                      <span className="shrink-0 font-medium text-white">{p.priceLabel}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
