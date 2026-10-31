import type { LeadStatus } from "@prisma/client";
import { AppError } from "@/lib/errors";

/** Canonical CRM stages for the acquisition Kanban (legacy NEW/CONVERTED excluded from board). */
export const PIPELINE_STAGES: LeadStatus[] = [
  "DISCOVERED",
  "RESEARCHING",
  "QUALIFIED",
  "OUTREACH_ELIGIBLE",
  "CONTACTED",
  "REPLIED",
  "INTERESTED",
  "NEGOTIATING",
  "CATALOG_REQUESTED",
  "CATALOG_RECEIVED",
  "VERIFICATION",
  "AGREEMENT_PENDING",
  "APPROVED",
  "ONBOARDING",
  "ACTIVE",
  "REJECTED",
  "DO_NOT_CONTACT",
];

export const PIPELINE_LABELS: Record<LeadStatus, string> = {
  DISCOVERED: "Discovered",
  RESEARCHING: "Researching",
  QUALIFIED: "Qualified",
  OUTREACH_ELIGIBLE: "Outreach eligible",
  CONTACTED: "Contacted",
  REPLIED: "Replied",
  INTERESTED: "Interested",
  NEGOTIATING: "Negotiating",
  CATALOG_REQUESTED: "Catalog requested",
  CATALOG_RECEIVED: "Catalog received",
  VERIFICATION: "Verification",
  AGREEMENT_PENDING: "Agreement pending",
  APPROVED: "Approved",
  ONBOARDING: "Onboarding",
  ACTIVE: "Active",
  REJECTED: "Rejected",
  DO_NOT_CONTACT: "Do not contact",
  NEW: "Discovered (legacy)",
  CONVERTED: "Active (legacy)",
};

/** Normalize legacy statuses to canonical pipeline stages. */
export function normalizeLeadStatus(status: LeadStatus): LeadStatus {
  if (status === "NEW") return "DISCOVERED";
  if (status === "CONVERTED") return "ACTIVE";
  return status;
}

/**
 * Allowed forward/sideways transitions. Terminal stages can only leave via explicit reopen paths.
 * Mandatory gates: cannot jump to ACTIVE without APPROVED/ONBOARDING; cannot outreach-skip consent (enforced in services).
 */
const ALLOWED: Record<LeadStatus, LeadStatus[]> = {
  DISCOVERED: ["RESEARCHING", "QUALIFIED", "REJECTED", "DO_NOT_CONTACT"],
  RESEARCHING: ["QUALIFIED", "DISCOVERED", "REJECTED", "DO_NOT_CONTACT"],
  QUALIFIED: ["OUTREACH_ELIGIBLE", "RESEARCHING", "REJECTED", "DO_NOT_CONTACT"],
  OUTREACH_ELIGIBLE: ["CONTACTED", "QUALIFIED", "REJECTED", "DO_NOT_CONTACT"],
  CONTACTED: ["REPLIED", "INTERESTED", "REJECTED", "DO_NOT_CONTACT", "OUTREACH_ELIGIBLE"],
  REPLIED: ["INTERESTED", "NEGOTIATING", "REJECTED", "DO_NOT_CONTACT", "CONTACTED"],
  INTERESTED: ["NEGOTIATING", "CATALOG_REQUESTED", "REJECTED", "DO_NOT_CONTACT"],
  NEGOTIATING: ["CATALOG_REQUESTED", "AGREEMENT_PENDING", "INTERESTED", "REJECTED", "DO_NOT_CONTACT"],
  CATALOG_REQUESTED: ["CATALOG_RECEIVED", "NEGOTIATING", "REJECTED", "DO_NOT_CONTACT"],
  CATALOG_RECEIVED: ["VERIFICATION", "CATALOG_REQUESTED", "REJECTED", "DO_NOT_CONTACT"],
  VERIFICATION: ["AGREEMENT_PENDING", "APPROVED", "CATALOG_RECEIVED", "REJECTED", "DO_NOT_CONTACT"],
  AGREEMENT_PENDING: ["APPROVED", "VERIFICATION", "REJECTED", "DO_NOT_CONTACT"],
  APPROVED: ["ONBOARDING", "REJECTED", "DO_NOT_CONTACT"],
  ONBOARDING: ["ACTIVE", "APPROVED", "REJECTED", "DO_NOT_CONTACT"],
  ACTIVE: ["DO_NOT_CONTACT", "REJECTED"],
  REJECTED: ["DISCOVERED", "DO_NOT_CONTACT"],
  DO_NOT_CONTACT: ["DISCOVERED"],
  NEW: ["RESEARCHING", "QUALIFIED", "REJECTED", "DO_NOT_CONTACT"],
  CONVERTED: ["DO_NOT_CONTACT", "REJECTED"],
};

export function assertLeadTransition(from: LeadStatus, to: LeadStatus) {
  const a = normalizeLeadStatus(from);
  const b = normalizeLeadStatus(to);
  if (a === b) return;
  const allowed = ALLOWED[from] ?? ALLOWED[a] ?? [];
  if (!allowed.includes(b) && !allowed.includes(to)) {
    throw new AppError(
      "CONFLICT",
      `Cannot move lead from ${PIPELINE_LABELS[from]} to ${PIPELINE_LABELS[to]}. Complete required pipeline steps first.`,
    );
  }
}

export const FUNNEL_STAGES: { key: LeadStatus | "ALL"; label: string; statuses: LeadStatus[] }[] = [
  { key: "DISCOVERED", label: "Discovery", statuses: ["DISCOVERED", "NEW", "RESEARCHING"] },
  { key: "QUALIFIED", label: "Verification / Qualification", statuses: ["QUALIFIED", "OUTREACH_ELIGIBLE"] },
  { key: "CONTACTED", label: "Contact", statuses: ["CONTACTED", "REPLIED"] },
  { key: "INTERESTED", label: "Interested", statuses: ["INTERESTED", "NEGOTIATING"] },
  { key: "CATALOG_REQUESTED", label: "Catalog", statuses: ["CATALOG_REQUESTED", "CATALOG_RECEIVED", "VERIFICATION"] },
  { key: "APPROVED", label: "Approval", statuses: ["AGREEMENT_PENDING", "APPROVED"] },
  { key: "ONBOARDING", label: "Onboarding", statuses: ["ONBOARDING"] },
  { key: "ACTIVE", label: "Activation", statuses: ["ACTIVE", "CONVERTED"] },
];
