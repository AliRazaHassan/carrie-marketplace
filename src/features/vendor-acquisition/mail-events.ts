import { z } from "zod";
import { Webhook } from "svix";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { classifyReplyHeuristic, normalizeRecipient } from "./compliance";
import { requireAdmin, type Actor } from "@/lib/auth/actor";

export const deliveryEvents = {
  "email.sent": "ACCEPTED",
  "email.delivery_delayed": "DELAYED",
  "email.delivered": "DELIVERED",
  "email.bounced": "BOUNCED",
  "email.complained": "COMPLAINED",
  "email.failed": "FAILED",
} as const;
type DeliveryEvent = keyof typeof deliveryEvents;
const rank: Record<string, number> = { UNKNOWN: 0, PENDING: 0, ACCEPTED: 1, DELAYED: 2, FAILED: 3, DELIVERED: 4, BOUNCED: 5, COMPLAINED: 6 };

export function nextDeliveryStatus(previous: string, next: string) {
  return (rank[next] ?? -1) >= (rank[previous] ?? 0) ? next : previous;
}

export function emailAddress(input: string): string | null {
  const value = (input.match(/<([^<>]+)>\s*$/)?.[1] ?? input).trim().toLowerCase();
  return z.string().email().safeParse(value).success ? value : null;
}
export function explicitOptOut(text: string) {
  return /(?:^|[.!?\n]\s*)(?:please\s+)?(?:unsubscribe(?:\s+me)?|opt[ -]?out|remove me|stop (?:messaging|emailing|contacting)(?: me)?|do not (?:contact|email)(?: me)?|don.t (?:contact|email)(?: me)?)(?:\s|[.!?]|$)/i.test(text.trim()) ||
    /\b(?:i (?:want|wish|would like) to|please help me) (?:unsubscribe|opt[ -]?out)\b/i.test(text);
}
export function freshReply(text: string) {
  // Quoted original outreach includes opt-out language. Never classify the quote as a new request.
  return text.split(/\r?\n/).filter((line) => !/^\s*>/.test(line)).join("\n")
    .split(/\n(?:On .{0,300}wrote:|[- ]*Original Message[- ]*|From: .+\nSent:)/i)[0].trim().slice(0, 5000);
}

const eventSchema = z.object({
  type: z.string().max(100),
  created_at: z.string().datetime({ offset: true }),
  data: z.object({
    email_id: z.string().min(1).max(200),
    message_id: z.string().max(500).optional(),
    from: z.string().max(500).optional(),
    to: z.array(z.string().max(500)).max(100).default([]),
    tags: z.record(z.string(), z.string()).optional(),
  }).passthrough(),
});
export type MailWebhook = z.infer<typeof eventSchema>;

export function verifyMailWebhook(raw: string, headers: Record<string, string>, secret: string): MailWebhook {
  new Webhook(secret).verify(raw, headers);
  return eventSchema.parse(JSON.parse(raw));
}

// Global channel opt-out. Never suppress a replacement address merely because an older message bounced.
export async function suppressEmailTx(tx: Prisma.TransactionClient, address: string, reason: string, source: string) {
  const value = normalizeRecipient(address, "EMAIL");
  await tx.suppressionRecord.upsert({
    where: { channel_value: { channel: "EMAIL", value } },
    create: { channel: "EMAIL", value, reason, source },
    update: { reason, source },
  });
  await tx.contactPermission.updateMany({ where: { channel: "EMAIL", recipient: value, granted: true }, data: { granted: false, revokedAt: new Date() } });
  await tx.vendorLead.updateMany({ where: { contactEmail: { equals: value, mode: "insensitive" } }, data: { outreachEligible: false, followUpAt: null } });
}

