"use client";

import Link from "next/link";
import { Heart, Star } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { ProductCard as Card } from "@/features/catalog/service";
import { useStorefront } from "./client/storefront-provider";

export function ProductCard({ p }: { p: Card }) {
  const {
    format,
    approximate,
    wished,
    toggleWish,
    openQuickView,
    prefetchQuickView,
  } = useStorefront();
  const reduce = useReducedMotion();
  const saved = wished(p.slug);
  return (
    <motion.article
      className="group relative flex flex-col"
      data-testid="product-card"
      onMouseEnter={() => prefetchQuickView(p.slug)}
      onFocus={() => prefetchQuickView(p.slug)}
      whileHover={reduce ? undefined : { y: -3 }}
      transition={{ type: "spring", stiffness: 340, damping: 26 }}
    >
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06]">
        {p.imageUrl ? (
          <img
            src={p.imageUrl}
            alt={p.imageAlt}
            loading="lazy"
            className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">
            No image
          </div>
        )}
        {p.onSale && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-brand-800 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
            Sale
          </span>
        )}
        <button
          type="button"
          aria-pressed={saved}
          aria-label={
            saved ? `Remove ${p.title} from wishlist` : `Save ${p.title}`
          }
          onClick={() => toggleWish(p.slug, p.title)}
          className="absolute right-2.5 top-2.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-brand-900 shadow-md ring-1 ring-black/5"
        >
          <Heart
            className={`h-4 w-4 ${saved ? "fill-brand-800 text-brand-800" : ""}`}
            aria-hidden
          />
        </button>
        <button
          type="button"
          onClick={() => openQuickView(p.slug)}
          className="absolute inset-x-2.5 bottom-2.5 z-10 rounded-full bg-brand-900 py-2.5 text-xs font-bold uppercase tracking-wide text-white opacity-100 shadow-lg transition sm:translate-y-1 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
        >
          Quick view
        </button>
      </div>
      <div className="mt-3 flex flex-1 flex-col px-0.5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-500">
          {p.vendorName}
        </div>
        <h3 className="mt-1 line-clamp-2 text-[0.95rem] font-semibold leading-snug text-ink">
          <Link
            href={`/products/${p.slug}`}
            className="after:absolute after:inset-0"
          >
            {p.title}
          </Link>
        </h3>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-bold tabular-nums text-brand-900">
            {format(p.minPriceCents)}
            {approximate ? "*" : ""}
          </span>
          {p.onSale && p.regularPriceCents > p.minPriceCents && (
            <span className="text-sm text-muted line-through">
              {format(p.regularPriceCents)}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          {p.rating !== null && (
            <span className="inline-flex items-center gap-0.5 font-medium text-ink-soft">
              <Star
                className="h-3 w-3 fill-amber-400 text-amber-400"
                aria-hidden
              />
              {p.rating.toFixed(1)}
              <span className="font-normal text-muted">({p.reviewCount})</span>
            </span>
          )}
          {p.totalStock <= 0 && (
            <span className="font-semibold text-danger-600">Out of stock</span>
          )}
          {p.totalStock > 0 && p.totalStock <= 5 && (
            <span className="text-amber-700">Only {p.totalStock} left</span>
          )}
        </div>
      </div>
    </motion.article>
  );
}

export function ProductGrid({
  items,
  layout = "grid",
}: {
  items: Card[];
  layout?: "grid" | "compact" | "list" | "shelf";
}) {
  if (layout === "list") {
    return (
      <div className="flex flex-col gap-4">
        {items.map((p) => (
          <div key={p.id} className="max-w-xl">
            <ProductCard p={p} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div
      className={
        layout === "compact"
          ? "grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-4 xl:grid-cols-4"
          : layout === "shelf"
            ? "grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3"
            : "grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4"
      }
    >
      {items.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}
