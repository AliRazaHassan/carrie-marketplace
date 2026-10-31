"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";

export type StorefrontHeroSlide = {
  id: string;
  headline: string;
  subheadline: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
  overlayIntensity: number;
};

type Props = {
  brand: string;
  tagline: string;
  slides: StorefrontHeroSlide[];
  fallbackImage: string;
  intervalMs?: number;
};

/** Admin-managed hero slides — brand first, one active slide at a time. */
export function HeroSlides({ brand, tagline, slides, fallbackImage, intervalMs = 6500 }: Props) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const safe = slides.length ? slides : [];

  useEffect(() => {
    if (safe.length < 2 || reduce) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % safe.length), Math.max(4000, intervalMs));
    return () => window.clearInterval(t);
  }, [safe.length, intervalMs, reduce]);

  if (!safe.length) return null;
  const slide = safe[Math.min(index, safe.length - 1)]!;
  const overlay = Math.min(100, Math.max(0, slide.overlayIntensity ?? 50)) / 100;
  const image = slide.desktopImageUrl || slide.mobileImageUrl || fallbackImage;

  return (
    <section className="relative isolate min-h-[min(92vh,52rem)] w-full overflow-hidden bg-slate-950">
      <motion.img
        key={slide.id}
        src={image}
        alt=""
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
        initial={reduce ? false : { opacity: 0.55, scale: 1.04 }}
        animate={reduce ? undefined : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="absolute inset-0 bg-slate-950" style={{ opacity: 0.35 + overlay * 0.45 }} />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/65 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/40" />

      <div className="relative z-10 mx-auto flex min-h-[min(92vh,52rem)] w-full max-w-[1440px] flex-col justify-end px-4 pb-10 pt-28 sm:px-6 sm:pb-14 lg:px-10">
        <motion.div
          key={`${slide.id}-copy`}
          className="max-w-2xl"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={reduce ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <p
            className="text-[clamp(2.75rem,7vw,5rem)] font-semibold leading-[0.92] tracking-tight text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {brand}
          </p>
          <p className="mt-3 text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300/90 sm:text-xs">{tagline}</p>
          <h1 className="mt-5 max-w-xl text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl md:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
            {slide.headline}
          </h1>
          {slide.subheadline && <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70 sm:text-base">{slide.subheadline}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={slide.ctaUrl || "/products"}
              className={clsx(
                "inline-flex h-12 items-center justify-center rounded-full bg-emerald-400 px-7 text-sm font-semibold text-slate-950",
                "transition hover:bg-emerald-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200",
              )}
            >
              {slide.ctaLabel || "Shop bestsellers"}
            </Link>
            <Link
              href="/vendors"
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/30 bg-white/5 px-7 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/10"
            >
              Browse makers
            </Link>
          </div>
        </motion.div>

        {safe.length > 1 && (
          <div className="mt-8 flex gap-2" role="tablist" aria-label="Hero slides">
            {safe.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Slide ${i + 1}`}
                className={clsx("h-1.5 w-8 rounded-full transition", i === index ? "bg-emerald-400" : "bg-white/35 hover:bg-white/55")}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
