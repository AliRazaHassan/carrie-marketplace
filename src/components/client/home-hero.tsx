"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";

type Props = {
  brand: string;
  headline: string;
  subheadline: string;
  backgroundImage: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Full-bleed wellness hero — brand first, one line, one CTA group. */
export function HomeHero({
  brand,
  headline,
  subheadline,
  backgroundImage,
  primaryHref = "/products",
  primaryLabel = "Shop the market",
  secondaryHref = "/vendors",
  secondaryLabel = "Meet the shops",
}: Props) {
  const reduce = useReducedMotion();

  return (
    <section className="relative isolate min-h-[min(92svh,920px)] w-full overflow-hidden bg-[#163028]">
      <motion.div
        className="absolute inset-0"
        initial={reduce ? false : { scale: 1.06 }}
        animate={reduce ? undefined : { scale: 1 }}
        transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <img src={backgroundImage} alt="" decoding="async" className="h-full w-full object-cover object-[center_30%]" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0c1c17]/88 via-[#0c1c17]/45 to-[#0c1c17]/20" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0c1c17]/70 via-transparent to-[#0c1c17]/25" />

      <div className="relative z-10 flex min-h-[min(92svh,920px)] flex-col justify-end px-4 pb-14 pt-28 sm:px-8 sm:pb-20 lg:px-12">
        <motion.div
          className="max-w-3xl"
          initial={reduce ? false : { opacity: 0, y: 28 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          <p
            className="text-[clamp(2.75rem,9vw,6.5rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {brand}
          </p>
          <h1
            className="mt-5 max-w-xl text-[clamp(1.35rem,3.2vw,2.15rem)] font-medium leading-snug tracking-tight text-[#d7ebe1]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {headline}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/70 sm:text-lg">{subheadline}</p>
          <motion.div
            className="mt-8 flex flex-wrap gap-3"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Link
              href={primaryHref}
              className="inline-flex h-12 items-center justify-center bg-[#b8e0cb] px-7 text-sm font-semibold tracking-wide text-[#0c1c17] transition hover:bg-white"
            >
              {primaryLabel}
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex h-12 items-center justify-center border border-white/35 bg-white/5 px-6 text-sm font-medium text-white backdrop-blur-sm transition hover:border-white/60 hover:bg-white/10"
            >
              {secondaryLabel}
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
