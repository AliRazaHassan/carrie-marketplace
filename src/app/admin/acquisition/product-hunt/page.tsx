import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { Card, Notice, PageHeader } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Product-first hunt" };

export default async function ProductHuntPage() {
  await requirePageActor("/admin/acquisition/product-hunt", "ADMIN");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Find suppliers for products" description="Ranks existing leads and catalog rows. Search popularity is never treated as verified sales." />
      <Notice tone="neutral">Validated supplier offers are separated from estimates in API responses.</Notice>
      <Card title="Hunt criteria">
        <JsonForm url="/api/admin/acquisition/product-hunt" columns={2} fields={[
          { name: "category", label: "Product category", required: true },
          { name: "keywords", label: "Keywords" },
          { name: "targetRetailPriceCents", label: "Target retail (cents)", kind: "int" },
          { name: "targetSupplierPriceCents", label: "Target supplier price (cents)", kind: "int" },
          { name: "minimumMarginBps", label: "Minimum margin (bps)", kind: "int" },
          { name: "fulfillmentHours", label: "Desired fulfillment hours", kind: "int" },
          { name: "country", label: "Country (ISO)" },
          { name: "createLeadsFromMatches", label: "Create research placeholder if no matches", kind: "checkbox" },
        ]} submitLabel="Find suppliers" success="Hunt complete — see network response / refresh leads" />
      </Card>
    </div>
  );
}
