import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { categoryOptions } from "@/features/catalog/categories";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { dateFmt, getPageSettings } from "@/lib/page-data";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ProductEditor } from "@/components/client/product-editor";
import { ActionButton } from "@/components/client/action-button";
import { StockAdjuster } from "@/components/client/stock-adjuster";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireOperatingVendorPage(`/vendor/products/${id}`);
  const product = await db.product.findUnique({
    where: { id },
    include: {
      variants: { orderBy: { sortOrder: "asc" }, include: { inventoryMovements: { orderBy: { createdAt: "desc" }, take: 5 } } },
      images: { orderBy: { sortOrder: "asc" }, include: { variant: { select: { sku: true } } } },
    },
  });
  if (!product || product.vendorId !== actor.vendorId) notFound();
  const [categories, settings] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true } }),
    getPageSettings(),
  ]);
  const archived = product.status === "ARCHIVED";
  const url = `/api/vendor/products/${product.id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/vendor/products" className="hover:underline">← Products</Link>}
        title={product.title}
        description={<span className="inline-flex items-center gap-2"><StatusBadge status={product.status} /> Last updated {dateFmt(product.updatedAt, true)}{product.status === "PUBLISHED" && <> · <Link className="underline" href={`/products/${product.slug}`}>View live</Link></>}</span>}
        actions={
          <>
            {["DRAFT", "REJECTED"].includes(product.status) && <ActionButton url={url} body={{ action: "submit" }} variant="primary" size="md" success={settings.requireProductModeration ? "Submitted for review" : "Product published"}>{settings.requireProductModeration ? "Submit for review" : "Publish"}</ActionButton>}
            {["PUBLISHED", "PENDING_REVIEW"].includes(product.status) && <ActionButton url={url} body={{ action: "unpublish" }} size="md" success="Moved back to draft" confirm={{ title: "Unpublish this product?", message: "It will be hidden from customers until you submit it again." }}>Unpublish</ActionButton>}
            {archived ? <ActionButton url={url} body={{ action: "restore" }} size="md" success="Restored as draft">Restore</ActionButton> : <ActionButton method="DELETE" url={url} variant="ghost" size="md" success="Product archived" confirm={{ title: "Archive this product?", message: "It will be hidden and removed from carts. Order history is kept. You can restore it later.", confirmLabel: "Archive" }}>Archive</ActionButton>}
          </>
        }
      />
      {product.status === "REJECTED" && product.moderationNote && <Notice tone="danger" title="Changes requested by the marketplace">{product.moderationNote}</Notice>}
      {product.status === "PENDING_REVIEW" && <Notice tone="brand">This product is waiting for marketplace review. Editing it is allowed; it stays in review.</Notice>}
      {archived ? (
        <Notice tone="neutral">Archived products cannot be edited. Restore it to make changes.</Notice>
      ) : (
        <ProductEditor
          currency={settings.currency}
          categories={categoryOptions(categories).map((c) => ({ id: c.id, name: c.label }))}
          initial={{
            seoTitle: product.seoTitle || "", seoDescription: product.seoDescription || "", seoNoIndex: product.seoNoIndex,
            id: product.id,
            title: product.title,
            description: product.description,
            categoryId: product.categoryId,
            tags: (Array.isArray(product.tags) ? product.tags : []).join(", "),
            shippingInfo: product.shippingInfo ?? "",
            returnInfo: product.returnInfo ?? "",
            variants: product.variants.map((v) => ({ id: v.id, name: v.name, sku: v.sku, options: Object.entries(v.options as Record<string, string>).map(([k, val]) => `${k}:${val}`).join(", "), price: (v.priceCents / 100).toFixed(2), salePrice: v.salePriceCents != null ? (v.salePriceCents / 100).toFixed(2) : "", stock: String(v.stock), isActive: v.isActive })),
            images: product.images.map((i) => ({ url: i.url, alt: i.alt, variantSku: i.variant?.sku ?? "" })),
          }}
        />
      )}
      {!archived && product.variants.length > 0 && (
        <Card title="Inventory">
          <p className="mb-4 text-sm text-muted">Adjust stock for restocks, damage or corrections. Every change is recorded.</p>
          <div className="space-y-4">
            {product.variants.map((v) => (
              <div key={v.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><div className="font-medium">{v.name}</div><div className="text-xs text-muted">SKU {v.sku} · {v.isActive ? "active" : "inactive"}</div></div>
                  <div className="flex items-center gap-3"><span className="text-lg font-semibold tabular-nums" data-testid={`stock-${v.sku}`}>{v.stock}</span><StockAdjuster variantId={v.id} /></div>
                </div>
                {v.inventoryMovements.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-muted">
                    {v.inventoryMovements.map((m) => <li key={m.id}>{dateFmt(m.createdAt, true)} · {m.reason.replace(/_/g, " ").toLowerCase()} · {m.delta > 0 ? "+" : ""}{m.delta} → {m.stockAfter}{m.note ? ` · ${m.note}` : ""}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

