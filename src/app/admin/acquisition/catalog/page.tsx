import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listCatalogImports } from "@/features/vendor-acquisition/catalog";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Catalog imports" };

export default async function CatalogImportsPage() {
  const actor = await requirePageActor("/admin/acquisition/catalog", "ADMIN");
  const imports = await listCatalogImports(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Catalog imports" description="CSV intake with review gates. XLSX/PDF parsers are scaffolded (Partial). Permission required." />
      <Card title="Upload CSV">
        <JsonForm url="/api/admin/acquisition/catalog" fields={[
          { name: "leadId", label: "Lead ID (optional)" },
          { name: "fileName", label: "File name", placeholder: "catalog.csv" },
          { name: "csvText", label: "CSV contents", kind: "textarea", required: true, wide: true },
          { name: "permissionGranted", label: "Seller/supplier permitted use of this content", kind: "checkbox", required: true },
        ]} extra={{ sourceFormat: "CSV" }} submitLabel="Parse CSV" success="Import created for review" columns={2} />
      </Card>
      <Card title="Imports">
        {imports.length === 0 ? <EmptyState title="No imports" description="Upload a supplier CSV to begin." /> : (
          <ul className="space-y-3">
            {imports.map((imp) => (
              <li key={imp.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{imp.fileName ?? imp.id}</div>
                    <div className="text-xs text-muted">{imp.sourceFormat} · {imp.rawRowCount} rows · {dateFmt(imp.createdAt, true)}</div>
                  </div>
                  <StatusBadge status={imp.status} />
                </div>
                {imp.status === "NEEDS_REVIEW" && (
                  <div className="mt-2 flex gap-2">
                    <ActionButton url={`/api/admin/acquisition/catalog/${imp.id}`} body={{ action: "approve" }} variant="primary" success="Approved">Approve</ActionButton>
                    <ActionButton url={`/api/admin/acquisition/catalog/${imp.id}`} body={{ action: "reject", note: "Rejected in review" }} variant="danger" success="Rejected">Reject</ActionButton>
                  </div>
                )}
                {imp.error && <p className="mt-2 text-xs text-danger-600">{imp.error}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
