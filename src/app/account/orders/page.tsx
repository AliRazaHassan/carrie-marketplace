import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { dateFmt, first, money } from "@/lib/page-data";
import { ORDER_STATUS_LABEL } from "@/features/orders/states";
import { ButtonLink, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Orders" };
const PAGE = 15;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("/account/orders");
  const page = Math.max(1, Number(first((await searchParams).page)) || 1);
  const [orders, total, fmt] = await Promise.all([
    db.order.findMany({
      where: { customerId: actor.userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: { number: true, status: true, totalCents: true, createdAt: true, vendorOrders: { select: { vendor: { select: { name: true } } } }, _count: { select: { items: true } } },
    }),
    db.order.count({ where: { customerId: actor.userId } }),
    money(),
  ]);
  return (
    <div>
      <PageHeader title="Orders" />
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" description="When you place an order it will appear here with tracking for each shop." action={<ButtonLink href="/products">Start shopping</ButtonLink>} />
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.number}>
              <Link href={`/account/orders/${o.number}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-brand-200" data-testid="order-row">
                <div className="min-w-0">
                  <div className="font-semibold">{o.number}</div>
                  <div className="truncate text-sm text-muted">{dateFmt(o.createdAt)} · {plural(o._count.items, "item")} from {o.vendorOrders.map((v) => v.vendor.name).join(", ")}</div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status]} />
                  <span className="font-semibold tabular-nums">{fmt(o.totalCents)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pages={Math.ceil(total / PAGE)} hrefFor={(p) => `/account/orders?page=${p}`} />
    </div>
  );
}
