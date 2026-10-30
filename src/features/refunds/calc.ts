import { allocateProRata } from "@/lib/money";

export type RefundableItem = {
  id: string;
  quantity: number;
  refundedQuantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  commissionCents: number;
  vendorEarningsCents: number;
};

export type RefundLine = {
  orderItemId: string;
  quantity: number;
  amountCents: number;
  commissionReversalCents: number;
  vendorDebitCents: number;
};

export type RefundComputation = {
  lines: RefundLine[];
  itemsCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  commissionReversalCents: number;
  vendorDebitCents: number;
};

/**
 * Computes an exact refund for selected item quantities in one vendor sub-order.
 * Commission and vendor earnings are reversed pro-rata per unit using cumulative
 * allocation, so refunding every unit reverses exactly the original amounts.
 * Shipping is refunded (and debited from the vendor) only when the refund leaves no
 * unrefunded units in the vendor sub-order. Tax is refunded pro-rata to item value.
 */
export function computeRefund(input: {
  items: RefundableItem[];
  selections: { orderItemId: string; quantity: number }[];
  vendorShippingCents: number;
  vendorShippingAlreadyRefunded: boolean;
  vendorSubtotalCents: number;
  vendorTaxCents: number;
  vendorTaxAlreadyRefundedCents: number;
}): RefundComputation {
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const lines: RefundLine[] = [];
  const selected = new Set<string>();
  for (const sel of input.selections) {
    if (selected.has(sel.orderItemId)) throw new Error("Select each refund item only once");
    selected.add(sel.orderItemId);
    const item = byId.get(sel.orderItemId);
    if (!item) throw new Error("Refund item does not belong to this vendor order");
    if (!Number.isInteger(sel.quantity) || sel.quantity < 1) throw new Error("Refund quantity must be a positive integer");
    if (item.refundedQuantity + sel.quantity > item.quantity) throw new Error("Refund quantity exceeds remaining quantity");
    const amountCents = allocateProRata(item.lineTotalCents, item.quantity, item.refundedQuantity, sel.quantity);
    const commissionReversalCents = allocateProRata(item.commissionCents, item.quantity, item.refundedQuantity, sel.quantity);
    lines.push({ orderItemId: item.id, quantity: sel.quantity, amountCents, commissionReversalCents, vendorDebitCents: amountCents - commissionReversalCents });
  }
  if (lines.length === 0) throw new Error("Select at least one item to refund");

  const remainingAfter = input.items.reduce((sum, i) => {
    const sel = lines.find((l) => l.orderItemId === i.id)?.quantity ?? 0;
    return sum + (i.quantity - i.refundedQuantity - sel);
  }, 0);

  const itemsCents = lines.reduce((s, l) => s + l.amountCents, 0);
  const shippingCents = remainingAfter === 0 && !input.vendorShippingAlreadyRefunded ? input.vendorShippingCents : 0;

  let taxCents: number;
  if (remainingAfter === 0) {
    taxCents = input.vendorTaxCents - input.vendorTaxAlreadyRefundedCents;
  } else {
    taxCents = input.vendorSubtotalCents > 0 ? Math.floor((input.vendorTaxCents * itemsCents) / input.vendorSubtotalCents) : 0;
    taxCents = Math.min(taxCents, input.vendorTaxCents - input.vendorTaxAlreadyRefundedCents);
  }

  const commissionReversalCents = lines.reduce((s, l) => s + l.commissionReversalCents, 0);
  const vendorDebitCents = lines.reduce((s, l) => s + l.vendorDebitCents, 0) + shippingCents;
  return { lines, itemsCents, shippingCents, taxCents, totalCents: itemsCents + shippingCents + taxCents, commissionReversalCents, vendorDebitCents };
}

