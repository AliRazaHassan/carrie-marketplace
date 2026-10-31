"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/ui";

type Opt = { value: string; label: string };
type Initial = { q: string; category: string; vendor: string; min: string; max: string; inStock: boolean; sort: string };

const EMPTY: Initial = { q: "", category: "", vendor: "", min: "", max: "", inStock: false, sort: "relevance" };

export function FilterForm({ categories, vendors, initial }: { categories: Opt[]; vendors: Opt[]; initial: Initial }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep controls in sync with URL (back/forward and Reset navigation).
  useEffect(() => {
    setF(initial);
  }, [initial.q, initial.category, initial.vendor, initial.min, initial.max, initial.inStock, initial.sort]);

  function apply(next = f) {
    const min = next.min.trim();
    const max = next.max.trim();
    if ((min && !/^\d+(\.\d{1,2})?$/.test(min)) || (max && !/^\d+(\.\d{1,2})?$/.test(max))) return setError("Prices must be numbers, e.g. 25 or 19.99");
    if (min && max && Number(min) > Number(max)) return setError("Minimum price is higher than maximum");
    setError(null);
    const u = new URLSearchParams();
    if (next.q.trim()) u.set("q", next.q.trim());
    if (next.category) u.set("category", next.category);
    if (next.vendor) u.set("vendor", next.vendor);
    if (min) u.set("min", min);
    if (max) u.set("max", max);
    if (next.inStock) u.set("inStock", "1");
    if (next.sort && next.sort !== "relevance") u.set("sort", next.sort);
    router.push(`/products${u.size ? `?${u}` : ""}`);
    setOpen(false);
  }

  const set = <K extends keyof Initial>(k: K, v: Initial[K], immediate = false) => {
    const next = { ...f, [k]: v };
    setF(next);
    if (immediate) apply(next);
  };

  return (
    <div>
      <div className="flex gap-2 lg:hidden">
        <button type="button" className={buttonClass("secondary", "md", "flex-1")} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="filters">
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filters
        </button>
        <SortSelect value={f.sort} onChange={(v) => set("sort", v, true)} id="sort-mobile" />
      </div>
      <form
        id="filters"
        className={`${open ? "mt-4 block" : "hidden"} space-y-5 lg:block`}
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="hidden lg:block">
          <SortSelect value={f.sort} onChange={(v) => set("sort", v, true)} id="sort" />
        </div>
        <div>
          <label htmlFor="f-q" className="label">Keyword</label>
          <input id="f-q" className="input" value={f.q} onChange={(e) => set("q", e.target.value)} />
        </div>
        <div>
          <label htmlFor="f-cat" className="label">Category</label>
          <select id="f-cat" className="input" value={f.category} onChange={(e) => set("category", e.target.value, true)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-vendor" className="label">Shop</label>
          <select id="f-vendor" className="input" value={f.vendor} onChange={(e) => set("vendor", e.target.value, true)}>
            <option value="">All shops</option>
            {vendors.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <fieldset>
          <legend className="label">Price</legend>
          <div className="flex items-center gap-2">
            <input aria-label="Minimum price" inputMode="decimal" className="input" placeholder="Min" value={f.min} onChange={(e) => set("min", e.target.value)} />
            <span className="text-muted">–</span>
            <input aria-label="Maximum price" inputMode="decimal" className="input" placeholder="Max" value={f.max} onChange={(e) => set("max", e.target.value)} />
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={f.inStock} onChange={(e) => set("inStock", e.target.checked, true)} />
          In stock only
        </label>
        {error && <p className="text-sm text-danger-600" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" className={buttonClass("primary", "md", "flex-1")}>Apply</button>
          <button
            type="button"
            className={buttonClass("ghost", "md")}
            onClick={() => {
              setF(EMPTY);
              setError(null);
              router.push("/products");
            }}
          >
            Reset
          </button>
        </div>
      </form>
    </div>
  );
}

function SortSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div className="flex-1">
      <label htmlFor={id} className="label sr-only lg:not-sr-only">Sort by</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="relevance">Best match</option>
        <option value="newest">Newest</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
        <option value="rating">Top rated</option>
      </select>
    </div>
  );
}
