import type { LeadStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { assertLeadTransition, normalizeLeadStatus, PIPELINE_STAGES } from "./pipeline";
import { classifyReplyHeuristic, setContactPermission, suppressContact, permissionMatches, recipientFor, isSuppressed } from "./compliance";
import { segmentForScore } from "./scoring";

export const moveLeadSchema = z.object({
  status: z.enum(PIPELINE_STAGES as [LeadStatus, ...LeadStatus[]]),
  note: z.string().trim().max(1000).optional(),
});

export async function moveLead(actor: Actor | null, leadId: string, input: z.infer<typeof moveLeadSchema>) {
  const admin = requireAdmin(actor);
  const data = moveLeadSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  assertLeadTransition(lead.status, data.status);

  if (data.status === "OUTREACH_ELIGIBLE") {
    const perms = await db.contactPermission.findMany({ where: { leadId, granted: true } });
    const permitted = await Promise.all(perms.map(async p => {
      const recipient = recipientFor(lead, p.channel);
      return permissionMatches(p, recipient) && !(await isSuppressed(p.channel, recipient));
    }));
    if (!permitted.some(Boolean)) {
      throw new AppError("FORBIDDEN", "Record contact permission before marking outreach eligible");
    }
  }
  if (data.status === "ACTIVE") {
    const onboarding = await db.vendorOnboarding.findUnique({ where: { leadId } });
    const checklist = (onboarding?.checklistJson as { key: string; done: boolean }[] | undefined) ?? [];
    const activated = checklist.find((c) => c.key === "VENDOR_ACTIVATED")?.done;
    const required = [
      "ACCOUNT_CREATED", "BUSINESS_IDENTITY_REVIEWED", "BUSINESS_INFO_COMPLETED",
      "SELLER_AGREEMENT_ACCEPTED", "PAYOUT_CONFIGURED", "FULFILLMENT_SETTINGS",
      "RETURN_POLICY_ACCEPTED", "PRODUCTS_REVIEWED", "VENDOR_ACTIVATED",
    ];
    const allRequired = required.every((key) => checklist.some((c) => c.key === key && c.done));
    if (!onboarding || !allRequired || !activated || !onboarding.marketplaceVerifiedAt || !onboarding.vendorRef || onboarding.vendorRef !== lead.convertedVendorRef) {
      throw new AppError("CONFLICT", "Cannot mark Active before the required onboarding checks and a linked Carrie vendor reference are recorded");
    }
  }

  const terminal = ["DO_NOT_CONTACT", "REJECTED"].includes(data.status);
  const changed = await db.vendorLead.updateMany({
    where: { id: leadId, updatedAt: lead.updatedAt },
    data: {
      status: data.status,
      outreachEligible: terminal ? false : data.status === "OUTREACH_ELIGIBLE" ? true : lead.outreachEligible,
      ...(terminal ? { followUpAt: null } : {}),
    },
  });
  if (!changed.count) throw new AppError("CONFLICT", "Lead changed; refresh and retry");
  const updated = await db.vendorLead.findUniqueOrThrow({ where: { id: leadId } });
  await db.outreachActivity.create({
    data: {
      leadId,
      type: "STAGE_CHANGE",
      body: `${normalizeLeadStatus(lead.status)} → ${data.status}${data.note ? ` — ${data.note}` : ""}`,
      createdById: admin.userId,
    },
  });
  await audit(db, admin, "acquisition.stage_change", "VendorLead", leadId, { from: lead.status, to: data.status });
  return updated;
}

export const leadPatchSchema = z.object({
  notes: z.string().trim().max(2000).nullable().optional(),
  contactEmail: z.string().trim().email().nullable().optional().or(z.literal("").transform(() => null)),
  followUpAt: z.string().datetime().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  partnershipModel: z.enum(["MARKETPLACE_SELLER", "SUPPLIER_FULFILLED", "UNDECIDED"]).optional(),
  verificationStatus: z.enum(["UNVERIFIED", "VERIFIED", "SUPPORTED", "ESTIMATED", "UNKNOWN"]).optional(),
  scoreOverride: z.number().int().min(0).max(100).nullable().optional(),
  scoreOverrideNote: z.string().trim().max(500).nullable().optional(),
  campaignId: z.string().nullable().optional(),
});

export async function patchLead(actor: Actor | null, leadId: string, input: z.infer<typeof leadPatchSchema>) {
  const admin = requireAdmin(actor);
  const data = leadPatchSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");

  if (!Object.values(data).some(value => value !== undefined)) return lead;
  const patch: Prisma.VendorLeadUpdateInput = {
    notes: data.notes === undefined ? undefined : data.notes,
    contactEmail: data.contactEmail === undefined ? undefined : data.contactEmail,
    followUpAt: data.followUpAt === undefined ? undefined : data.followUpAt ? new Date(data.followUpAt) : null,
    ownerId: data.ownerId === undefined ? undefined : data.ownerId,
    tags: data.tags,
    partnershipModel: data.partnershipModel,
    verificationStatus: data.verificationStatus,
    campaign: data.campaignId === undefined ? undefined : data.campaignId === null ? { disconnect: true } : { connect: { id: data.campaignId } },
  };

  const emailChanged = data.contactEmail !== undefined && (data.contactEmail?.trim().toLowerCase() ?? null) !== (lead.contactEmail?.trim().toLowerCase() ?? null);
  if (emailChanged) {
    patch.contactEmail = data.contactEmail?.trim().toLowerCase() ?? null;
    patch.outreachEligible = false;
    patch.followUpAt = null;
  }
  if (data.scoreOverride !== undefined) {
    patch.scoreOverride = data.scoreOverride;
    patch.scoreOverrideNote = data.scoreOverrideNote ?? undefined;
    if (data.scoreOverride != null) {
      patch.score = data.scoreOverride;
      patch.segment = segmentForScore(data.scoreOverride);
      await db.scoreAudit.create({
        data: {
          leadId,
          previous: lead.score,
          next: data.scoreOverride,
          breakdown: lead.scoreBreakdown as Prisma.InputJsonValue,
          reason: data.scoreOverrideNote || "human_override",
          actorId: admin.userId,
        },
      });
    }
  }

  const updated = await db.$transaction(async tx => {
    const changed = await tx.vendorLead.updateMany({ where: { id: leadId, updatedAt: lead.updatedAt }, data: {
      ...patch, campaign: undefined,
      ...(data.campaignId !== undefined ? { campaignId: data.campaignId } : {}),
    } as Prisma.VendorLeadUncheckedUpdateManyInput });
    if (!changed.count) throw new AppError("CONFLICT", "Lead changed; refresh and retry");
    if (emailChanged) {
      await tx.contactPermission.updateMany({ where: { leadId, channel: "EMAIL" }, data: { granted: false, revokedAt: new Date() } });
      await tx.outreachDraft.updateMany({ where: { leadId, status: "APPROVED", sentAt: null }, data: { status: "DRAFT", approvedAt: null, approvedRecipient: null, approvedById: null } });
    }
    return tx.vendorLead.findUniqueOrThrow({ where: { id: leadId } });
  });
  await db.outreachActivity.create({
    data: { leadId, type: "UPDATED", body: "Lead details updated", createdById: admin.userId },
  });
  await audit(db, admin, "acquisition.lead_patch", "VendorLead", leadId, data as Prisma.InputJsonValue);
  return updated;
}

export const taskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().max(2000).optional(),
  dueAt: z.string().datetime().optional(),
  assigneeId: z.string().optional(),
});

