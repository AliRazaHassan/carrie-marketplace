import { formatMoney } from "@/lib/money";
import type { ProductRef } from "./tools";

/** Generation selects records; catalog facts and navigation are rendered from live retrieval only. */
export function renderRetrievedRecommendations(items: (ProductRef & { description?: string })[], currency: string) {
  const available = items.filter(p => p.inStock).slice(0, 3);
  if (!available.length) return "I couldn’t find an in-stock match for that request in our current catalog. Browse our available products below, or tell me a different item and budget.";
  const lines = available.map(p => `${p.title} — from ${formatMoney(p.priceCents, currency)} · In stock\nSold by ${p.vendorName}${p.description ? "\n" + p.description.replace(/\s+/g, " ").slice(0, 260) : ""}`);
  return `Here are options from our current inventory:\n\n${lines.join("\n\n")}\n\nChoose options on a product card to see variants and add an item to your bag.`;
}
