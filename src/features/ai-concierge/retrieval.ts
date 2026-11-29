import { searchProducts } from "@/features/catalog/service";

/** Request-time retrieval: factual inventory always comes from the live public catalog. */
export async function retrieveCatalog(a: { query?: string; category?: string; min_price_cents?: number; max_price_cents?: number; in_stock_only?: boolean; sort?: "relevance" | "price_asc" | "price_desc" | "newest" | "rating" }) {
  a = { ...a, query: a.query?.replace(/\bmats\b/gi, "mat").replace(/\brollers\b/gi, "roller") };
  const filters = { category: a.category, minPrice: a.min_price_cents, maxPrice: a.max_price_cents, inStock: a.in_stock_only ?? true, sort: a.sort, pageSize: 8 };
  const exact = await searchProducts({ ...filters, q: a.query || undefined });
  if (exact.items.length || !a.query) return exact;
  const aliases: Record<string, string[]> = {
    sleep: ["sleep", "mask"], recovery: ["recovery", "massage", "roller"], workout: ["training", "resistance", "fitness"],
    hydration: ["electrolyte", "bottle"], stretching: ["yoga", "resistance"], relaxation: ["massage", "heating"],
  };
  const words = a.query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const ignored = new Set(["sell", "sells", "selling", "available", "currently", "stock", "please", "recommend", "something", "looking", "would", "want", "need", "with", "under", "budget", "best", "help", "some", "for", "the", "and"]);
  const terms = [...new Set(words.flatMap(w => aliases[w] ?? (w.length > 2 && !ignored.has(w) ? [w] : [])))].slice(0, 6);
  const candidates = await Promise.all(terms.map(q => searchProducts({ ...filters, q })));
  const ranked = new Map<string, { item: (typeof exact.items)[number]; score: number }>();
  for (const result of candidates) for (const item of result.items) {
    const prior = ranked.get(item.id);
    ranked.set(item.id, { item, score: (prior?.score ?? 0) + 1 });
  }
  const items = [...ranked.values()].sort((x, y) => y.score - x.score || x.item.id.localeCompare(y.item.id)).map(x => x.item);
  if (a.sort === "price_asc") items.sort((x, y) => x.minPriceCents - y.minPriceCents);
  if (a.sort === "price_desc") items.sort((x, y) => y.minPriceCents - x.minPriceCents);
  return { ...exact, items: items.slice(0, 8), total: items.length };
}