export async function applyDeliveryEvent(eventId: string, event: MailWebhook) {
  if (!Object.hasOwn(deliveryEvents, event.type)) return { result: "ignored_type" };
  const recipients = event.data.to.map(emailAddress);
  if (recipients.length !== 1 || !recipients[0]) return { result: "ignored_recipient" };
  const recipient = recipients[0]!;
  const next = deliveryEvents[event.type as DeliveryEvent];
  const time = new Date(event.created_at);
  return db.$transaction(async tx => {
    const byProvider = await tx.outreachDraft.findFirst({ where: { providerMessageId: event.data.email_id, transport: "RESEND" } });
    const draft = byProvider ?? (event.data.tags?.acquisition_draft
      ? await tx.outreachDraft.findUnique({ where: { id: event.data.tags.acquisition_draft } }) : null);
    if (!draft || draft.transport !== "RESEND" || !draft.sentAt || draft.approvedRecipient !== recipient ||
      (draft.providerMessageId && draft.providerMessageId !== event.data.email_id)) return { result: "unmatched" };
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${draft.leadId}))::text`;
    const current = await tx.outreachDraft.findUniqueOrThrow({ where: { id: draft.id } });
    if (current.providerMessageId && current.providerMessageId !== event.data.email_id) return { result: "unmatched" };
    const inserted = await tx.mailEvent.createMany({ data: [{ id: eventId, draftId: draft.id, type: event.type, occurredAt: time }], skipDuplicates: true });
    if (!inserted.count) return { result: "duplicate" };
    const status = nextDeliveryStatus(current.deliveryStatus, next);
    await tx.outreachDraft.update({ where: { id: draft.id }, data: {
      status: "SENT", providerMessageId: event.data.email_id, messageId: event.data.message_id ?? undefined,
      deliveryStatus: status, deliveryUpdatedAt: status === next && (!current.deliveryUpdatedAt || time >= current.deliveryUpdatedAt || status !== current.deliveryStatus) ? time : undefined,
    } });
    if (["BOUNCED", "COMPLAINED"].includes(next)) {
      await suppressEmailTx(tx, recipient, next === "BOUNCED" ? "provider_bounce" : "provider_complaint", "resend_webhook");
    } else if (next === "FAILED" && status === "FAILED") {
      await tx.vendorLead.updateMany({ where: { id: draft.leadId, contactEmail: { equals: recipient, mode: "insensitive" } }, data: { followUpAt: null } });
    } else if (!["BOUNCED", "COMPLAINED", "FAILED"].includes(status)) {
      await tx.vendorLead.updateMany({ where: { id: draft.leadId, status: { in: ["DISCOVERED", "RESEARCHING", "QUALIFIED", "OUTREACH_ELIGIBLE"] }, contactEmail: { equals: recipient, mode: "insensitive" } }, data: { status: "CONTACTED", followUpAt: new Date(draft.sentAt.getTime() + 7 * 86400000) } });
    }
    await tx.outreachActivity.create({ data: { leadId: draft.leadId, type: "EMAIL_DELIVERY", body: "Email transport: " + next.toLowerCase(), metadata: { draftId: draft.id, event: event.type } } });
    return { result: "recorded", status };
  });
}

const receivedSchema = z.object({
  id: z.string().max(200),
  from: z.string().max(500),
  to: z.array(z.string().max(500)).max(100),
  subject: z.string().max(4000).default(""),
  text: z.string().nullable().optional(),
  headers: z.record(z.string(), z.unknown()).nullable().optional(),
  authentication: z.object({ dmarc: z.string().optional() }).nullable().optional(),
  created_at: z.string().optional(),
});
export type ReceivedMail = z.infer<typeof receivedSchema>;

function referencedIds(headers: ReceivedMail["headers"]): string[] {
  const result: string[] = [];
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (/^(in-reply-to|references)$/i.test(name) && typeof value === "string") result.push(...(value.match(/<[^<>\s]+>/g) ?? []));
  }
  return [...new Set(result)].slice(0, 30);
}

export async function recordInboundMail(data: ReceivedMail, address: string, receivedAt: Date) {
  const sender = emailAddress(data.from);
  if (!sender || !emailAddress(address) || !data.to.some(to => emailAddress(to) === emailAddress(address))) return { result: "ignored_recipient" };
  const authenticated = data.authentication?.dmarc === "pass";
  const body = freshReply(data.text ?? "") || "(No plain-text body; review the original in the mail provider.)";
  const references = referencedIds(data.headers);
  return db.$transaction(async tx => {
    const possible = authenticated && references.length ? await tx.outreachDraft.findMany({
      where: { messageId: { in: references }, approvedRecipient: sender, status: "SENT" },
      select: { leadId: true }, distinct: ["leadId"], take: 2,
    }) : [];
    const leadId = possible.length === 1 ? possible[0].leadId : undefined;
    const written = await tx.inboundMessage.createMany({ data: [{
      providerEmailId: data.id, fromEmail: sender, subject: data.subject.slice(0, 300),
      body, authenticated, leadId, matchedBy: leadId ? "AUTHENTICATED_THREAD" : undefined,
      classification: classifyReplyHeuristic(body), receivedAt,
    }], skipDuplicates: true });
    if (!written.count) return { result: "duplicate" };
    if (leadId) {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}))::text`;
      // Any verified reply stops follow-ups. Interest / disinterest is decided by a reviewer, not AI.
      await tx.vendorLead.updateMany({ where: { id: leadId, contactEmail: { equals: sender, mode: "insensitive" } }, data: { followUpAt: null } });
      await tx.vendorLead.updateMany({ where: { id: leadId, status: "CONTACTED", contactEmail: { equals: sender, mode: "insensitive" } }, data: { status: "REPLIED" } });
      await tx.outreachActivity.create({ data: { leadId, type: "REPLY_RECEIVED", body: "Authenticated reply received. Review in Outreach inbox.", metadata: { providerEmailId: data.id } } });
      if (explicitOptOut(body)) await suppressEmailTx(tx, sender, "inbound_opt_out", "resend_inbound");
    }
    return { result: "recorded", matched: !!leadId };
  });
}

