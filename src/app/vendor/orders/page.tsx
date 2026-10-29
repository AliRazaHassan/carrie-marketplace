import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { dateFmt, first, money } from "@/lib/page-data";
import { VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Orders" };
const PAGE = 25;

const TABS: { key: string; label: string; where: Prisma.VendorOrderWhereInput }[] = [
  { key: "all", label: "All", where: { status: { not: "AWAITING_PAYMENT" } } },
  { key: "open", label: "To fulfil", where: { status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } },
  { key: "shipped", label: "Shipped", where: { status: { in: ["SHIPPED", "DELIVERED"] } } },
  { key: "refunds", label: "Refund requests", where: { refunds: { some: { status: "REQUESTED" } } } },
  { key: "closed", label: "Cancelled / refunded", where: { status: { in: ["CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"] } } },
];

export default async function VendorOrders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireOperatingVendorPage("/vendor/orders");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === first(sp.status)) ?? TABS[0];
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const where: Prisma.VendorOrderWhereInput = { vendorId: actor.vendorId, ...tab.where };
  const [orders, total, fmt] = await Promise.all([
    db.vendorOrder.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { order: { select: { number: true, createdAt: true } }, _count: { select: { items: true } }, refunds: { where: { status: "REQUESTED" }, select: { id: true } } } }),
    db.vendorOrder.count({ where }),
    money(),
  ]);
  return (
    <div>
      <PageHeader title="Orders" description="You only see the part of each order that contains your products." />
      <nav className="mb-4 flex gap-1 overflow-x-auto" aria-label="Filter orders">
        {TABS.map((t) => <Link key={t.key} href={`/vendor/orders?status=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${t.key === tab.key ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}>{t.label}</Link>)}
      </nav>
      {orders.length === 0 ? <EmptyState title="No orders in this view" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Status</th><th>Your earnings</th></tr></thead>
            <tbody>
              {orders.map((vo) => (
                <tr key={vo.id} data-testid="vendor-order-row">
                  <td><Link href={`/vendor/orders/${vo.id}`} className="font-medium hover:underline">{vo.order.number}</Link>{vo.refunds.length > 0 && <div className="text-xs text-accent-600">Refund requested</div>}</td>
                  <td className="text-muted">{dateFmt(vo.order.createdAt, true)}</td>
                  <td>{vo._count.items}</td>
                  <td><StatusBadge status={vo.status} label={VENDOR_ORDER_STATUS_LABEL[vo.status]} /></td>
                  <td className="tabular-nums">{fmt(vo.vendorEarningsCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={Math.ceil(total / PAGE)} hrefFor={(p) => `/vendor/orders?status=${tab.key}&page=${p}`} />
    </div>
  );
}
