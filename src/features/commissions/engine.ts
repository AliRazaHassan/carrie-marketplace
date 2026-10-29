import { applyBps, assertBps } from "@/lib/money";

export type CommissionRuleLite = {
  scope: "DEFAULT" | "CATEGORY" | "VENDOR";
  vendorId: string | null;
  categoryId: string | null;
  rateBps: number;
  isActive: boolean;
};

export type ResolvedRate = { rateBps: number; source: "VENDOR" | "CATEGORY" | "DEFAULT" };

/** Precedence: vendor override → category rule → marketplace default. */
export function resolveCommissionRate(rules: CommissionRuleLite[], vendorId: string, categoryId: string): ResolvedRate {
  const active = rules.filter((r) => r.isActive);
  const vendor = active.find((r) => r.scope === "VENDOR" && r.vendorId === vendorId);
  if (vendor) return { rateBps: assertBps(vendor.rateBps), source: "VENDOR" };
  const category = active.find((r) => r.scope === "CATEGORY" && r.categoryId === categoryId);
  if (category) return { rateBps: assertBps(category.rateBps), source: "CATEGORY" };
  const def = active.find((r) => r.scope === "DEFAULT");
  if (!def) throw new Error("No active default commission rule is configured");
  return { rateBps: assertBps(def.rateBps), source: "DEFAULT" };
}

/** Commission applies to item revenue only; shipping is passed through to the vendor who ships. */
export function splitLine(lineTotalCents: number, rateBps: number) {
  const commissionCents = applyBps(lineTotalCents, rateBps);
  return { commissionCents, vendorEarningsCents: lineTotalCents - commissionCents };
}
