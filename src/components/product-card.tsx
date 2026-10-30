"use client";

import Link from "next/link";
import { Heart, ShieldCheck, Star } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { ProductCard as Card } from "@/features/catalog/service";
import { useStorefront } from "./client/storefront-provider";

export function ProductCard({ p }: { p: Card }) {
  const { format, approximate, wished, toggleWish, openQuickView } = useStorefront();
  const reduce = useReducedMotion();
  const saved = wished(p.slug);
  return (
    <motion.article
      className="group relative flex flex-col"
      data-testid="product-card"
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ type: "spring", stiffness: 320, damping: 24 }}
    >
      <div className="relative aspect-square overflow-hidden rounded-3xl border border-white/80 bg-white/60 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
        {p.imageUrl ? (
          <img
            src={p.imageUrl}
            alt={p.imageAlt}
            loading="lazy"
            decoding="async"
            width={600}
            height={600}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            onError={(e) => {
              const el = e.currentTarget;
              el.onerror = null;
              el.src = `/product-image-unavailable.svg`;
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-sand to-brand-100 text-sm text-muted">No image</div>
        )}
        {p.onSale && <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent-600">Sale</span>}
        <button
          type="button"
          aria-pressed={saved}
          aria-label={saved ? `Remove ${p.title} from wishlist` : `Save ${p.title}`}
          onClick={() => toggleWish(p.slug, p.title)}
          className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-sm"
        >
          <Heart className={`h-4 w-4 ${saved ? "fill-slate-900" : ""}`} aria-hidden />
        </button>
        <button type="button" onClick={() => openQuickView(p.slug)} className="absolute inset-x-3 bottom-3 z-10 rounded-full bg-slate-950/90 py-2 text-sm font-medium text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
          Quick view
        </button>
      </div>
      <div className="mt-3 flex flex-1 flex-col">
        <div className="inline-flex items-center gap-1 text-xs text-muted">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          {p.vendorName}
        </div>
        <h3 className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug">
          <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0">
            {p.title}
          </Link>
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold tabular-nums">{format(p.minPriceCents)}{approximate ? "*" : ""}</span>
          {p.onSale && p.maxRegularCents > p.minPriceCents && <span className="text-xs text-muted line-through">{format(p.maxRegularCents)}</span>}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          {p.rating !== null && (
            <span className="inline-flex items-center gap-0.5">
              <Star className="h-3 w-3 fill-accent-500 text-accent-500" aria-hidden />
              {p.rating.toFixed(1)} ({p.reviewCount})
            </span>
          )}
          {p.totalStock <= 0 && <span className="text-danger-600">Out of stock</span>}
        </div>
      </div>
    </motion.article>
  );
}

export function ProductGrid({ items, layout = "grid" }: { items: Card[]; layout?: "grid" | "compact" | "list" }) {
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
    <div className={layout === "compact" ? "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 xl:grid-cols-4" : "grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-3"}>
      {items.map((p) => (
        <ProductCard key={p.id} p={p} />
      ))}
    </div>
  );
}

