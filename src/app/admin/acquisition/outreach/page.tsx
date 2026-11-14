import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Card, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { dateFmt } from "@/lib/page-data";
import { env } from "@/lib/env";
import { Mail, ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Outreach inbox" };

export default async function OutreachInboxPage() {
  await requirePageActor("/admin/acquisition/outreach", "ADMIN");
  const drafts = await db.outreachDraft.findMany({ orderBy: { updatedAt: "desc" }, take: 100, include: { lead: { select: { id: true, businessName: true, contactEmail: true } } } });
  const e = env();
  const emailReady = e.EMAIL_PROVIDER === "resend" && !!e.RESEND_API_KEY;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Messages & drafts" description="Create personalized invitations, approve the wording, and track what has been sent. No message is sent without permission." />
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">Step 3 of 4 · Contact</span><Link href="/admin/acquisition/onboarding" className="inline-flex items-center gap-2 text-sm font-semibold text-[#27456b] hover:underline">Next: Onboarding <ArrowRight size={15}/></Link></div>
      {!emailReady && (
        <Notice tone="neutral" title="Log mode — email is not delivered externally">
          Drafts and approvals still work. Approved sends are written to server logs until Resend is configured
          (<code className="mx-1 text-xs">EMAIL_PROVIDER=resend</code> + <code className="text-xs">RESEND_API_KEY</code>).
        </Notice>
      )}
      <Card title={<span className="flex items-center gap-2"><Mail size={19}/> Drafts & messages ({drafts.length})</span>}>
        {drafts.length === 0 ? <EmptyState title="No messages drafted yet" description="Open any vendor from your pipeline to create a personalized invitation. The draft is reviewed before sending." action={<Link className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white" href="/admin/acquisition/pipeline">Review vendors <ArrowRight size={15}/></Link>} /> : (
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
