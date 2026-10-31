import { describe, expect, it } from "vitest";
import { computeRefund } from "@/features/refunds/calc";

const item = (id: string, qty: number, unit: number, rateBps: number, refunded = 0) => {
  const line = unit * qty;
  const commission = Math.floor((line * rateBps + 5000) / 10000);
  return { id, quantity: qty, refundedQuantity: refunded, unitPriceCents: unit, lineTotalCents: line, commissionCents: commission, vendorEarningsCents: line - commission };
};

describe("refund computation", () => {
  const base = { vendorShippingCents: 500, vendorShippingAlreadyRefunded: false, vendorTaxAlreadyRefundedCents: 0 };

  it("refunds a partial quantity without shipping and with pro-rata tax", () => {
    const items = [item("a", 3, 1000, 1000)];
    const r = computeRefund({ ...base, items, selections: [{ orderItemId: "a", quantity: 1 }], vendorSubtotalCents: 3000, vendorTaxCents: 240 });
    expect(r.itemsCents).toBe(1000);
    expect(r.shippingCents).toBe(0);
    expect(r.taxCents).toBe(80);
    expect(r.commissionReversalCents).toBe(100);
    expect(r.vendorDebitCents).toBe(900);
    expect(r.totalCents).toBe(1080);
  });

  it("refunds everything including shipping and remaining tax when the last units are refunded", () => {
    const items = [item("a", 3, 1000, 1000, 1), item("b", 1, 2500, 1000)];
    const r = computeRefund({ ...base, items, selections: [{ orderItemId: "a", quantity: 2 }, { orderItemId: "b", quantity: 1 }], vendorSubtotalCents: 5500, vendorTaxCents: 440, vendorTaxAlreadyRefundedCents: 80 });
    expect(r.itemsCents).toBe(4500);
    expect(r.shippingCents).toBe(500);
    expect(r.taxCents).toBe(360);
    expect(r.vendorDebitCents).toBe(4500 - 450 + 500);
  });

  it("successive single-unit refunds reverse exactly the original commission", () => {
    const it = item("a", 3, 333, 1250); // line 999, commission 125
    let refunded = 0;
    let commission = 0;
    for (let i = 0; i < 3; i++) {
      const r = computeRefund({ ...base, items: [{ ...it, refundedQuantity: refunded }], selections: [{ orderItemId: "a", quantity: 1 }], vendorSubtotalCents: 999, vendorTaxCents: 0, vendorShippingAlreadyRefunded: i === 2 ? false : true });
      commission += r.commissionReversalCents;
      refunded++;
    }
    expect(commission).toBe(it.commissionCents);
  });

  it("rejects over-refunds and foreign items", () => {
    const items = [item("a", 1, 1000, 1000, 1)];
    expect(() => computeRefund({ ...base, items, selections: [{ orderItemId: "a", quantity: 1 }], vendorSubtotalCents: 1000, vendorTaxCents: 0 })).toThrow(/exceeds/);
    expect(() => computeRefund({ ...base, items, selections: [{ orderItemId: "zzz", quantity: 1 }], vendorSubtotalCents: 1000, vendorTaxCents: 0 })).toThrow(/does not belong/);
    expect(() => computeRefund({ ...base, items, selections: [], vendorSubtotalCents: 1000, vendorTaxCents: 0 })).toThrow();
  });

  it("rejects duplicate order item selections so quotes cannot be inflated", () => {
    const items = [item("a", 2, 1000, 1000)];
    expect(() =>
      computeRefund({
        ...base,
        items,
        selections: [
          { orderItemId: "a", quantity: 2 },
          { orderItemId: "a", quantity: 2 },
        ],
        vendorSubtotalCents: 2000,
        vendorTaxCents: 0,
      }),
    ).toThrow(/Duplicate/);
  });
});

