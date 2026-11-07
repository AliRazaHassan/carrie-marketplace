/**
 * Configurable 100-point lead score aligned to acquisition criteria.
 * Unknown information never receives a positive contribution.
 */

export type FactorKey =
  | "productDemand"
  | "marginPotential"
  | "inventoryFulfillment"
  | "partnershipReadiness"
  | "catalogQuality"
  | "digitalDistribution";

export const DEFAULT_WEIGHTS: Record<FactorKey, number> = {
  productDemand: 25,
  marginPotential: 25,
  inventoryFulfillment: 20,
  partnershipReadiness: 15,
  catalogQuality: 10,
  digitalDistribution: 5,
};

export const FACTOR_LABELS: Record<FactorKey, string> = {
  productDemand: "Product demand",
  marginPotential: "Commercial margin potential",
  inventoryFulfillment: "Inventory and fulfillment",
  partnershipReadiness: "Vendor partnership readiness",
  catalogQuality: "Catalog quality",
  digitalDistribution: "Digital distribution opportunity",
};

export type ScoreEvidenceLevel = "VERIFIED" | "SUPPORTED" | "ESTIMATED" | "UNKNOWN";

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
  /** Explicit commercial signals — never invent. */
  hasPricingEvidence?: boolean;
  hasFulfillmentEvidence?: boolean;
  hasCatalogPermission?: boolean;
  inboundApplication?: boolean;
  websiteSellsOnline?: boolean | null;
};

export type FactorScore = {
  key: FactorKey;
  label: string;
  score: number;
  weight: number;
  explanation: string;
  evidence: ScoreEvidenceLevel;
};

const includesWord = (hay: string, needle: string) => needle.length > 2 && hay.includes(needle.toLowerCase());

export function segmentForScore(total: number, disqualified = false): "TIER_A" | "TIER_B" | "TIER_C" | "TIER_D" | "DISQUALIFIED" {
  if (disqualified) return "DISQUALIFIED";
  if (total >= 80) return "TIER_A";
  if (total >= 60) return "TIER_B";
  if (total >= 40) return "TIER_C";
  return "TIER_D";
}

export function scoreLead(input: ScoreInput, weights: Record<FactorKey, number> = DEFAULT_WEIGHTS): { total: number; factors: FactorScore[] } {
  const text = `${input.text} ${input.leadCategory ?? ""}`.toLowerCase();
  const factors: FactorScore[] = [];
  const push = (key: FactorKey, score: number, explanation: string, evidence: ScoreEvidenceLevel) =>
    factors.push({
      key,
      label: FACTOR_LABELS[key],
      score: Math.max(0, Math.min(100, Math.round(score))),
      weight: weights[key] ?? DEFAULT_WEIGHTS[key],
      explanation,
      evidence,
    });

  // Product demand — category overlap only; unknown → 0 (never auto-positive).
  if (input.targetCategories.length === 0 && input.marketplaceCategories.length === 0) {
    push("productDemand", 0, "No demand targets or marketplace categories configured — score withheld.", "UNKNOWN");
  } else {
    const targetHits = input.targetCategories.filter((c) => c.toLowerCase().split(/\s+/).some((w) => includesWord(text, w)));
    const catHits = input.marketplaceCategories.filter((c) => c.name.toLowerCase().split(/[\s&,]+/).some((w) => includesWord(text, w)));
    if (targetHits.length === 0 && catHits.length === 0) {
      push("productDemand", 0, "No category demand signals found on available evidence.", input.fetched ? "SUPPORTED" : "UNKNOWN");
    } else {
      const score = Math.min(100, 40 + targetHits.length * 25 + catHits.length * 15);
      push(
        "productDemand",
        score,
        `Matched ${[...targetHits, ...catHits.map((c) => c.name)].join(", ")}.`,
        targetHits.length ? "SUPPORTED" : "ESTIMATED",
      );
    }
  }

  // Margin potential — only when pricing evidence exists.
  if (!input.hasPricingEvidence && input.priceMentions <= 0) {
    push("marginPotential", 0, "No public pricing evidence — margin potential unknown (not scored positively).", "UNKNOWN");
  } else {
    const score = Math.min(100, 35 + Math.min(40, input.priceMentions * 5) + (input.hasPricingEvidence ? 25 : 0));
    push("marginPotential", score, `Pricing signals present (${input.priceMentions} mentions). Confirm wholesale/net terms before contracting.`, "ESTIMATED");
  }

  // Inventory / fulfillment
  if (!input.hasFulfillmentEvidence && !input.ecommerceMarkers.length) {
    push("inventoryFulfillment", 0, "No fulfillment or inventory signals observed.", "UNKNOWN");
  } else {
    const score =
      (input.hasFulfillmentEvidence ? 50 : 0) +
      Math.min(40, input.ecommerceMarkers.length * 15) +
      (input.websiteSellsOnline ? 10 : 0);
    push(
      "inventoryFulfillment",
      score,
      input.hasFulfillmentEvidence
        ? "Fulfillment evidence recorded."
        : `Inferred from catalog signals: ${input.ecommerceMarkers.join(", ") || "none"}.`,
      input.hasFulfillmentEvidence ? "SUPPORTED" : "ESTIMATED",
    );
  }

  // Partnership readiness — contactability + inbound intent
  {
    const parts: string[] = [];
    let score = 0;
    if (input.hasEmail) {
      score += 35;
      parts.push("public email");
    }
    if (input.hasContactPage) {
      score += 20;
      parts.push("contact page");
    }
    if (input.hasPhone) {
      score += 15;
      parts.push("phone listed");
    }
    if (input.inboundApplication) {
      score += 30;
      parts.push("inbound application");
    }
    if (score === 0) {
      push("partnershipReadiness", 0, "No contact or inbound intent signals — readiness unknown.", "UNKNOWN");
    } else {
      push("partnershipReadiness", Math.min(100, score), `Signals: ${parts.join(", ")}.`, input.inboundApplication ? "VERIFIED" : "SUPPORTED");
    }
  }

  // Catalog quality
  if (!input.fetched && !input.hasCatalogPermission) {
    push("catalogQuality", 0, "Catalog not inspected.", "UNKNOWN");
  } else {
    const catalog = Math.min(100, input.ecommerceMarkers.length * 20 + Math.min(30, input.priceMentions * 3) + (input.hasCatalogPermission ? 20 : 0));
    if (catalog === 0) {
      push("catalogQuality", 0, "Page fetched but no catalog markers detected.", "SUPPORTED");
    } else {
      push("catalogQuality", catalog, `Catalog markers: ${input.ecommerceMarkers.join(", ") || "permission granted"}.`, "SUPPORTED");
    }
  }

  // Digital distribution opportunity — site quality / online presence
  if (!input.fetched) {
    push("digitalDistribution", 0, "Website not fetched — digital presence unknown.", "UNKNOWN");
  } else {
    const q = (input.https ? 30 : 0) + (input.hasTitle ? 20 : 0) + (input.hasDescription ? 20 : 0) + (input.hasViewport ? 15 : 0) + (input.websiteSellsOnline ? 15 : 0);
    push("digitalDistribution", q, "Based on public website hygiene and online-selling markers.", "SUPPORTED");
  }

  const totalWeight = factors.reduce((s, f) => s + f.weight, 0) || 1;
  const total = Math.round(factors.reduce((s, f) => s + f.score * f.weight, 0) / totalWeight);
  return { total, factors };
}
