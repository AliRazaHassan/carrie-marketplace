import type { ConsentChannel, VendorLead } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";

export const REPLY_CLASSES = [
  "INTERESTED",
  "WANTS_MORE_INFO",
  "REQUESTS_MEETING",
  "REQUESTS_COMMISSION",
  "SENDS_CATALOG",
  "NOT_INTERESTED",
  "CONTACT_LATER",
  "UNSUBSCRIBE",
  "UNCLEAR",
] as const;

export type ReplyClass = (typeof REPLY_CLASSES)[number];

const quietHoursDefault = { startHourUtc: 22, endHourUtc: 8 };

export function isQuietHours(now = new Date(), cfg = quietHoursDefault): boolean {
  const h = now.getUTCHours();
  if (cfg.startHourUtc > cfg.endHourUtc) return h >= cfg.startHourUtc || h < cfg.endHourUtc;
  return h >= cfg.startHourUtc && h < cfg.endHourUtc;
}

export function normalizeRecipient(value: string, channel: ConsentChannel): string {
  return channel === "EMAIL" ? value.trim().toLowerCase() : value.trim().replace(/[\s().-]/g, "");
}

export function recipientFor(lead: Pick<VendorLead, "contactEmail" | "phone">, channel: ConsentChannel): string | null {
  const value = channel === "EMAIL" ? lead.contactEmail : ["PHONE", "WHATSAPP", "SMS"].includes(channel) ? lead.phone : null;
  return value ? normalizeRecipient(value, channel) : null;
}

export function permissionMatches(perm: { granted: boolean; recipient: string | null; evidenceNote?: string | null } | null, recipient: string | null) {
  return !!(recipient && perm?.granted && perm.recipient === recipient && perm.evidenceNote?.trim());
}

export async function isSuppressed(channel: ConsentChannel, value: string | null | undefined): Promise<boolean> {
  if (!value) return false;
  const normalized = normalizeRecipient(value, channel);
  const row = await db.suppressionRecord.findUnique({ where: { channel_value: { channel, value: normalized } } });
  return !!row;
}

export async function getChannelPermission(leadId: string, channel: ConsentChannel) {
  return db.contactPermission.findUnique({ where: { leadId_channel: { leadId, channel } } });
}

/**
 * Channel-specific outreach eligibility. Public phone numbers do NOT imply WhatsApp/SMS consent.
 */
export async function assertOutreachAllowed(lead: VendorLead, channel: ConsentChannel = "EMAIL") {
  if (lead.status === "DO_NOT_CONTACT" || lead.status === "REJECTED") {
    throw new AppError("FORBIDDEN", "This lead is marked do-not-contact or rejected");
  }
  if (channel === "EMAIL") {
    if (!lead.contactEmail) throw new AppError("VALIDATION_FAILED", "Lead has no contact email");
    if (await isSuppressed("EMAIL", lead.contactEmail)) throw new AppError("FORBIDDEN", "Email address is on the suppression list");
    const perm = await getChannelPermission(lead.id, "EMAIL");
    if (!permissionMatches(perm, recipientFor(lead, channel))) {
      throw new AppError(
        "FORBIDDEN",
        "Email outreach requires recorded consent (inbound apply, explicit opt-in, or documented prior business relationship). Record permission before sending.",
      );
    }
  } else if (channel === "WHATSAPP" || channel === "SMS") {
    if (!lead.phone) throw new AppError("VALIDATION_FAILED", "Lead has no phone number");
    if (await isSuppressed(channel, lead.phone)) throw new AppError("FORBIDDEN", "Phone is on the suppression list");
    const perm = await getChannelPermission(lead.id, channel);
    if (!permissionMatches(perm, recipientFor(lead, channel))) {
      throw new AppError("FORBIDDEN", `${channel} messaging requires explicit opt-in. A public phone listing is not consent.`);
    }
    if (!process.env.WHATSAPP_ACCESS_TOKEN && channel === "WHATSAPP") {
      throw new AppError("INTEGRATION_UNAVAILABLE", "WhatsApp Business credentials are not configured");
    }
  } else if (channel === "PHONE") {
    // Manual call tasks are allowed as tasks; automated dialing is not implemented.
    return;
  }
  if (process.env.NODE_ENV !== "test" && isQuietHours()) {
    throw new AppError("FORBIDDEN", "Quiet hours are in effect (22:00–08:00 UTC). Schedule outreach for later.");
  }

  // Frequency: max one automated unanswered follow-up by default.
  const sent = await db.outreachDraft.count({ where: { leadId: lead.id, status: "SENT", channel } });
  const replies = await db.outreachActivity.count({ where: { leadId: lead.id, type: "REPLY_RECEIVED" } });
  if (sent >= 1 && replies === 0) {
    const followUps = await db.outreachDraft.count({ where: { leadId: lead.id, status: "SENT", channel, generatedBy: { contains: "FOLLOW" } } });
    if (followUps >= 1 || sent >= 2) {
      throw new AppError("FORBIDDEN", "Maximum unanswered automated follow-ups reached for this channel");
    }
  }
}