export async function addLeadTask(actor: Actor | null, leadId: string, input: z.infer<typeof taskSchema>) {
  const admin = requireAdmin(actor);
  const data = taskSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  return db.leadTask.create({
    data: {
      leadId,
      title: data.title,
      body: data.body,
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      assigneeId: data.assigneeId,
      createdById: admin.userId,
    },
  });
}

export async function completeLeadTask(actor: Actor | null, taskId: string) {
  requireAdmin(actor);
  const r = await db.leadTask.updateMany({ where: { id: taskId, completedAt: null }, data: { completedAt: new Date() } });
  if (r.count !== 1) throw new AppError("CONFLICT", "Task already completed or missing");
}

export const bulkSchema = z.object({
  leadIds: z.array(z.string()).min(1).max(100),
  action: z.enum(["tag", "owner", "move", "reject"]),
  tag: z.string().trim().max(40).optional(),
  ownerId: z.string().nullable().optional(),
  status: z.enum(PIPELINE_STAGES as [LeadStatus, ...LeadStatus[]]).optional(),
});

export async function bulkLeadAction(actor: Actor | null, input: z.infer<typeof bulkSchema>) {
  const admin = requireAdmin(actor);
  const data = bulkSchema.parse(input);
  let updated = 0;
  for (const id of data.leadIds) {
    if (data.action === "tag" && data.tag) {
      const lead = await db.vendorLead.findUnique({ where: { id } });
      if (!lead) continue;
      const tags = Array.from(new Set([...(lead.tags ?? []), data.tag]));
      await db.vendorLead.update({ where: { id }, data: { tags } });
      updated++;
    } else if (data.action === "owner") {
      await db.vendorLead.update({ where: { id }, data: { ownerId: data.ownerId ?? null } });
      updated++;
    } else if (data.action === "move" && data.status) {
      await moveLead(admin, id, { status: data.status });
      updated++;
    } else if (data.action === "reject") {
      await moveLead(admin, id, { status: "REJECTED", note: "Bulk reject" });
      updated++;
    }
  }
  await audit(db, admin, "acquisition.bulk", "VendorLead", "batch", { action: data.action, updated });
  return { updated };
}

