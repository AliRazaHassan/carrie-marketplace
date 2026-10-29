import type { VendorStatus } from "@prisma/client";

/**
 * Vendor lifecycle: Applied → Under Review → Approved / Rejected → Active → Suspended.
 * Approved vendors become Active automatically once they publish their first product.
 */
export const VENDOR_TRANSITIONS: Record<VendorStatus, VendorStatus[]> = {
  APPLIED: ["UNDER_REVIEW", "APPROVED", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["ACTIVE", "SUSPENDED"],
  REJECTED: ["UNDER_REVIEW"],
  ACTIVE: ["SUSPENDED"],
  SUSPENDED: ["ACTIVE"],
};

export function canTransitionVendor(from: VendorStatus, to: VendorStatus): boolean {
  return VENDOR_TRANSITIONS[from].includes(to);
}

export function isVendorOperating(status: VendorStatus): boolean {
  return status === "APPROVED" || status === "ACTIVE";
}

export const VENDOR_STATUS_LABEL: Record<VendorStatus, string> = {
  APPLIED: "Applied",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
};