export const permissionSchema = z.object({
  channel: z.enum(["EMAIL", "WHATSAPP", "PHONE", "SMS", "OTHER"]),
  granted: z.boolean(),
  source: z.string().trim().min(2).max(200),
  evidenceNote: z.string().trim().max(1000).optional(),
  recipient: z.string().trim().min(3).max(200).optional(),
});

export async function setContactPermission(actor: Actor | null, leadId: string, input: z.infer<typeof permissionSchema>) {
  const admin = requireAdmin(actor);
  const data = permissionSchema.parse(input);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");
  const recipient = recipientFor(lead, data.channel);
  if (data.granted) {
    if (!recipient || !data.recipient || normalizeRecipient(data.recipient, data.channel) !== recipient)
      throw new AppError("VALIDATION_FAILED", "Confirm the exact current recipient");
    if (!data.evidenceNote || data.evidenceNote.length < 15)
      throw new AppError("VALIDATION_FAILED", "Describe the actual permission evidence (at least 15 characters)");
    if (["DO_NOT_CONTACT", "REJECTED"].includes(lead.status) || await isSuppressed(data.channel, recipient))
      throw new AppError("FORBIDDEN", "This contact is suppressed or closed");
  }
  const row = await db.contactPermission.upsert({
    where: { leadId_channel: { leadId, channel: data.channel } },
    create: {
      leadId,
      channel: data.channel,
      granted: data.granted,
      source: data.source,
      evidenceNote: data.evidenceNote,
      recipient,
      grantedAt: data.granted ? new Date() : null,
      revokedAt: data.granted ? null : new Date(),
    },
    update: {
      granted: data.granted,
      source: data.source,
      evidenceNote: data.evidenceNote,
      recipient,
      grantedAt: data.granted ? new Date() : undefined,
      revokedAt: data.granted ? null : new Date(),
    },
  });
  // Recompute from active channel permissions; a revoked sole permission
  // must not leave the lead incorrectly labeled outreach-eligible.
  const activePermissions = (await db.contactPermission.findMany({ where: { leadId, granted: true } })).filter(p => permissionMatches(p, recipientFor(lead, p.channel))).length;
  await db.vendorLead.update({
    where: { id: leadId },
    data: { outreachEligible: activePermissions > 0 && lead.status !== "DO_NOT_CONTACT" && lead.status !== "REJECTED" },
  });
  await db.outreachActivity.create({
    data: {
      leadId,
      type: data.granted ? "CONSENT_GRANTED" : "CONSENT_REVOKED",
      body: `${data.channel} permission ${data.granted ? "granted" : "revoked"} (${data.source})`,
      createdById: admin.userId,
    },
  });
  await audit(db, admin, "acquisition.consent", "ContactPermission", row.id, data);
  return row;
}

export async function suppressContact(
  actor: Actor | null,
  input: { channel: ConsentChannel; value: string; reason: string; leadId?: string },
) {
  const admin = requireAdmin(actor);
  const value = normalizeRecipient(input.value, input.channel);
  const row = await db.suppressionRecord.upsert({
    where: { channel_value: { channel: input.channel, value } },
    create: { channel: input.channel, value, reason: input.reason, source: "admin", leadId: input.leadId },
    update: { reason: input.reason, leadId: input.leadId },
  });
  if (input.leadId) {
    await db.vendorLead.update({ where: { id: input.leadId }, data: { status: "DO_NOT_CONTACT", outreachEligible: false, followUpAt: null } });
    await db.outreachActivity.create({
      data: { leadId: input.leadId, type: "SUPPRESSED", body: `${input.channel} suppressed: ${input.reason}`, createdById: admin.userId },
    });
  }
  await audit(db, admin, "acquisition.suppress", "SuppressionRecord", row.id, { channel: input.channel });
  return row;
}

export function classifyReplyHeuristic(text: string): ReplyClass {
  const t = text.toLowerCase();
  if (/(unsubscribe|opt[ -]?out|remove me|stop (messaging|emailing|contacting)|do not (contact|email)|don.t (contact|email))/.test(t)) return "UNSUBSCRIBE";
  if (/(not interested|no thanks|pass for now)/.test(t)) return "NOT_INTERESTED";
  if (/\b(do not|don.t|not|never|can.t|cannot|won.t|no)\b/.test(t)) return "UNCLEAR";
  if (/(attached|sending|here is|here.s|enclosed)\b[\s\S]*(catalog|price list|wholesale list|product sheet)/.test(t)) return "SENDS_CATALOG";
  if (/(commission|fee|take rate|margin)/.test(t)) return "REQUESTS_COMMISSION";
  if (/(meet|call|schedule|calendar|zoom)/.test(t)) return "REQUESTS_MEETING";
  if (/(more (info|details|information)|tell me more|how does it work)/.test(t)) return "WANTS_MORE_INFO";
  if (/(later|next month|busy|follow up)/.test(t)) return "CONTACT_LATER";
  if (/(interested|yes|sounds good|count me in|let.?s do)/.test(t)) return "INTERESTED";
  return "UNCLEAR";
}
