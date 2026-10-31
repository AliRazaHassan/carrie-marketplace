import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Outreach inbox" };

export default async function OutreachInboxPage() {
  await requirePageActor("/admin/acquisition/outreach", "ADMIN");
  const drafts = await db.outreachDraft.findMany({ orderBy: { updatedAt: "desc" }, take: 100, include: { lead: { select: { id: true, businessName: true, contactEmail: true } } } });
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Outreach inbox" description="Human approval required before send. Automated email requires recorded consent." />
      <Card title="Drafts & messages">
        {drafts.length === 0 ? <EmptyState title="No outreach drafts" description="Generate drafts from a lead profile." /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Lead</th><th>Subject</th><th>Status</th><th>Channel</th><th>Updated</th></tr></thead>
            <tbody>{drafts.map((d) => (
              <tr key={d.id}>
                <td><Link href={`/admin/recruitment/${d.lead.id}`} className="hover:underline">{d.lead.businessName}</Link></td>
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
