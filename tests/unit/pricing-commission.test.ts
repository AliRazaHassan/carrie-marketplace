import { describe, expect, it } from "vitest";
import { resolveCommissionRate, splitLine } from "@/features/commissions/engine";
import { effectivePrice, priceOrder } from "@/features/checkout/pricing";

const rules = [
  { scope: "DEFAULT" as const, vendorId: null, categoryId: null, rateBps: 1000, isActive: true },
  { scope: "CATEGORY" as const, vendorId: null, categoryId: "cat-jewelry", rateBps: 1500, isActive: true },
  { scope: "VENDOR" as const, vendorId: "v-special", categoryId: null, rateBps: 500, isActive: true },
  { scope: "VENDOR" as const, vendorId: "v-old", categoryId: null, rateBps: 200, isActive: false },
];

describe("commission engine", () => {
  it("resolves vendor override before category before default", () => {
    expect(resolveCommissionRate(rules, "v-special", "cat-jewelry")).toEqual({ rateBps: 500, source: "VENDOR" });
    expect(resolveCommissionRate(rules, "v-any", "cat-jewelry")).toEqual({ rateBps: 1500, source: "CATEGORY" });
    expect(resolveCommissionRate(rules, "v-old", "cat-home")).toEqual({ rateBps: 1000, source: "DEFAULT" });
  });

  it("fails loudly without a default rule", () => {
    expect(() => resolveCommissionRate([], "v", "c")).toThrow(/default commission/);
  });

  it("splits a line so commission + earnings equals the line total", () => {
    for (const [amount, rate] of [[1999, 1000], [333, 1250], [1, 9999], [5000, 0], [5000, 10000]] as const) {
      const s = splitLine(amount, rate);
      expect(s.commissionCents + s.vendorEarningsCents).toBe(amount);
    }
  });
});

describe("order pricing", () => {
  const cfg = { shippingFlatPerVendorCents: 500, freeShippingThresholdCents: 5000, taxRateBps: 825 };
  const line = (vendorId: string, unit: number, qty: number, rate = 1000) => ({ variantId: `${vendorId}-${unit}`, productId: "p", vendorId, categoryId: "c", unitPriceCents: unit, quantity: qty, commissionRateBps: rate });

  it("groups by vendor, applies per-vendor shipping and free-shipping threshold", () => {
    const o = priceOrder([line("A", 1500, 2), line("B", 6000, 1), line("A", 999, 1)], cfg);
    expect(o.groups).toHaveLength(2);
    const a = o.groups.find((g) => g.vendorId === "A")!;
    const b = o.groups.find((g) => g.vendorId === "B")!;
    expect(a.subtotalCents).toBe(3999);
    expect(a.shippingCents).toBe(500);
    expect(b.shippingCents).toBe(0); // over threshold
    expect(o.subtotalCents).toBe(9999);
    expect(o.taxCents).toBe(825); // 9999 * 8.25% = 824.9 → 825
    expect(o.totalCents).toBe(o.subtotalCents + o.shippingCents + o.taxCents);
    expect(o.groups.reduce((s, g) => s + g.taxCents, 0)).toBe(o.taxCents);
  });

  it("computes vendor earnings = subtotal − commission + shipping", () => {
    const o = priceOrder([line("A", 2000, 3, 1500)], cfg);
    const g = o.groups[0];
    expect(g.commissionCents).toBe(900);
    expect(g.vendorEarningsCents).toBe(6000 - 900 + 0);
  });

  it("rejects invalid quantities and prices", () => {
    expect(() => priceOrder([line("A", 1000, 0)], cfg)).toThrow();
    expect(() => priceOrder([line("A", 10.5, 1)], cfg)).toThrow();
    expect(() => priceOrder([], cfg)).toThrow();
  });

  it("uses a valid sale price only", () => {
    expect(effectivePrice({ priceCents: 2000, salePriceCents: 1500 })).toBe(1500);
    expect(effectivePrice({ priceCents: 2000, salePriceCents: null })).toBe(2000);
    expect(effectivePrice({ priceCents: 2000, salePriceCents: 2500 })).toBe(2000);
  });
});
