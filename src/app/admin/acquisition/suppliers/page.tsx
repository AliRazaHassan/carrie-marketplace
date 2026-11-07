import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listSupplierPartnerships } from "@/features/vendor-acquisition/partnerships";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Supplier partnerships" };

export default async function SuppliersPage() {
  const actor = await requirePageActor("/admin/acquisition/suppliers", "ADMIN");
  const rows = await listSupplierPartnerships(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Supplier partnerships" description="Model B: managed catalog / supplier-fulfilled. Supplier payout ≠ marketplace commission." />
      <Card title="Upsert partnership">
        <JsonForm url="/api/admin/acquisition/suppliers" columns={2} fields={[
          { name: "leadId", label: "Lead ID", required: true },
          { name: "minimumMarginBps", label: "Minimum margin (bps)", kind: "int", nullable: true },
          { name: "orderAcceptHours", label: "Order accept hours", kind: "int", nullable: true },
          { name: "handlingTimeHours", label: "Handling time hours", kind: "int", nullable: true },
          { name: "inventoryUpdateHours", label: "Inventory update hours", kind: "int", nullable: true },
          { name: "shippingCostPolicy", label: "Shipping cost policy", kind: "textarea", wide: true },
          { name: "returnPolicy", label: "Return policy", kind: "textarea", wide: true },
          { name: "cancellationPolicy", label: "Cancellation policy", kind: "textarea", wide: true },
          { name: "damageResponsibility", label: "Damage responsibility", kind: "textarea", wide: true },
          { name: "refundAllocation", label: "Refund allocation", kind: "textarea", wide: true },
          { name: "outOfStockPolicy", label: "Out-of-stock policy", kind: "textarea", wide: true },
          { name: "contractAccepted", label: "Contract accepted", kind: "checkbox" },
          { name: "status", label: "Status", kind: "select", options: ["DRAFT","PENDING_SIGNATURE","ACTIVE","SUSPENDED"].map((s)=>({value:s,label:s})) },
        ]} submitLabel="Save partnership" success="Saved" />
      </Card>
      <Card title="Partnerships">
        {rows.length === 0 ? <EmptyState title="None yet" description="" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Lead</th><th>Status</th><th>Min margin bps</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/admin/recruitment/${r.leadId}`} className="hover:underline">{r.lead.businessName}</Link></td>
                <td><StatusBadge status={r.status} /></td>
                <td>{r.minimumMarginBps ?? "—"}</td>
                <td className="text-muted">{dateFmt(r.updatedAt)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
