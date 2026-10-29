"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";

type Props = {
  brand: string;
  tagline: string;
  headline: string;
  subheadline: string;
  backgroundImage: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Full-bleed photo hero ? brand-first, soft motion, pill CTAs. */
export function HomeHero({
  brand,
  tagline,
  headline,
  subheadline,
  backgroundImage,
  primaryHref = "/products",
  primaryLabel = "Start shopping",
  secondaryHref = "/sell",
  secondaryLabel = "Sell with us",
}: Props) {
  const reduce = useReducedMotion();

  return (
    <section className="relative isolate flex min-h-[82vh] w-full flex-col justify-end overflow-hidden">
      <motion.img
        src={backgroundImage}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        initial={reduce ? false : { scale: 1.08, opacity: 0.7 }}
        animate={reduce ? undefined : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/40 to-slate-950/20" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(255,255,255,0.16),transparent_45%)]" />

      <motion.div
        className="relative z-10 flex w-full flex-col gap-8 px-4 pb-12 pt-28 sm:px-6 sm:pb-16 lg:flex-row lg:items-end lg:justify-between lg:px-8"
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={reduce ? undefined : { opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="min-w-0 max-w-2xl">
          <p className="text-[clamp(2.5rem,7vw,4.75rem)] font-semibold leading-[0.95] tracking-tight text-white" style={{ fontFamily: "var(--font-display)" }}>
            {brand}
          </p>
          <p className="mt-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-white/65 sm:text-xs">{tagline}</p>
          <h1 className="mt-4 text-xl font-medium leading-snug text-white/95 sm:text-2xl md:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
            {headline}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/75 sm:text-base">{subheadline}</p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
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
      </motion.div>
    </section>
  );
}
