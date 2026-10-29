import { applyBps, splitByWeights } from "@/lib/money";
import { splitLine } from "@/features/commissions/engine";

export type PricingLineInput = {
  variantId: string;
  productId: string;
  vendorId: string;
  categoryId: string;
  unitPriceCents: number;
  quantity: number;
  commissionRateBps: number;
};

export type PricingConfig = {
  shippingFlatPerVendorCents: number;
  freeShippingThresholdCents: number | null;
  taxRateBps: number;
};

export type PricedLine = PricingLineInput & { lineTotalCents: number; commissionCents: number; vendorEarningsCents: number };

export type PricedVendorGroup = {
  vendorId: string;
  lines: PricedLine[];
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  commissionCents: number;
  vendorEarningsCents: number;
};

export type PricedOrder = {
  groups: PricedVendorGroup[];
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
};

/**
 * Server-side order pricing. Shipping is a flat fee per vendor shipment, waived when that
 * vendor's subtotal meets the free-shipping threshold. Tax is a single configured rate on
 * item subtotal; it is computed on the order and allocated to vendor groups by subtotal so
 * the parts always sum exactly to the order tax.
 */
export function priceOrder(lines: PricingLineInput[], cfg: PricingConfig): PricedOrder {
  if (lines.length === 0) throw new Error("Cannot price an empty order");
  const byVendor = new Map<string, PricedLine[]>();
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1) throw new Error("Quantity must be a positive integer");
    if (!Number.isInteger(l.unitPriceCents) || l.unitPriceCents <= 0) throw new Error("Unit price must be positive cents");
    const lineTotalCents = l.unitPriceCents * l.quantity;
    const split = splitLine(lineTotalCents, l.commissionRateBps);
    const priced: PricedLine = { ...l, lineTotalCents, ...split };
    byVendor.set(l.vendorId, [...(byVendor.get(l.vendorId) ?? []), priced]);
  }

  const groups: PricedVendorGroup[] = [...byVendor.entries()].map(([vendorId, vLines]) => {
    const subtotalCents = vLines.reduce((s, l) => s + l.lineTotalCents, 0);
    const commissionCents = vLines.reduce((s, l) => s + l.commissionCents, 0);
    const free = cfg.freeShippingThresholdCents !== null && subtotalCents >= cfg.freeShippingThresholdCents;
    const shippingCents = free ? 0 : cfg.shippingFlatPerVendorCents;
    return {
      vendorId,
      lines: vLines,
      subtotalCents,
      shippingCents,
      taxCents: 0,
      commissionCents,
      vendorEarningsCents: subtotalCents - commissionCents + shippingCents,
    };
  });

  const subtotalCents = groups.reduce((s, g) => s + g.subtotalCents, 0);
  const shippingCents = groups.reduce((s, g) => s + g.shippingCents, 0);
  const taxCents = applyBps(subtotalCents, cfg.taxRateBps);
  const taxParts = splitByWeights(taxCents, groups.map((g) => g.subtotalCents));
  groups.forEach((g, i) => (g.taxCents = taxParts[i]));

  return { groups, subtotalCents, shippingCents, taxCents, totalCents: subtotalCents + shippingCents + taxCents };
}

export function effectivePrice(v: { priceCents: number; salePriceCents: number | null }): number {
  return v.salePriceCents !== null && v.salePriceCents > 0 && v.salePriceCents < v.priceCents ? v.salePriceCents : v.priceCents;
}
