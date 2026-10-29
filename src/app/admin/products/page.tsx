import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma, ProductStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first, getPageSettings, money } from "@/lib/page-data";
import { Badge, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "Products" };
const PAGE = 30;
const STATUSES: (ProductStatus | "ALL")[] = ["PENDING_REVIEW", "PUBLISHED", "REJECTED", "DRAFT", "ARCHIVED", "ALL"];

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const settings = await getPageSettings();
  const lowStock = first(sp.lowStock) === "1";
  const status = (STATUSES.find((s) => s === first(sp.status)) ?? (lowStock ? "PUBLISHED" : "PENDING_REVIEW")) as ProductStatus | "ALL";
  const q = first(sp.q)?.trim();
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const where: Prisma.ProductWhereInput = {
    ...(status !== "ALL" ? { status } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { vendor: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    ...(lowStock ? { variants: { some: { isActive: true, stock: { lte: settings.lowStockThreshold } } } } : {}),
  };
  const [products, total, fmt] = await Promise.all([
    db.product.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { vendor: { select: { name: true, id: true } }, category: { select: { name: true } }, images: { take: 1, orderBy: { sortOrder: "asc" } }, variants: { where: { isActive: true }, select: { priceCents: true, salePriceCents: true, stock: true } } } }),
    db.product.count({ where }),
    money(),
  ]);
  const qs = (p: Record<string, string>) => `/admin/products?${new URLSearchParams({ status, ...(q ? { q } : {}), ...(lowStock ? { lowStock: "1" } : {}), ...p })}`;

  return (
    <div>
      <PageHeader title="Products" description={settings.requireProductModeration ? "Moderation is ON: vendor submissions wait here for approval." : "Moderation is OFF: submissions publish immediately. You can still unpublish."} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav className="flex gap-1 overflow-x-auto" aria-label="Filter by status">
          {STATUSES.map((s) => <Link key={s} href={`/admin/products?status=${s}`} aria-current={s === status ? "page" : undefined} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${s === status ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}>{s === "ALL" ? "All" : s.replace("_", " ").toLowerCase()}</Link>)}
        </nav>
        {lowStock && <Badge tone="warn">Low stock only</Badge>}
        <form className="ml-auto" action="/admin/products"><input type="hidden" name="status" value={status} /><label htmlFor="pq" className="sr-only">Search products</label><input id="pq" name="q" defaultValue={q} placeholder="Search title or vendor" className="input h-9 w-56" /></form>
      </div>
      {products.length === 0 ? <EmptyState title="Nothing here" description={status === "PENDING_REVIEW" ? "No products are waiting for review." : undefined} /> : (
        <ul className="space-y-3">
          {products.map((p) => {
            const prices = p.variants.map((v) => v.salePriceCents ?? v.priceCents);
            const url = `/api/admin/products/${p.id}`;
            return (
              <li key={p.id} className="card flex flex-wrap gap-4 p-4" data-testid="admin-product-row">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-sand">{p.images[0] && <img src={p.images[0].url} alt="" className="h-full w-full object-cover" />}</div>
                <div className="min-w-48 flex-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{p.title}</span><StatusBadge status={p.status} />{p.isFeatured && <Badge tone="accent">Featured</Badge>}</div>
                  <div className="text-muted"><Link href={`/admin/vendors/${p.vendor.id}`} className="hover:underline">{p.vendor.name}</Link> · {p.category.name} · {p.variants.length} variants · {prices.length ? fmt(Math.min(...prices)) : "no price"} · stock {p.variants.reduce((s, v) => s + v.stock, 0)} · updated {dateFmt(p.updatedAt)}</div>
                  <p className="mt-1 line-clamp-2 text-muted">{p.description}</p>
                  {p.moderationNote && <p className="mt-1 text-xs text-danger-600">Note: {p.moderationNote}</p>}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {p.status === "PUBLISHED" && <Link href={`/products/${p.slug}`} className="self-center text-sm text-brand-700 hover:underline">View</Link>}
                  {p.status === "PENDING_REVIEW" && <ActionButton url={url} body={{ decision: "approve" }} variant="primary" success="Product approved and published">Approve</ActionButton>}
                  {(p.status === "PENDING_REVIEW" || p.status === "PUBLISHED") && (
                    <ActionButton url={url} body={{ decision: p.status === "PUBLISHED" ? "unpublish" : "reject" }} variant="danger" success={p.status === "PUBLISHED" ? "Product unpublished" : "Product rejected"} confirm={{ title: p.status === "PUBLISHED" ? "Unpublish this product?" : "Reject this product?", message: "The vendor will see your note and can fix and resubmit.", confirmLabel: p.status === "PUBLISHED" ? "Unpublish" : "Reject", requireReason: true, reasonKey: "note", reasonLabel: "Note to the vendor" }}>
                      {p.status === "PUBLISHED" ? "Unpublish" : "Reject"}
                    </ActionButton>
                  )}
                  {p.status === "PUBLISHED" && <ActionButton url={url} body={{ decision: p.isFeatured ? "unfeature" : "feature" }} success={p.isFeatured ? "Removed from featured" : "Featured on the homepage"}>{p.isFeatured ? "Unfeature" : "Feature"}</ActionButton>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} pages={Math.ceil(total / PAGE)} hrefFor={(n) => qs({ page: String(n) })} />
    </div>
  );
}
