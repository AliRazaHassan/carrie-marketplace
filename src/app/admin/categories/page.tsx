import type { Metadata } from "next";
import { db } from "@/lib/db";
import { bpsToPercentLabel } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Categories" };

export default async function AdminCategories() {
  const cats = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true, children: true } }, commissionRules: { where: { isActive: true } }, parent: { select: { name: true } } } });
  const parentOptions = [{ value: "", label: "— none (top level) —" }, ...cats.filter((c) => !c.parentId).map((c) => ({ value: c.id, label: c.name }))];
  return (
    <div className="space-y-6">
      <PageHeader title="Categories" description="Category names are client-configurable. Deactivating a category hides its products." />
      <Card title="Add a category">
        <JsonForm url="/api/admin/categories" columns={2} resetOnSuccess fields={[
          { name: "name", label: "Name", required: true },
          { name: "parentId", label: "Parent", kind: "select", options: parentOptions, nullable: true },
          { name: "description", label: "Description", nullable: true, wide: true },
          { name: "sortOrder", label: "Sort order", kind: "int" },
          { name: "isFeatured", label: "Feature on homepage", kind: "checkbox" },
          { name: "isActive", label: "Active", kind: "checkbox" },
        ]} initial={{ isActive: true, sortOrder: "0" }} submitLabel="Add category" success="Category created" />
      </Card>
      {cats.length === 0 ? <EmptyState title="No categories yet" /> : (
        <div className="space-y-3">
          {cats.map((c) => {
            const rule = c.commissionRules[0];
            return (
              <details key={c.id} className="card p-4">
                <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                  <span className="font-semibold">{c.parent ? `${c.parent.name} › ` : ""}{c.name}</span>
                  {!c.isActive && <Badge tone="danger">Inactive</Badge>}
                  {c.isFeatured && <Badge tone="accent">Featured</Badge>}
                  {rule && <Badge tone="brand">Commission {bpsToPercentLabel(rule.rateBps)}</Badge>}
                  <span className="ml-auto text-sm text-muted">{plural(c._count.products, "product")}</span>
                </summary>
                <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_16rem]">
                  <JsonForm method="PATCH" url={`/api/admin/categories/${c.id}`} columns={2} fields={[
                    { name: "name", label: "Name", required: true },
                    { name: "slug", label: "Slug" },
                    { name: "parentId", label: "Parent", kind: "select", options: parentOptions.filter((o) => o.value !== c.id), nullable: true },
                    { name: "sortOrder", label: "Sort order", kind: "int" },
                    { name: "description", label: "Description", nullable: true, wide: true },
                    { name: "isFeatured", label: "Featured", kind: "checkbox" },
                    { name: "isActive", label: "Active", kind: "checkbox" },
                  ]} initial={{ name: c.name, slug: c.slug, parentId: c.parentId ?? "", sortOrder: String(c.sortOrder), description: c.description ?? "", isFeatured: c.isFeatured, isActive: c.isActive }} submitLabel="Save" success="Category saved" />
                  <div className="space-y-4">
                    <JsonForm method="PATCH" url={`/api/admin/categories/${c.id}`} fields={[{ name: "commissionBps", label: "Category commission (%)", kind: "percent", nullable: true, hint: "Empty = use marketplace default" }]} initial={{ commissionBps: rule ? String(rule.rateBps / 100) : "" }} submitLabel="Save rate" success="Category commission saved" />
                    {c._count.products === 0 && c._count.children === 0 && <ActionButton method="DELETE" url={`/api/admin/categories/${c.id}`} variant="danger" success="Category deleted" confirm={{ title: `Delete ${c.name}?`, message: "This category has no products and can be removed.", confirmLabel: "Delete" }}>Delete</ActionButton>}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
