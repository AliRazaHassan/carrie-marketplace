import { db } from "@/lib/db";

export async function workQueueSnapshot(now = new Date()) {
  const open = { notIn: ["DO_NOT_CONTACT", "REJECTED"] as ("DO_NOT_CONTACT" | "REJECTED")[] };
  const [discoveryReview, awaitingApproval, approved, due, inbox, deliveryIssues, onboarding, pendingTasks] = await Promise.all([
    db.vendorLead.count({ where: { status: { in: ["DISCOVERED", "RESEARCHING"] } } }),
    db.outreachDraft.count({ where: { status: "DRAFT", lead: { status: open } } }),
    db.outreachDraft.count({ where: { status: "APPROVED", sentAt: null, lead: { status: open } } }),
    db.vendorLead.count({ where: { status: "CONTACTED", followUpAt: { lte: now } } }),
    db.inboundMessage.count({ where: { reviewStatus: "PENDING" } }),
    db.outreachDraft.count({ where: { OR: [{ status: "APPROVED", sentAt: { not: null } }, { deliveryStatus: { in: ["FAILED", "BOUNCED", "COMPLAINED", "DELAYED"] } }] } }),
    db.vendorOnboarding.count({ where: { completedAt: null, lead: { status: "ONBOARDING" } } }),
    db.leadTask.count({ where: { completedAt: null, dueAt: { lte: now }, lead: { status: open } } }),
  ]);
  return { discoveryReview, awaitingApproval, approved, due, inbox, deliveryIssues, onboarding, pendingTasks };
}
export async function deliveryReport(days = 30, now = new Date()) {
  const since = new Date(now.getTime() - days * 86400000);
  const base = { sentAt: { gte: since }, channel: "EMAIL" as const };
  const [accepted, delivered, bounced, complained, delayed, failed, manual, unresolved, inbound] = await Promise.all([
    db.outreachDraft.count({ where: { ...base, status: "SENT", transport: { in: ["SMTP", "RESEND"] } } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "DELIVERED" } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "BOUNCED" } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "COMPLAINED" } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "DELAYED" } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "FAILED" } }),
    db.outreachDraft.count({ where: { ...base, deliveryStatus: "MANUAL_RECORDED" } }),
    db.outreachDraft.count({ where: { ...base, OR: [{ status: "APPROVED" }, { deliveryStatus: { in: ["ACCEPTED", "UNKNOWN", "PENDING"] } }] } }),
    db.inboundMessage.count({ where: { receivedAt: { gte: since }, leadId: { not: null } } }),
  ]);
  return { days, accepted, delivered, bounced, complained, delayed, failed, manual, unresolved, inbound };
}
