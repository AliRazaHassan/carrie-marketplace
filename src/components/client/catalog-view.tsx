"use client";

import { useState } from "react";
import { LayoutGrid, Rows3, Square } from "lucide-react";
import type { ProductCard } from "@/features/catalog/service";
import { ProductGrid } from "@/components/product-card";
import { useStorefront } from "./storefront-provider";

const MODES = [
  { id: "grid", label: "3 columns", icon: Square },
  { id: "compact", label: "4 columns", icon: LayoutGrid },
  { id: "list", label: "List", icon: Rows3 },
] as const;

export function CatalogView({ items }: { items: ProductCard[] }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("compact");
  const { approximate, currency } = useStorefront();
  return (
    <div>
      <div className="mb-4 flex items-center justify-end gap-1">
        <span className="sr-only">Product layout</span>
        {MODES.map((m) => (
          <button key={m.id} type="button" aria-pressed={mode === m.id} aria-label={m.label} onClick={() => setMode(m.id)} className={`inline-flex h-9 w-9 items-center justify-center rounded-full border ${mode === m.id ? "border-slate-900 bg-slate-900 text-white" : "border-line bg-white text-ink"}`}>
            <m.icon className="h-4 w-4" aria-hidden />
          </button>
        ))}
      </div>
      <ProductGrid items={items} layout={mode} />
      {approximate && <p className="mt-4 text-xs text-muted">* Prices marked with an asterisk are approximate {currency}. Checkout charges US dollars.</p>}
    </div>
  );
}
