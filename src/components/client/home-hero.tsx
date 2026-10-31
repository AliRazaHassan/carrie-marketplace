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

/** Full-bleed hero — logo as brand signal, one headline, one CTA group. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  primaryHref = "/products",
  primaryLabel = "Shop bestsellers",
  secondaryHref = "/vendors",
  secondaryLabel = "Browse makers",
}: Props) {
  const reduce = useReducedMotion();

  return (
    <section className="relative isolate min-h-[min(88vh,48rem)] w-full overflow-hidden bg-[#061428]">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[center_28%]"
        initial={reduce ? false : { scale: 1.08, opacity: 0.65 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      />
      {/* Soft brand wash — navy + sky, keeps logo readable without a boxed card */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#04101f]/96 via-[#0a2344]/78 to-[#0b3a66]/28" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#04101f] via-transparent to-[#04101f]/45" />
      <div
        className="pointer-events-none absolute -left-24 top-1/4 h-[28rem] w-[28rem] rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(79,168,216,0.35), transparent 68%)" }}
        aria-hidden
      />

      <div className="relative z-10 mx-auto flex min-h-[min(88vh,48rem)] w-full max-w-[1440px] flex-col justify-end px-4 pb-12 pt-28 sm:px-6 sm:pb-16 lg:px-10">
        <motion.div
          className="max-w-2xl"
          initial={reduce ? false : { opacity: 0, y: 22 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="inline-flex rounded-2xl bg-white px-3 py-2 shadow-[0_18px_50px_-20px_rgba(4,16,31,0.65)] sm:px-4 sm:py-2.5">
            <BrandLogo size="hero" href={null} priority className="!max-w-[min(100%,20rem)] sm:!max-w-[24rem] md:!max-w-[28rem]" />
            <span className="sr-only">{brand}</span>
          </div>

          <p className="mt-5 text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-sky-200/90 sm:text-xs">{tagline}</p>

          <h1
            className="mt-4 max-w-xl text-[1.65rem] font-semibold leading-[1.15] tracking-tight text-white sm:text-3xl md:text-[2.35rem]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {headline}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/72 sm:text-base">{subheadline}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={primaryHref}
              className={clsx(
                "inline-flex h-12 items-center justify-center rounded-full bg-sky-400 px-7 text-sm font-semibold text-[#04101f]",
                "shadow-lg shadow-sky-950/35 transition hover:bg-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200",
              )}
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/35 bg-white/5 px-6 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/12"
            >
              {secondaryLabel}
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
