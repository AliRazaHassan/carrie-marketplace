import type { FulfillmentStatus, OrderStatus, PaymentStatus, VendorOrderStatus } from "@prisma/client";

export const VENDOR_ORDER_TRANSITIONS: Record<VendorOrderStatus, VendorOrderStatus[]> = {
  AWAITING_PAYMENT: ["AWAITING_FULFILLMENT", "CANCELLED"],
  AWAITING_FULFILLMENT: ["PROCESSING", "SHIPPED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"],
  PROCESSING: ["SHIPPED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED", "PARTIALLY_REFUNDED"],
  DELIVERED: ["REFUNDED", "PARTIALLY_REFUNDED"],
  PARTIALLY_REFUNDED: ["PROCESSING", "SHIPPED", "DELIVERED", "REFUNDED", "PARTIALLY_REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export function canTransitionVendorOrder(from: VendorOrderStatus, to: VendorOrderStatus): boolean {
  return VENDOR_ORDER_TRANSITIONS[from].includes(to);
}

/** Vendor-settable fulfillment steps. */
export const VENDOR_FULFILLMENT_STEPS = ["PROCESSING", "SHIPPED", "DELIVERED"] as const;

type VendorOrderSnapshot = { status: VendorOrderStatus; refundedCents: number };

/** Derives the customer-facing aggregate fulfillment status from vendor sub-orders. */
export function deriveFulfillment(vendorOrders: VendorOrderSnapshot[]): FulfillmentStatus {
  const live = vendorOrders.filter((v) => v.status !== "CANCELLED" && v.status !== "REFUNDED");
  if (live.length === 0) return "UNFULFILLED";
  const shippedLike = (s: VendorOrderStatus) => s === "SHIPPED" || s === "DELIVERED";
  if (live.every((v) => v.status === "DELIVERED")) return "DELIVERED";
  if (live.every((v) => shippedLike(v.status))) return "FULFILLED";
  if (live.some((v) => shippedLike(v.status))) return "PARTIALLY_FULFILLED";
  return "UNFULFILLED";
}

/** Derives the headline order status from payment, refund and fulfillment facts. */
export function deriveOrderStatus(input: {
  paymentStatus: PaymentStatus;
  totalCents: number;
  refundedCents: number;
  vendorOrders: VendorOrderSnapshot[];
}): OrderStatus {
  const { paymentStatus, totalCents, refundedCents, vendorOrders } = input;
  if (paymentStatus === "CANCELLED") return "CANCELLED";
  if (paymentStatus === "PENDING" || paymentStatus === "FAILED") return "PENDING_PAYMENT";
  if (refundedCents > 0 && refundedCents >= totalCents) return "REFUNDED";
  if (vendorOrders.length > 0 && vendorOrders.every((v) => v.status === "CANCELLED")) return "CANCELLED";
  const fulfillment = deriveFulfillment(vendorOrders);
  if (refundedCents > 0) {
    if (fulfillment === "DELIVERED") return "DELIVERED";
    return "PARTIALLY_REFUNDED";
  }
  switch (fulfillment) {
    case "DELIVERED":
      return "DELIVERED";
    case "FULFILLED":
      return "SHIPPED";
    case "PARTIALLY_FULFILLED":
      return "PARTIALLY_FULFILLED";
    default:
      return vendorOrders.some((v) => v.status === "PROCESSING") ? "PROCESSING" : "PAID";
  }
}

export function derivePaymentStatusAfterRefund(totalCents: number, refundedCents: number): PaymentStatus {
  if (refundedCents <= 0) return "PAID";
  return refundedCents >= totalCents ? "REFUNDED" : "PARTIALLY_REFUNDED";
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pending payment",
  PAID: "Paid",
  PROCESSING: "Processing",
  PARTIALLY_FULFILLED: "Partially shipped",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partially refunded",
};

export const VENDOR_ORDER_STATUS_LABEL: Record<VendorOrderStatus, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  AWAITING_FULFILLMENT: "Awaiting fulfillment",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partially refunded",
};
