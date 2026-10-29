/**
 * Heuristic marketplace-fit scoring for vendor leads. Scores are subjective
 * indicators derived from public page signals — NOT verified business facts.
 */

export type FactorKey = "category" | "productFit" | "websiteQuality" | "catalog" | "location" | "contact" | "differentiation";

export const DEFAULT_WEIGHTS: Record<FactorKey, number> = {
  category: 25,
  productFit: 15,
  websiteQuality: 10,
  catalog: 20,
  location: 10,
  contact: 10,
  differentiation: 10,
};

export const FACTOR_LABELS: Record<FactorKey, string> = {
  category: "Category relevance",
  productFit: "Product–market fit",
  websiteQuality: "Website quality",
  catalog: "Catalog suitability",
  location: "Location relevance",
  contact: "Contact completeness",
  differentiation: "Marketplace differentiation",
};

export type ScoreInput = {
  text: string;
  leadCategory: string | null;
  leadLocation: string | null;
  targetCategories: string[];
  targetLocation: string | null;
  marketplaceCategories: { name: string; productCount: number }[];
  https: boolean;
  hasTitle: boolean;
  hasDescription: boolean;
  hasViewport: boolean;
  ecommerceMarkers: string[];
  priceMentions: number;
  hasEmail: boolean;
  hasContactPage: boolean;
  hasPhone: boolean;
  fetched: boolean;
};

export type FactorScore = { key: FactorKey; label: string; score: number; weight: number; explanation: string };

const includesWord = (hay: string, needle: string) => needle.length > 2 && hay.includes(needle.toLowerCase());

export function scoreLead(input: ScoreInput, weights: Record<FactorKey, number> = DEFAULT_WEIGHTS): { total: number; factors: FactorScore[] } {
  const text = `${input.text} ${input.leadCategory ?? ""}`.toLowerCase();
  const factors: FactorScore[] = [];
  const push = (key: FactorKey, score: number, explanation: string) => factors.push({ key, label: FACTOR_LABELS[key], score: Math.max(0, Math.min(100, Math.round(score))), weight: weights[key], explanation });

  if (input.targetCategories.length === 0) {
    push("category", 50, "No target recruitment categories configured in settings — neutral score.");
  } else {
    const hits = input.targetCategories.filter((c) => c.toLowerCase().split(/\s+/).some((w) => includesWord(text, w)));
    push("category", hits.length ? 60 + Math.min(40, hits.length * 20) : 10, hits.length ? `Page mentions target categories: ${hits.join(", ")}.` : "No target category terms found on the page.");
  }

  const matched = input.marketplaceCategories.filter((c) => c.name.toLowerCase().split(/[\s&,]+/).some((w) => includesWord(text, w)));
  push("productFit", matched.length ? 50 + Math.min(50, matched.length * 15) : 20, matched.length ? `Products appear to fit existing categories: ${matched.map((m) => m.name).join(", ")}.` : "Products do not clearly match existing marketplace categories.");

  if (!input.fetched) {
    push("websiteQuality", 0, "Website could not be fetched — quality unknown.");
  } else {
    const q = (input.https ? 35 : 0) + (input.hasTitle ? 20 : 0) + (input.hasDescription ? 20 : 0) + (input.hasViewport ? 25 : 0);
    push("websiteQuality", q, [input.https ? "HTTPS" : "no HTTPS", input.hasTitle ? "page title" : "no title", input.hasDescription ? "meta description" : "no description", input.hasViewport ? "mobile viewport" : "no mobile viewport"].join(", ") + ".");
  }

  const catalog = Math.min(100, input.ecommerceMarkers.length * 25 + Math.min(30, input.priceMentions * 3));
  push("catalog", catalog, input.ecommerceMarkers.length || input.priceMentions ? `Signals: ${[...input.ecommerceMarkers, input.priceMentions ? `${input.priceMentions} price mentions` : ""].filter(Boolean).join(", ")}.` : "No online catalog signals detected.");

  if (!input.targetLocation) {
    push("location", 50, "No target location configured — neutral score.");
  } else {
    const loc = input.targetLocation.toLowerCase();
    const hit = (input.leadLocation ?? "").toLowerCase().includes(loc) || text.includes(loc);
    push("location", hit ? 100 : 25, hit ? `Mentions target location “${input.targetLocation}”.` : `No mention of target location “${input.targetLocation}”.`);
  }

  const contact = (input.hasEmail ? 50 : 0) + (input.hasContactPage ? 30 : 0) + (input.hasPhone ? 20 : 0);
  push("contact", contact, [input.hasEmail ? "public email found" : "no public email", input.hasContactPage ? "contact page found" : "no contact page", input.hasPhone ? "phone found" : "no phone"].join(", ") + ".");

  if (matched.length === 0) {
    push("differentiation", 60, "Would add products outside current categories (verify fit manually).");
  } else {
    const thin = matched.filter((m) => m.productCount < 10);
    push("differentiation", thin.length ? 85 : 40, thin.length ? `Strengthens thin categories: ${thin.map((t) => `${t.name} (${t.productCount} products)`).join(", ")}.` : "Matched categories are already well stocked.");
  }

  const totalWeight = factors.reduce((s, f) => s + f.weight, 0) || 1;
  const total = Math.round(factors.reduce((s, f) => s + f.score * f.weight, 0) / totalWeight);
  return { total, factors };
}
