import type { Metadata } from "next";
import Link from "next/link";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first, money } from "@/lib/page-data";
import { ORDER_STATUS_LABEL } from "@/features/orders/states";
import { Badge, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Orders" };
const PAGE = 30;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = first(sp.status) as OrderStatus | undefined;
  const flagged = first(sp.flagged) === "1";
  const q = first(sp.q)?.trim();
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const where: Prisma.OrderWhereInput = {
    ...(status && status in ORDER_STATUS_LABEL ? { status } : {}),
    ...(flagged ? { needsReview: true } : {}),
    ...(q ? { OR: [{ number: { contains: q.toUpperCase() } }, { email: { contains: q.toLowerCase() } }] } : {}),
  };
  const [orders, total, fmt] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { _count: { select: { vendorOrders: true } } } }),
    db.order.count({ where }),
    money(),
  ]);
  const href = (extra: Record<string, string>) => `/admin/orders?${new URLSearchParams({ ...(status ? { status } : {}), ...(flagged ? { flagged: "1" } : {}), ...(q ? { q } : {}), ...extra })}`;
  return (
    <div>
      <PageHeader title="Orders" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav className="flex gap-1 overflow-x-auto" aria-label="Filter orders">
          <Link href="/admin/orders" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${!status && !flagged ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>All</Link>
          <Link href="/admin/orders?flagged=1" className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${flagged ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>Flagged</Link>
          {(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => <Link key={s} href={`/admin/orders?status=${s}`} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${status === s ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>{ORDER_STATUS_LABEL[s]}</Link>)}
        </nav>
        <form className="ml-auto" action="/admin/orders"><label htmlFor="oq" className="sr-only">Search orders</label><input id="oq" name="q" defaultValue={q} placeholder="Order number or email" className="input h-9 w-56" /></form>
      </div>
      {orders.length === 0 ? <EmptyState title="No orders found" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th>Total</th><th>Placed</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline">{o.number}</Link>{o.needsReview && <div><Badge tone="danger">Needs review</Badge></div>}<div className="text-xs text-muted">{plural(o._count.vendorOrders, "vendor")}</div></td>
                  <td className="text-muted">{o.email}</td>
                  <td><StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status]} /></td>
                  <td><StatusBadge status={o.paymentStatus} /></td>
                  <td className="tabular-nums">{fmt(o.totalCents)}{o.refundedCents > 0 && <div className="text-xs text-accent-600">−{fmt(o.refundedCents)}</div>}</td>
                  <td className="text-muted">{dateFmt(o.createdAt, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={Math.ceil(total / PAGE)} hrefFor={(p) => href({ page: String(p) })} />
    </div>
  );
}
