import { formatMoney } from "@/lib/money";
import type { ProductRef } from "./tools";

export type PitchProduct = ProductRef & {
  rating?: number | null;
  onSale?: boolean;
  fromPrice?: string;
};

export type SalesPitch = {
  reply: string;
  winner: PitchProduct | null;
  alternatives: PitchProduct[];
};

function scoreProduct(p: PitchProduct): number {
  let s = 0;
  if (p.rating != null) s += p.rating * 20;
  if (p.onSale) s += 8;
  if (p.inStock) s += 15;
  // Prefer mid-pack value slightly over extremes when ratings are equal.
  s += Math.max(0, 12 - Math.log10(Math.max(p.priceCents, 100)));
  return s;
}

/** Pick a conversion-friendly winner from grounded catalog hits. */
export function pickWinner(products: PitchProduct[]): PitchProduct | null {
  if (!products.length) return null;
  return [...products].sort((a, b) => scoreProduct(b) - scoreProduct(a))[0] ?? null;
}

function prosFor(p: PitchProduct, currency: string): string[] {
  const pros: string[] = [];
  if (p.rating != null && p.rating >= 4.2) pros.push(`shoppers rate it ${p.rating.toFixed(1)}/5`);
  if (p.onSale) pros.push("currently on sale");
  if (p.inStock) pros.push("in stock now");
  pros.push(`from ${p.fromPrice ?? formatMoney(p.priceCents, currency)} at ${p.vendorName}`);
  return pros.slice(0, 3);
}

function consFor(p: PitchProduct, all: PitchProduct[], currency: string): string[] {
  const cons: string[] = [];
  const prices = all.map((x) => x.priceCents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (p.priceCents === max && max > min) cons.push(`pricier than other matches (${formatMoney(p.priceCents, currency)})`);
  if (p.rating == null) cons.push("fewer published reviews so far");
  else if (p.rating < 4) cons.push("solid but not the top-rated option");
  if (!p.inStock) cons.push("out of stock right now");
  if (cons.length === 0) cons.push("check size/variant fit on the listing before you buy");
  return cons.slice(0, 2);
}

/**
 * Salesman-style catalog reply: name a winner, give pros/cons, nudge toward purchase.
 * Pure — unit tested.
 */
export function formatSalesPitch(opts: {
  products: PitchProduct[];
  currency: string;
  queryLabel: string;
  priceNote?: string;
  total?: number;
}): SalesPitch {
  const { products, currency, queryLabel, priceNote = "", total } = opts;
  if (!products.length) {
    return {
      reply: `I couldn't find in-stock products matching “${queryLabel}”${priceNote}. Try different words, a wider budget, or browse the catalog — happy to refine once you tell me what matters most (budget, recovery, training, nutrition).`,
      winner: null,
      alternatives: [],
    };
  }

  const winner = pickWinner(products)!;
  const alternatives = products.filter((p) => p.id !== winner.id).slice(0, 3);
  const winnerPros = prosFor(winner, currency);
  const winnerCons = consFor(winner, products, currency);

  const altLines = alternatives.map((p) => {
    const why = p.onSale ? "on sale" : p.rating != null ? `rated ${p.rating.toFixed(1)}/5` : "strong alternative";
    return `• ${p.title} by ${p.vendorName} — from ${p.fromPrice ?? formatMoney(p.priceCents, currency)} (${why})`;
  });

  const reply = [
    `Here's my honest take${priceNote} for “${queryLabel}”:`,
    "",
    `Winner: ${winner.title} by ${winner.vendorName} — from ${winner.fromPrice ?? formatMoney(winner.priceCents, currency)}.`,
    `Pros: ${winnerPros.join("; ")}.`,
    `Cons: ${winnerCons.join("; ")}.`,
    alternatives.length
      ? `\nAlso worth a look:\n${altLines.join("\n")}`
      : "",
    total != null && total > products.length ? `\nThere are ${total} matching listings if you want more options.` : "",
    "",
    `Ready to buy? Open ${winner.title}, confirm your size/variant, and add it to cart — I can compare options or check stock next.`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { reply, winner, alternatives };
}

/** Compact compare pitch when the shopper asks which is better/cheaper. */
export function formatComparePitch(products: PitchProduct[], currency: string): string {
  if (!products.length) return "Which products should I compare? Search first and I’ll break down pros, cons, and a clear winner.";
  const sorted = [...products].sort((a, b) => a.priceCents - b.priceCents);
  const winner = pickWinner(products)!;
  const cheapest = sorted[0];
  const lines = products.map((p) => {
    const pros = prosFor(p, currency).join("; ");
    const cons = consFor(p, products, currency).join("; ");
    return `• ${p.title} (${formatMoney(p.priceCents, currency)}) — Pros: ${pros}. Cons: ${cons}.`;
  });
  const valueNote =
    cheapest.id === winner.id
      ? `${winner.title} wins on both fit and price — it is the most affordable option at ${formatMoney(cheapest.priceCents, currency)}.`
      : `${winner.title} is my pick overall; ${cheapest.title} is the most affordable option at ${formatMoney(cheapest.priceCents, currency)}.`;
  return `${lines.join("\n")}\n\n${valueNote}\n\nWant me to walk you through adding the winner to your cart?`;
}
