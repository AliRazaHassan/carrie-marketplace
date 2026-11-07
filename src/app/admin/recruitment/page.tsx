import type { Metadata } from "next";
import Link from "next/link";
import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { searchDiscoveryStatus } from "@/features/vendor-recruitment/service";
import { Card, EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ResearchForm } from "@/components/client/research-form";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Vendor recruitment" };
const STATUSES: LeadStatus[] = ["DISCOVERED", "QUALIFIED", "OUTREACH_ELIGIBLE", "CONTACTED", "REPLIED", "INTERESTED", "ONBOARDING", "ACTIVE", "REJECTED", "DO_NOT_CONTACT"];

export default async function AdminRecruitment({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === first(sp.status));
  const due = first(sp.due) === "1";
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
          <JsonForm url="/api/admin/leads" resetOnSuccess redirectField="lead" redirectPrefix="/admin/recruitment/" columns={2} fields={[
            { name: "businessName", label: "Business name", required: true },
            { name: "sourceUrl", label: "Where you found them (URL)", kind: "url", required: true },
            { name: "websiteUrl", label: "Website", kind: "url" },
            { name: "contactEmail", label: "Public contact email", kind: "email", hint: "Only use an address published by the business" },
            { name: "category", label: "Category" },
            { name: "location", label: "Location" },
            { name: "description", label: "Description", kind: "textarea", wide: true },
          ]} submitLabel="Add lead" success="Lead added" />
        </Card>
      </div>
      <Card title={`Leads${status ? ` · ${status.toLowerCase()}` : ""}${due ? " · follow-ups due" : ""}`}>
        <nav className="mb-4 flex gap-1 overflow-x-auto">
          <Link href="/admin/recruitment" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${!status && !due ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>All</Link>
          <Link href="/admin/recruitment?due=1" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${due ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>Follow-ups due</Link>
          {STATUSES.map((s) => <Link key={s} href={`/admin/recruitment?status=${s}`} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${status === s ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>{s.toLowerCase()}</Link>)}
        </nav>
        {leads.length === 0 ? <EmptyState title="No leads yet" description="Research a few shop websites above to get started." /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Business</th><th>Score</th><th>Status</th><th>Contact</th><th>Follow-up</th></tr></thead>
            <tbody>{leads.map((l) => (
              <tr key={l.id} data-testid="lead-row">
                <td><Link href={`/admin/recruitment/${l.id}`} className="font-medium hover:underline">{l.businessName}</Link><div className="text-xs text-muted">{l.domain ?? l.sourceType.toLowerCase()}{l.category ? ` · ${l.category}` : ""}</div></td>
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
