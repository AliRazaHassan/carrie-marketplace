import type { Metadata } from "next";
import Link from "next/link";
import type { ProductStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { dateFmt, first, money } from "@/lib/page-data";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Products" };

const FILTERS: { key: string; label: string; statuses?: ProductStatus[] }[] = [
  { key: "all", label: "All active", statuses: ["DRAFT", "PENDING_REVIEW", "PUBLISHED", "REJECTED"] },
  { key: "published", label: "Published", statuses: ["PUBLISHED"] },
  { key: "review", label: "In review", statuses: ["PENDING_REVIEW"] },
  { key: "draft", label: "Drafts & rejected", statuses: ["DRAFT", "REJECTED"] },
  { key: "archived", label: "Archived", statuses: ["ARCHIVED"] },
];

export default async function VendorProducts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireOperatingVendorPage("/vendor/products");
  const key = first((await searchParams).status) ?? "all";
  const filter = FILTERS.find((f) => f.key === key) ?? FILTERS[0];
  const [products, fmt] = await Promise.all([
    db.product.findMany({
      where: { vendorId: actor.vendorId, status: { in: filter.statuses } },
      orderBy: { updatedAt: "desc" },
      include: { variants: { select: { priceCents: true, salePriceCents: true, stock: true, isActive: true } }, images: { take: 1, orderBy: { sortOrder: "asc" } }, category: { select: { name: true } } },
    }),
    money(),
  ]);
  return (
    <div>
      <PageHeader title="Products" actions={<ButtonLink href="/vendor/products/new">Add product</ButtonLink>} />
      <nav className="mb-4 flex gap-1 overflow-x-auto" aria-label="Filter products">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/vendor/products?status=${f.key}`} aria-current={f.key === filter.key ? "page" : undefined} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${f.key === filter.key ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}>{f.label}</Link>
        ))}
      </nav>
      {products.length === 0 ? (
        <EmptyState title="No products here" description="Create a product with at least one variant and image, then submit it for review." action={<ButtonLink href="/vendor/products/new">Add product</ButtonLink>} />
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Product</th><th>Status</th><th>Price</th><th>Stock</th><th>Updated</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const active = p.variants.filter((v) => v.isActive);
                const prices = active.map((v) => v.salePriceCents ?? v.priceCents);
                const stock = active.reduce((s, v) => s + v.stock, 0);
                return (
                  <tr key={p.id} data-testid="vendor-product-row">
                    <td>
                      <Link href={`/vendor/products/${p.id}`} className="flex items-center gap-3 font-medium hover:underline">
                        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-sand">{p.images[0] && <img src={p.images[0].url} alt="" className="h-full w-full object-cover" />}</span>
                        <span><span className="block">{p.title}</span><span className="block text-xs font-normal text-muted">{p.category.name} · {active.length} variants</span></span>
                      </Link>
                    </td>
                    <td><StatusBadge status={p.status} />{p.moderationNote && p.status === "REJECTED" && <div className="mt-1 max-w-48 text-xs text-danger-600">{p.moderationNote}</div>}</td>
                    <td className="tabular-nums">{prices.length ? (Math.min(...prices) === Math.max(...prices) ? fmt(prices[0]) : `${fmt(Math.min(...prices))} – ${fmt(Math.max(...prices))}`) : "—"}</td>
                    <td className={stock === 0 ? "font-medium text-danger-600" : ""}>{stock}</td>
                    <td className="text-muted">{dateFmt(p.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
