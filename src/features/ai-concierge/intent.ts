/**
 * Deterministic intent parsing for the catalog assistant's no-LLM mode.
 * Pure functions — unit tested.
 */

export type ParsedIntent =
  | { kind: "order_status"; orderNumber: string | null }
  | { kind: "compare" }
  | { kind: "variants"; attribute: string | null }
  | { kind: "greeting" }
  | { kind: "recommend"; keywords: string; minPriceCents?: number; maxPriceCents?: number; sort?: "price_asc" | "price_desc" | "rating" | "newest" }
  | { kind: "search"; keywords: string; minPriceCents?: number; maxPriceCents?: number; sort?: "price_asc" | "price_desc" | "rating" | "newest" };

const STOPWORDS = new Set(
  "a an and any are as at be best buy can could do does find for from get gift gifts give good have help i id im in is it looking me my need of on or please recommend recommendations show some something suggest that the them there this to under over below above less more than want what which with would you your ideas idea great nice cool products product items item stuff thing things around about between budget cheap affordable".split(" "),
);

// Occasion/persona phrases mapped to catalog keywords.
const SYNONYMS: [RegExp, string][] = [
  [/new home(owner)?s?|housewarming|first apartment|moving in/i, "home"],
  [/coffee lover|caffeine/i, "coffee"],
  [/baby|newborn|toddler/i, "baby"],
  [/self[- ]care|relax(ing|ation)?|spa/i, "candle bath"],
  [/cook(ing)?|chef|kitchen/i, "kitchen"],
  [/plant lover|gardener|garden(ing)?/i, "plant"],
  [/jewel(ry|lery)|necklace|earrings?|bracelet/i, "jewelry"],
  [/sore (legs?|muscles?)/i, "recovery"],
  [/\brecovery\b/i, "recovery"],
  [/foam\s*roll(?:er)?s?/i, "foam roller"],
  [/desk (job|worker)|back pain|posture/i, "recovery posture"],
  [/protein|whey|plant protein/i, "protein"],
  [/yoga mats?|pilates mats?/i, "yoga mat"],
];

function toCents(s: string): number {
  const n = Number(s.replace(/,/g, ""));
  return Math.round(n * 100);
}

export function parsePrice(text: string): { minPriceCents?: number; maxPriceCents?: number } {
  const t = text.toLowerCase();
  const between = /between\s*\$?(\d+(?:\.\d{1,2})?)\s*(?:and|-|to)\s*\$?(\d+(?:\.\d{1,2})?)/.exec(t) ?? /\$(\d+(?:\.\d{1,2})?)\s*(?:-|to)\s*\$?(\d+(?:\.\d{1,2})?)/.exec(t);
  if (between) {
    const a = toCents(between[1]);
    const b = toCents(between[2]);
    return { minPriceCents: Math.min(a, b), maxPriceCents: Math.max(a, b) };
  }
  const under = /(?:under|below|less than|cheaper than|max(?:imum)?|up to|within|no more than|<)\s*\$?(\d+(?:\.\d{1,2})?)/.exec(t);
  const over = /(?:over|above|more than|at least|min(?:imum)?|>)\s*\$?(\d+(?:\.\d{1,2})?)/.exec(t);
  const out: { minPriceCents?: number; maxPriceCents?: number } = {};
  if (under) out.maxPriceCents = toCents(under[1]);
  if (over) out.minPriceCents = toCents(over[1]);
  if (!under && !over) {
    const budget = /budget (?:of|is)?\s*\$?(\d+(?:\.\d{1,2})?)|\$(\d+(?:\.\d{1,2})?)\s*budget/.exec(t);
    if (budget) out.maxPriceCents = toCents(budget[1] ?? budget[2]);
  }
  return out;
}

export function extractKeywords(text: string): string {
  let t = text.toLowerCase();
  const extra: string[] = [];
  for (const [re, kw] of SYNONYMS) {
    if (re.test(t)) {
      extra.push(kw);
      t = t.replace(re, " ");
    }
  }
  t = t
    .replace(/between\s*\$?\d+(\.\d+)?\s*(and|-|to)\s*\$?\d+(\.\d+)?/g, " ")
    .replace(/(under|below|less than|over|above|more than|up to|within|at least|budget( of| is)?)\s*\$?\d+(\.\d+)?/g, " ")
    .replace(/\$\d+(\.\d+)?/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ");
  const words = t.split(/\s+/).filter((w) => w.length > 1 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return [...new Set([...extra, ...words])].join(" ").trim();
}

export function parseIntent(message: string): ParsedIntent {
  const m = message.trim();
  const lower = m.toLowerCase();
  const orderNo = /\bMP-[A-Z0-9]{6,10}\b/i.exec(m)?.[0]?.toUpperCase() ?? null;
  if (orderNo || /\b(my|an?)\s+order\b|order status|where is my|track(ing)? (my )?(order|package|parcel)|has my .* shipped/.test(lower)) {
    return { kind: "order_status", orderNumber: orderNo };
  }
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b[!. ]*$/.test(lower)) return { kind: "greeting" };
  // "Pros and cons of X" → search/recommend X (avoid empty-compare dead end on first message).
  const prosConsOf = /pros?\s*(?:and|&)\s*cons?\s+(?:of|for|on)\s+(.+)/i.exec(m);
  if (prosConsOf) {
    const subject = prosConsOf[1].trim();
    if (/^(these|those|them|the options?|the products?|the ones?)\b/i.test(subject)) {
      return { kind: "compare" };
    }
    const price = parsePrice(m);
    const keywords = extractKeywords(subject);
    return { kind: "recommend", keywords: keywords || extractKeywords(m), ...price, sort: "rating" };
  }
  if (/\b(which|what)\b.{0,30}\b(cheaper|cheapest|better|more expensive|difference)\b|\bcompare\b|\bvs\.?\b|difference between|pros?\s*(and|&)\s*cons?\b/.test(lower)) {
    return { kind: "compare" };
  }
  if (/another (size|color|colour)|other (sizes|colors|colours|options)|(in|come in) (a )?(different|other|another|small|medium|large|xl|size)|what sizes|which sizes|what colou?rs/.test(lower)) {
    const attr = /(size|colou?r)/.exec(lower)?.[1] ?? null;
    return { kind: "variants", attribute: attr };
  }
  const price = parsePrice(m);
  let sort: "price_asc" | "price_desc" | "rating" | "newest" | undefined;
  if (/cheapest|lowest price|least expensive/.test(lower)) sort = "price_asc";
  else if (/most expensive|premium|luxury|high[- ]end/.test(lower)) sort = "price_desc";
  else if (/best rated|top rated|highest rated|most popular|best[- ]?seller|top seller/.test(lower)) sort = "rating";
  else if (/newest|new arrivals|latest/.test(lower)) sort = "newest";
  const keywords = extractKeywords(m);
  // Sales-led recommend phrasing → same catalog search, salesman reply formatting.
  if (/\b(recommend|suggest|what should i (get|buy)|help me (choose|pick)|best (option|pick|for)|push me|convince)\b/.test(lower) || sort === "rating") {
    return { kind: "recommend", keywords, ...price, sort: sort ?? "rating" };
  }
  return { kind: "search", keywords, ...price, sort };
}
