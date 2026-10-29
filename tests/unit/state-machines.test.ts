import { describe, expect, it } from "vitest";
import { canTransitionVendor } from "@/features/vendors/lifecycle";
import { canTransitionVendorOrder, deriveFulfillment, deriveOrderStatus, derivePaymentStatusAfterRefund } from "@/features/orders/states";
import { requireAdmin, requireOperatingVendor, type Actor } from "@/lib/auth/actor";

const actor = (over: Partial<Actor>): Actor => ({ userId: "u", email: "e@x", name: "n", role: "CUSTOMER", vendorId: null, vendorStatus: null, ...over });

describe("vendor lifecycle", () => {
  it("allows only defined transitions", () => {
    expect(canTransitionVendor("APPLIED", "APPROVED")).toBe(true);
    expect(canTransitionVendor("UNDER_REVIEW", "REJECTED")).toBe(true);
    expect(canTransitionVendor("ACTIVE", "SUSPENDED")).toBe(true);
    expect(canTransitionVendor("SUSPENDED", "ACTIVE")).toBe(true);
    expect(canTransitionVendor("REJECTED", "ACTIVE")).toBe(false);
    expect(canTransitionVendor("APPLIED", "ACTIVE")).toBe(false);
    expect(canTransitionVendor("SUSPENDED", "APPROVED")).toBe(false);
  });
});

describe("authorization guards", () => {
  it("rejects non-admins and unauthenticated users", () => {
    expect(() => requireAdmin(null)).toThrow(/sign in/i);
    expect(() => requireAdmin(actor({ role: "VENDOR" }))).toThrow(/permission/);
    expect(requireAdmin(actor({ role: "ADMIN" })).role).toBe("ADMIN");
  });

  it("only lets approved/active vendors operate", () => {
    expect(() => requireOperatingVendor(actor({ role: "VENDOR", vendorId: "v", vendorStatus: "APPLIED" }))).toThrow(/not been approved/);
    expect(() => requireOperatingVendor(actor({ role: "VENDOR", vendorId: "v", vendorStatus: "SUSPENDED" }))).toThrow(/suspended/);
    expect(() => requireOperatingVendor(actor({ role: "CUSTOMER" }))).toThrow();
    expect(requireOperatingVendor(actor({ role: "VENDOR", vendorId: "v", vendorStatus: "ACTIVE" })).vendorId).toBe("v");
  });
});

describe("order status derivation", () => {
  const vo = (status: Parameters<typeof canTransitionVendorOrder>[0], refundedCents = 0) => ({ status, refundedCents });

  it("vendor order transitions", () => {
    expect(canTransitionVendorOrder("AWAITING_FULFILLMENT", "SHIPPED")).toBe(true);
    expect(canTransitionVendorOrder("SHIPPED", "AWAITING_FULFILLMENT")).toBe(false);
    expect(canTransitionVendorOrder("CANCELLED", "SHIPPED")).toBe(false);
    expect(canTransitionVendorOrder("AWAITING_PAYMENT", "SHIPPED")).toBe(false);
  });

  it("aggregates fulfillment across vendors", () => {
    expect(deriveFulfillment([vo("SHIPPED"), vo("AWAITING_FULFILLMENT")])).toBe("PARTIALLY_FULFILLED");
    expect(deriveFulfillment([vo("SHIPPED"), vo("DELIVERED")])).toBe("FULFILLED");
    expect(deriveFulfillment([vo("DELIVERED"), vo("CANCELLED")])).toBe("DELIVERED");
  });

  it("derives headline status", () => {
    expect(deriveOrderStatus({ paymentStatus: "PENDING", totalCents: 100, refundedCents: 0, vendorOrders: [vo("AWAITING_PAYMENT")] })).toBe("PENDING_PAYMENT");
    expect(deriveOrderStatus({ paymentStatus: "PAID", totalCents: 100, refundedCents: 0, vendorOrders: [vo("AWAITING_FULFILLMENT")] })).toBe("PAID");
    expect(deriveOrderStatus({ paymentStatus: "PAID", totalCents: 100, refundedCents: 0, vendorOrders: [vo("SHIPPED"), vo("PROCESSING")] })).toBe("PARTIALLY_FULFILLED");
    expect(deriveOrderStatus({ paymentStatus: "REFUNDED", totalCents: 100, refundedCents: 100, vendorOrders: [vo("CANCELLED")] })).toBe("REFUNDED");
    expect(deriveOrderStatus({ paymentStatus: "PARTIALLY_REFUNDED", totalCents: 100, refundedCents: 40, vendorOrders: [vo("CANCELLED"), vo("AWAITING_FULFILLMENT")] })).toBe("PARTIALLY_REFUNDED");
    expect(deriveOrderStatus({ paymentStatus: "CANCELLED", totalCents: 100, refundedCents: 0, vendorOrders: [vo("CANCELLED")] })).toBe("CANCELLED");
  });

  it("derives payment status after refunds", () => {
    expect(derivePaymentStatusAfterRefund(1000, 0)).toBe("PAID");
    expect(derivePaymentStatusAfterRefund(1000, 400)).toBe("PARTIALLY_REFUNDED");
    expect(derivePaymentStatusAfterRefund(1000, 1000)).toBe("REFUNDED");
  });
});
