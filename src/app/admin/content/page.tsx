import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getPageSettings } from "@/lib/page-data";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm, type FormField } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Homepage content" };

const promoFields: FormField[] = [
  { name: "title", label: "Title", required: true },
  { name: "body", label: "Text", kind: "textarea", required: true, wide: true },
  { name: "ctaLabel", label: "Button label", nullable: true },
  { name: "ctaUrl", label: "Button link", nullable: true, hint: "A site path like /products?category=home or an https URL" },
  { name: "sortOrder", label: "Order (0 first)", kind: "int" },
  { name: "isActive", label: "Show on homepage", kind: "checkbox" },
];

export default async function AdminContent() {
  const [promos, settings] = await Promise.all([db.promoBlock.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }), getPageSettings()]);
  return (
    <div className="space-y-6">
      <PageHeader title="Homepage content" description={<>The hero headline is edited in <Link href="/admin/settings" className="underline">Settings</Link>. Featured products are toggled in <Link href="/admin/products" className="underline">Products</Link>.</>} />
      <Card title="Current hero">
        <div className="font-display text-xl">{settings.heroHeadline}</div>
        <p className="text-sm text-muted">{settings.heroSubheadline}</p>
      </Card>
      <Card title="Promo blocks">
        {promos.length === 0 ? <EmptyState title="No promo blocks" description="Add one below to highlight a campaign on the homepage." /> : (
          <ul className="space-y-4">
            {promos.map((p) => (
              <li key={p.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={p.isActive ? "ACTIVE" : "INACTIVE"} label={p.isActive ? "Visible" : "Hidden"} />
                  <ActionButton method="DELETE" url={`/api/admin/promos/${p.id}`} variant="danger" success="Promo deleted" confirm={{ title: "Delete this promo block?", message: "It will be removed from the homepage immediately.", confirmLabel: "Delete" }}>Delete</ActionButton>
                </div>
                <JsonForm method="PATCH" url={`/api/admin/promos/${p.id}`} columns={2} fields={promoFields} initial={{ title: p.title, body: p.body, ctaLabel: p.ctaLabel ?? "", ctaUrl: p.ctaUrl ?? "", sortOrder: String(p.sortOrder), isActive: p.isActive }} submitLabel="Save" success="Promo saved" />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add promo block">
        <JsonForm url="/api/admin/promos" columns={2} fields={promoFields} initial={{ sortOrder: "0", isActive: true }} submitLabel="Add promo" success="Promo added" resetOnSuccess />
      </Card>
    </div>
  );
}
