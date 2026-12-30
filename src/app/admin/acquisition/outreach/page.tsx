import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Card, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { dateFmt } from "@/lib/page-data";
import { emailOutreachReady } from "@/lib/email";
import { Mail, ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Outreach inbox" };

export default async function OutreachInboxPage() {
  await requirePageActor("/admin/acquisition/outreach", "ADMIN");
  const drafts = await db.outreachDraft.findMany({ orderBy: { updatedAt: "desc" }, take: 100, include: { lead: { select: { id: true, businessName: true, contactEmail: true } } } });
  const emailReady = emailOutreachReady();
  const due = await db.vendorLead.findMany({ where: { followUpAt: { lte: new Date() }, status: "CONTACTED" }, orderBy: { followUpAt: "asc" }, take: 50, select: { id: true, businessName: true, followUpAt: true } });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Messages & drafts" description="Create personalized invitations, approve the wording, and track what has been sent. No message is sent without permission." />
      <div className="flex items-center justify-between glass-panel px-5 py-4"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">Outreach workspace · approval required</span><Link href="/admin/acquisition/onboarding" className="inline-flex items-center gap-2 text-sm font-semibold text-[#27456b] hover:underline">Next: Onboarding <ArrowRight size={15}/></Link></div>
      {!emailReady && (
        <Notice tone="neutral" title="Log mode — email is not delivered externally">
          Drafts and approvals still work. External sending is blocked until a transport is configured, a controlled mailbox test is verified, and outreach is enabled
          Configure Resend or SMTP in Settings.
        </Notice>
      )}
      <Card title={`Due follow-ups (${due.length})`}>
        <p className="text-sm text-muted">Scheduled runs prepare eligible follow-up drafts for review, never send them automatically.</p>
        {due.map(l => <div key={l.id} className="mt-2 text-sm"><Link href={`/admin/leads/${l.id}`} className="underline">{l.businessName}</Link> · {l.followUpAt ? dateFmt(l.followUpAt) : "—"}</div>)}
        {!due.length && <p className="mt-2 text-sm">No follow-ups due.</p>}
      </Card>
      <Card title={<span className="flex items-center gap-2"><Mail size={19}/> Drafts & messages ({drafts.length})</span>}>
        {drafts.length === 0 ? <EmptyState title="No messages drafted yet" description="Open any vendor from your pipeline to create a personalized invitation. The draft is reviewed before sending." action={<Link className="inline-flex items-center gap-2 glass-button px-4 py-2.5 text-sm font-semibold text-white" href="/admin/acquisition/pipeline">Review vendors <ArrowRight size={15}/></Link>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Lead</th><th>Subject</th><th>Status</th><th>Channel</th><th>Updated</th></tr></thead>
            <tbody>{drafts.map((d) => (
              <tr key={d.id}>
                <td><Link href={`/admin/leads/${d.lead.id}`} className="hover:underline">{d.lead.businessName}</Link></td>
                <td>{d.subject}</td>
                <td><StatusBadge status={d.status} /></td>
                <td>{d.channel}</td>
                <td className="text-muted">{dateFmt(d.updatedAt)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
