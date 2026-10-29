import Link from "next/link";
import { Star } from "lucide-react";
import type { ProductCard as Card } from "@/features/catalog/service";

export function ProductCard({ p, fmt }: { p: Card; fmt: (c: number) => string }) {
  return (
    <article className="group relative flex flex-col" data-testid="product-card">
      <div className="aspect-square overflow-hidden rounded-2xl border border-line bg-sand">
        {p.imageUrl ? (
          <img src={p.imageUrl} alt={p.imageAlt} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">No image</div>
        )}
      </div>
      <div className="mt-3 flex flex-1 flex-col">
        <div className="text-xs text-muted">{p.vendorName}</div>
        <h3 className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug" style={{ fontFamily: "var(--font-sans)" }}>
          <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0">
            {p.title}
          </Link>
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold tabular-nums">{fmt(p.minPriceCents)}</span>
          {p.onSale && p.maxRegularCents > p.minPriceCents && <span className="text-xs text-muted line-through">{fmt(p.maxRegularCents)}</span>}
          {p.onSale && <span className="text-xs font-medium text-accent-600">Sale</span>}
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
    </article>
  );
}

export function ProductGrid({ items, fmt }: { items: Card[]; fmt: (c: number) => string }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.id} p={p} fmt={fmt} />
      ))}
    </div>
  );
}
