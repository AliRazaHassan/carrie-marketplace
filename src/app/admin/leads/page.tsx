import type { Metadata } from "next";
import Link from "next/link";
import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { searchDiscoveryStatus } from "@/features/vendor-recruitment/service";
import { Card, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ResearchForm } from "@/components/client/research-form";
import { ManualLeadForm } from "@/components/client/manual-lead-form";

export const metadata: Metadata = { title: "Vendor recruitment" };
const STATUSES: LeadStatus[] = ["DISCOVERED", "QUALIFIED", "OUTREACH_ELIGIBLE", "CONTACTED", "REPLIED", "INTERESTED", "ONBOARDING", "ACTIVE", "REJECTED", "DO_NOT_CONTACT"];

export default async function AdminRecruitment({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === first(sp.status));
  const due = first(sp.due) === "1";
  const tasks = first(sp.tasks) === "1";
  const dueTasks = tasks ? await db.leadTask.findMany({where:{ completedAt:null,dueAt:{lte:new Date()},lead:{status:{notIn:["DO_NOT_CONTACT","REJECTED"]}}},orderBy:{dueAt:"asc"},take:100,include:{lead:{select:{businessName:true}}}}) : [];
  const where: Prisma.VendorLeadWhereInput = { ...(status ? { status } : {}), ...(due ? { followUpAt: { lte: new Date() }, status: { in: ["CONTACTED", "REPLIED", "QUALIFIED"] } } : {}) };
  const leads = await db.vendorLead.findMany({ where, orderBy: [{ score: "desc" }, { createdAt: "desc" }], take: 100 });
  const discovery = searchDiscoveryStatus();
  return (
    <div className="space-y-6">
      <PageHeader title="Vendor recruitment" description="Find and invite independent sellers. Every lead shows where its data came from; outreach is only sent after you approve it, one message at a time." />
      {!discovery.available && <Notice tone="neutral" title="Automatic web discovery is not connected">{discovery.reason}</Notice>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Research websites"><ResearchForm /></Card>
        <Card title="Add a lead manually">
          <ManualLeadForm />
        </Card>
      </div>
      {tasks && <Card title="Due lead tasks">{dueTasks.length ? <ul className="space-y-2">{dueTasks.map(t=><li key={t.id} className="rounded-lg border p-3"><Link href={`/admin/leads/${t.leadId}`} className="font-semibold hover:underline">{t.lead.businessName} · {t.title}</Link><div className="text-xs text-muted">{t.dueAt && dateFmt(t.dueAt)}</div>{t.body && <p className="mt-1 text-sm">{t.body}</p>}</li>)}</ul> : <EmptyState title="No pending due tasks"/>}</Card>}
      <Card title={`Leads${status ? ` · ${status.toLowerCase()}` : ""}${due ? " · follow-ups due" : ""}`}>
        <nav className="mb-4 flex gap-1 overflow-x-auto">
          <Link href="/admin/leads" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${!status && !due ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>All</Link>
          <Link href="/admin/leads?due=1" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${due ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>Follow-ups due</Link>
          {STATUSES.map((s) => <Link key={s} href={`/admin/leads?status=${s}`} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${status === s ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>{s.toLowerCase()}</Link>)}
        </nav>
        {leads.length === 0 ? <EmptyState title="No leads yet" description="Research a few shop websites above to get started." /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Business</th><th>Score</th><th>Status</th><th>Contact</th><th>Follow-up</th></tr></thead>
            <tbody>{leads.map((l) => (
              <tr key={l.id} data-testid="lead-row">
                <td><Link href={`/admin/leads/${l.id}`} className="font-medium hover:underline">{l.businessName}</Link><div className="text-xs text-muted">{l.domain ?? l.sourceType.toLowerCase()}{l.category ? ` · ${l.category}` : ""}</div></td>
                <td><span className={`font-semibold ${l.score >= 70 ? "text-ok-700" : l.score >= 45 ? "text-accent-600" : "text-muted"}`}>{l.score}</span>/100</td>
                <td><StatusBadge status={l.status} /></td>
                <td className="text-muted">{l.contactEmail ?? (l.contactPageUrl ? "contact page" : "—")}</td>
                <td className="text-muted">{l.followUpAt ? dateFmt(l.followUpAt) : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
