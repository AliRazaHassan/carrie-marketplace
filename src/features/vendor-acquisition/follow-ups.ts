import { db } from "@/lib/db";
import { isSuppressed, permissionMatches, recipientFor } from "./compliance";

const delayMs = 7 * 86_400_000;

/** Only prepares one reviewed follow-up. No transport is called from cron. */
export async function prepareDueFollowUps(now = new Date(), limit = 25) {
  const due = await db.vendorLead.findMany({
    where: { status: "CONTACTED", followUpAt: { lte: now } },
    orderBy: { followUpAt: "asc" },
    take: Math.min(limit, 100),
  });
  let drafted = 0;
  let skipped = 0;
  for (const lead of due) {
    const recipient = recipientFor(lead, "EMAIL");
    if (!recipient || await isSuppressed("EMAIL", recipient)) { await db.vendorLead.updateMany({ where: { id: lead.id, updatedAt: lead.updatedAt }, data: { followUpAt: null } }); skipped++; continue; }
    const created = await db.$transaction(async tx => {
      const claimed = await tx.vendorLead.updateMany({
        where: { id: lead.id, status: "CONTACTED", followUpAt: lead.followUpAt, updatedAt: lead.updatedAt },
        data: { followUpAt: null },
      });
      if (!claimed.count) return false;
      const permission = await tx.contactPermission.findUnique({ where: { leadId_channel: { leadId: lead.id, channel: "EMAIL" } } });
      if (!permissionMatches(permission, recipient)) return false;
      const [messages, reply, pending] = await Promise.all([
        tx.outreachDraft.findMany({ where: { leadId: lead.id, channel: "EMAIL", status: "SENT" }, orderBy: { sentAt: "desc" }, take: 2 }),
        tx.outreachActivity.findFirst({ where: { leadId: lead.id, type: "REPLY_RECEIVED" } }),
        tx.outreachDraft.findFirst({ where: { leadId: lead.id, channel: "EMAIL", OR: [{ status: { in: ["APPROVED", "DRAFT"] } }, { generatedBy: "FOLLOW_UP" }] } }),
      ]);
      if (messages.length !== 1 || reply || pending || !messages[0].sentAt || messages[0].approvedRecipient !== recipient) return false;
      if (!["DELIVERED", "MANUAL_RECORDED"].includes(messages[0].deliveryStatus)) {
        // Never assume acceptance is delivery. Revisit delayed/unverified messages later without creating drafts.
        if (!["BOUNCED", "COMPLAINED", "FAILED"].includes(messages[0].deliveryStatus)) await tx.vendorLead.update({ where: { id: lead.id }, data: { followUpAt: new Date(now.getTime() + 86400000) } });
        return false;
      }
      if (now.getTime() - messages[0].sentAt.getTime() < delayMs) {
        await tx.vendorLead.update({ where: { id: lead.id }, data: { followUpAt: new Date(messages[0].sentAt.getTime() + delayMs) } });
        return false;
      }
      await tx.outreachDraft.create({ data: {
        leadId: lead.id, channel: "EMAIL", generatedBy: "FOLLOW_UP",
        subject: "Following up on Abundance Exchange",
        body: `Hi ${lead.businessName} team,\n\nI wanted to follow up on our previous invitation to explore selling on Abundance Exchange. If you would like to learn about registration, please visit https://abundancexchange.com/sell or reply with your questions.\n\nAbundance Exchange vendor relations team\n\nIf you prefer not to receive further messages, please reply to opt out.`,
      } });
      await tx.outreachActivity.create({ data: { leadId: lead.id, type: "DRAFTED", body: "Scheduled follow-up prepared — human review required; no email sent" } });
      return true;
    });
    if (created) drafted++; else skipped++;
  }
  return { due: due.length, drafted, skipped };
}
