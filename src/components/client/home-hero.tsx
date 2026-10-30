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

/** Full-bleed gym hero — brand first, one headline, accessory tiles. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  products = [],
  primaryHref = "/products?category=fitness-equipment",
  primaryLabel = "Shop gym gear",
  secondaryHref = "/vendors",
  secondaryLabel = "Browse makers",
}: Props) {
  const reduce = useReducedMotion();
  const tiles = products.slice(0, 4);

  return (
    <section className="relative isolate min-h-[min(92vh,52rem)] w-full overflow-hidden bg-slate-950">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        initial={reduce ? false : { scale: 1.06, opacity: 0.7 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/70 to-slate-950/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/40" />

      <div className="relative z-10 mx-auto flex min-h-[min(92vh,52rem)] w-full max-w-[1440px] flex-col justify-end px-4 pb-10 pt-28 sm:px-6 sm:pb-14 lg:px-10">
        <motion.div
          className="max-w-2xl"
          initial={reduce ? false : { opacity: 0, y: 20 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <p
            className="text-[clamp(2.75rem,7vw,5rem)] font-semibold leading-[0.92] tracking-tight text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {brand}
          </p>
          <p className="mt-3 text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300/90 sm:text-xs">{tagline}</p>
          <h1 className="mt-5 max-w-xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl md:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
            {headline}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70 sm:text-base">{subheadline}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className={clsx(
                "inline-flex h-12 items-center justify-center rounded-full bg-emerald-400 px-7 text-sm font-semibold text-slate-950",
                "shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-300",
              )}
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/35 px-6 text-sm font-medium text-white backdrop-blur-sm hover:bg-white/10"
            >
              {secondaryLabel}
            </Link>
          </div>
        </motion.div>

        {tiles.length > 0 && (
          <motion.div
            className="mt-10 grid grid-cols-2 gap-3 sm:mt-12 sm:grid-cols-4 sm:gap-4"
            initial={reduce ? false : { opacity: 0, y: 28 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          >
            {tiles.map((p) => (
              <Link
                key={p.slug}
                href={`/products/${p.slug}`}
                className="group overflow-hidden rounded-2xl border border-white/15 bg-white/8 shadow-xl shadow-black/30 backdrop-blur-md transition hover:border-emerald-400/40 hover:bg-white/12"
              >
                <div className="aspect-[5/4] overflow-hidden bg-slate-800">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
                  ) : null}
                </div>
                <div className="space-y-0.5 p-3 text-white">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">{p.vendorName}</p>
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{p.title}</p>
                  <p className="text-xs font-medium text-white/75">{p.priceLabel}</p>
                </div>
              </Link>
            ))}
          </motion.div>
        )}
      </div>
    </section>
  );
}
