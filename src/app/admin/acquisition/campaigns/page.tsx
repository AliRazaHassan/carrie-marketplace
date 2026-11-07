import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { ensureFoundingCampaign, listCampaigns } from "@/features/vendor-acquisition/campaigns";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const actor = await requirePageActor("/admin/acquisition/campaigns", "ADMIN");
  await ensureFoundingCampaign(actor);
  const campaigns = await listCampaigns(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Recruitment campaigns" description="Incentive terms stay draft until commercial approval. Do not publish unapproved promises." />
      <Card title="Create campaign">
        <JsonForm url="/api/admin/acquisition/campaigns" fields={[{ name: "name", label: "Campaign name", required: true }]} submitLabel="Create" success="Campaign created" />
      </Card>
      <Card title="Campaigns">
        {campaigns.length === 0 ? <EmptyState title="No campaigns" description="" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Name</th><th>Status</th><th>Commercial</th><th>Leads</th><th>Apps</th><th>Updated</th></tr></thead>
            <tbody>{campaigns.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/admin/acquisition/campaigns/${c.id}`} className="font-medium hover:underline">{c.name}</Link><div className="text-xs text-muted">{c.slug}</div></td>
                <td><StatusBadge status={c.status} /></td>
                <td>{c.commercialApproved ? "Approved" : "Pending"}</td>
                <td>{c._count.leads}</td>
                <td>{c._count.applications}</td>
                <td className="text-muted">{dateFmt(c.updatedAt)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