export async function fetchReceivedMail(id: string): Promise<ReceivedMail> {
  const key = process.env.RESEND_RECEIVING_API_KEY || process.env.RESEND_API_KEY;
  if (!key) throw new AppError("INTEGRATION_UNAVAILABLE", "Receiving API key not configured");
  const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}?html_format=cid`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!res.ok || !res.body) throw new AppError("INTEGRATION_UNAVAILABLE", "Unable to retrieve inbound email");
  const reader = res.body.getReader(); const decoder = new TextDecoder(); let bytes = 0; let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2_000_000) throw new AppError("BAD_REQUEST", "Inbound email is too large; review it in the provider");
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  const parsed = receivedSchema.parse(JSON.parse(text));
  if (parsed.id !== id) throw new AppError("CONFLICT", "Provider returned an unexpected email ID");
  return parsed;
}

export const reviewMessageSchema = z.object({
  action: z.enum(["acknowledge", "interested", "not_interested", "opt_out", "dismiss"]),
  leadId: z.string().trim().max(150).optional(),
  evidence: z.string().trim().min(10).max(500).optional(),
});

export async function reviewInboxMessage(actor: Actor | null, id: string, input: z.infer<typeof reviewMessageSchema>) {
  const admin = requireAdmin(actor);
  const data = reviewMessageSchema.parse(input);
  return db.$transaction(async tx => {
    const msg = await tx.inboundMessage.findUnique({ where: { id } });
    if (!msg) throw new AppError("NOT_FOUND", "Inbox message not found");
    if (msg.reviewStatus !== "PENDING") throw new AppError("CONFLICT", "Message has already been reviewed");
    const leadId = msg.leadId ?? data.leadId;
    if (msg.leadId && data.leadId && msg.leadId !== data.leadId) throw new AppError("CONFLICT", "Already linked to another lead");
    if (data.action !== "dismiss" && !leadId) throw new AppError("VALIDATION_FAILED", "Select the verified lead, or dismiss this message");
    if (data.action !== "dismiss" && !msg.leadId) {
      if (!data.evidence) throw new AppError("VALIDATION_FAILED", "Document how you verified the sender and lead match");
      const lead = await tx.vendorLead.findUnique({ where: { id: leadId } });
      if (!lead || emailAddress(lead.contactEmail ?? "") !== msg.fromEmail) throw new AppError("CONFLICT", "Sender does not match the selected lead's current contact");
    }
    const claim = await tx.inboundMessage.updateMany({ where: { id, reviewStatus: "PENDING" }, data: {
      leadId: data.action === "dismiss" ? msg.leadId : leadId, matchedBy: !msg.leadId && data.action !== "dismiss" ? "MANUAL_REVIEW" : undefined,
      reviewStatus: data.action === "dismiss" ? "DISMISSED" : "PROCESSED", reviewedAt: new Date(), reviewedById: admin.userId,
    } });
    if (!claim.count) throw new AppError("CONFLICT", "Message was already reviewed");
    if (leadId && data.action !== "dismiss") {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${leadId}))::text`;
      await tx.vendorLead.updateMany({ where: { id: leadId, contactEmail: { equals: msg.fromEmail, mode: "insensitive" } }, data: { followUpAt: null } });
      if (data.action === "opt_out") await suppressEmailTx(tx, msg.fromEmail, "reviewed_opt_out", "admin_inbox");
      else if (data.action === "interested") await tx.vendorLead.updateMany({ where: { id: leadId, status: { in: ["CONTACTED", "REPLIED"] }, contactEmail: { equals: msg.fromEmail, mode: "insensitive" } }, data: { status: "INTERESTED" } });
      else if (data.action === "not_interested") await tx.vendorLead.updateMany({ where: { id: leadId, status: { in: ["CONTACTED", "REPLIED", "INTERESTED"] }, contactEmail: { equals: msg.fromEmail, mode: "insensitive" } }, data: { status: "REJECTED", outreachEligible: false } });
      else await tx.vendorLead.updateMany({ where: { id: leadId, status: "CONTACTED" }, data: { status: "REPLIED" } });
      await tx.outreachActivity.create({ data: { leadId, type: msg.leadId ? "REPLY_REVIEWED" : "REPLY_RECEIVED", body: "Inbox review: " + data.action.replace(/_/g, " "), createdById: admin.userId, metadata: { inboxMessageId: id, evidence: data.evidence ?? null } } });
    }
    return { ok: true };
  });
}
