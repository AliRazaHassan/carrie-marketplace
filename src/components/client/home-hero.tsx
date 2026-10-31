"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";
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
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Full-bleed marketplace hero — brand logo first, then shop CTAs. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  primaryHref = "/products",
  primaryLabel = "Shop bestsellers",
  secondaryHref = "/vendors",
  secondaryLabel = "Browse shops",
}: Props) {
  const reduce = useReducedMotion();

  return (
    <section className="relative isolate min-h-[min(78vh,42rem)] w-full overflow-hidden bg-[#061428] sm:min-h-[min(82vh,46rem)]">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[center_35%]"
        initial={reduce ? false : { scale: 1.06, opacity: 0.7 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#04101f]/92 via-[#0a2344]/55 to-[#0a2344]/15" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#04101f] via-[#04101f]/25 to-transparent" />

      <div className="relative z-10 mx-auto flex min-h-[min(78vh,42rem)] w-full max-w-[1440px] flex-col justify-end px-4 pb-10 pt-24 sm:min-h-[min(82vh,46rem)] sm:px-6 sm:pb-14 lg:px-10">
        <motion.div
          className="max-w-2xl"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="inline-flex max-w-full rounded-xl bg-white/95 p-2.5 shadow-2xl shadow-black/30 ring-1 ring-white/80 backdrop-blur-sm sm:p-3">
            <BrandLogo size="hero" href={null} priority className="!h-14 !max-w-[min(100%,18rem)] sm:!h-16 sm:!max-w-[22rem] md:!h-[4.5rem] md:!max-w-[26rem]" />
            <span className="sr-only">{brand}</span>
          </div>

          <p className="mt-5 text-[0.65rem] font-bold uppercase tracking-[0.32em] text-sky-200 sm:text-[0.7rem]">{tagline}</p>
          <h1 className="mt-3 max-w-xl font-display text-[1.85rem] font-semibold leading-[1.12] tracking-tight text-white sm:text-4xl md:text-[2.65rem]">
            {headline}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/75 sm:text-base">{subheadline}</p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className={clsx(
                "inline-flex h-12 min-w-[10.5rem] items-center justify-center rounded-full bg-sky-400 px-8 text-sm font-bold text-[#04101f]",
                "shadow-lg shadow-sky-950/40 transition hover:bg-sky-300",
              )}
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/40 bg-white/10 px-7 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/18"
            >
              {secondaryLabel}
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