export async function logClassifiedReply(actor: Actor | null, leadId: string, body: string) {
  const admin = requireAdmin(actor);
  const text = z.string().trim().min(2).max(5000).parse(body);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  const classification = classifyReplyHeuristic(text);

  let nextStatus: LeadStatus | undefined;
  const closed = ["DO_NOT_CONTACT", "REJECTED"].includes(lead.status);
  if (classification === "UNSUBSCRIBE" || classification === "NOT_INTERESTED") {
    if (classification === "UNSUBSCRIBE" && lead.contactEmail) {
      await suppressContact(admin, { channel: "EMAIL", value: lead.contactEmail, reason: "unsubscribe_reply", leadId });
    }
    nextStatus = classification === "UNSUBSCRIBE" ? "DO_NOT_CONTACT" : "REJECTED";
  } else if (closed) {
    nextStatus = undefined;
  } else if (classification === "INTERESTED" || classification === "REQUESTS_MEETING" || classification === "REQUESTS_COMMISSION") {
    nextStatus = "INTERESTED";
  } else if (classification === "SENDS_CATALOG") {
    nextStatus = lead.status === "CONTACTED" ? "REPLIED" : undefined;
  } else if (classification === "WANTS_MORE_INFO" || classification === "CONTACT_LATER" || classification === "UNCLEAR") {
    nextStatus = lead.status === "CONTACTED" || lead.status === "DISCOVERED" ? "REPLIED" : undefined;
  }

  if (lead.status === "DO_NOT_CONTACT") nextStatus = undefined;
  await db.$transaction([
    db.outreachActivity.create({
      data: {
        leadId,
        type: "REPLY_RECEIVED",
        body: text,
        metadata: { classification },
        createdById: admin.userId,
      },
    }),
    db.vendorLead.updateMany({ where: { id: leadId, status: lead.status }, data: {
      followUpAt: null,
      ...(nextStatus ? { status: nextStatus } : {}),
      ...(["UNSUBSCRIBE", "NOT_INTERESTED"].includes(classification) ? { outreachEligible: false } : {}),
    } }),
  ]);

  return { classification, nextStatus: nextStatus ?? lead.status };
}

export { setContactPermission, suppressContact };
