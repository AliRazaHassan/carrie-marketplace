import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { bpsToPercentLabel } from "@/lib/money";
import { dateFmt, money } from "@/lib/page-data";
import { ORDER_STATUS_LABEL, VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { AdminRefundForm } from "@/components/client/admin-refund-form";

export const metadata: Metadata = { title: "Order" };
type Addr = { fullName: string; line1: string; line2?: string | null; city: string; region: string; postalCode: string; country: string; phone?: string | null };

export default async function AdminOrderPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const order = await db.order.findUnique({
    where: { number },
    include: {
      customer: { select: { name: true, email: true } },
      vendorOrders: { include: { vendor: { select: { id: true, name: true } }, items: true, shipments: true, refunds: { orderBy: { createdAt: "desc" } } } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();
  const [fmt, events] = await Promise.all([
    money(),
    db.paymentEvent.findMany({ where: { OR: order.payments.map((p) => ({ payload: { path: ["data", "sessionId"], equals: p.providerRef } })) }, orderBy: { createdAt: "asc" }, select: { id: true, type: true, outcome: true, createdAt: true, eventId: true } }).catch(() => []),
  ]);
  const addr = order.shippingAddress as Addr;
  const paid = ["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/orders" className="hover:underline">← Orders</Link>} title={`Order ${order.number}`} description={`${order.customer.name} · ${order.email} · placed ${dateFmt(order.createdAt, true)}`} actions={<><StatusBadge status={order.status} label={ORDER_STATUS_LABEL[order.status]} /><StatusBadge status={order.paymentStatus} /></>} />
      {order.needsReview && <Notice tone="danger" title="Flagged for review">{order.reviewReason ?? "This order needs manual review."} Check the payment provider dashboard before taking action.</Notice>}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Totals">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd>{fmt(order.subtotalCents)}</dd></div>
            <div className="flex justify-between"><dt>Shipping</dt><dd>{fmt(order.shippingCents)}</dd></div>
            <div className="flex justify-between"><dt>Tax ({bpsToPercentLabel(order.taxRateBps)})</dt><dd>{fmt(order.taxCents)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{fmt(order.totalCents)}</dd></div>
            <div className="flex justify-between text-accent-600"><dt>Refunded</dt><dd>{fmt(order.refundedCents)}</dd></div>
            <div className="flex justify-between text-muted"><dt>Commission</dt><dd>{fmt(order.vendorOrders.reduce((s, v) => s + v.commissionCents, 0))}</dd></div>
          </dl>
        </Card>
        <Card title="Shipping address"><p className="text-sm">{addr.fullName}<br />{addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}<br />{addr.city}, {addr.region} {addr.postalCode}<br />{addr.country}{addr.phone ? ` · ${addr.phone}` : ""}</p></Card>
        <Card title="Payments">
          <ul className="space-y-2 text-sm">
            {order.payments.map((p) => <li key={p.id}><StatusBadge status={p.status} /> {p.provider} · {fmt(p.amountCents)} · {dateFmt(p.createdAt, true)}<div className="break-all text-xs text-muted">session {p.providerRef}{p.providerPaymentRef ? ` · payment ${p.providerPaymentRef}` : ""}{p.failureReason ? ` · ${p.failureReason}` : ""}</div></li>)}
          </ul>
          {events.length > 0 && <div className="mt-3 border-t border-line pt-3 text-xs text-muted">{events.map((e) => <div key={e.id}>{dateFmt(e.createdAt, true)} · {e.type} → {e.outcome ?? "?"}</div>)}</div>}
        </Card>
      </div>
      {order.vendorOrders.map((vo) => (
        <Card key={vo.id} title={<span>{vo.vendor.name} <span className="ml-2 align-middle"><StatusBadge status={vo.status} label={VENDOR_ORDER_STATUS_LABEL[vo.status]} /></span></span>} action={<Link href={`/admin/vendors/${vo.vendor.id}`} className="text-sm text-brand-700 hover:underline">Vendor</Link>}>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Item</th><th>Qty</th><th>Total</th><th>Commission</th><th>Vendor</th></tr></thead>
            <tbody>{vo.items.map((i) => <tr key={i.id}><td>{i.titleSnapshot}<div className="text-xs text-muted">{i.variantSnapshot} · {i.skuSnapshot}{i.refundedQuantity ? ` · ${i.refundedQuantity} refunded` : ""}</div></td><td>{i.quantity}</td><td>{fmt(i.lineTotalCents)}</td><td>{fmt(i.commissionCents)} ({bpsToPercentLabel(i.commissionRateBps)})</td><td>{fmt(i.vendorEarningsCents)}</td></tr>)}</tbody>
          </table></div>
          <p className="mt-2 text-sm text-muted">Shipping {fmt(vo.shippingCents)} · tax {fmt(vo.taxCents)} · refunded {fmt(vo.refundedCents)}{vo.shipments.map((s) => ` · ${s.carrier} ${s.trackingNumber}`).join("")}</p>
          {vo.refunds.length > 0 && <ul className="mt-2 space-y-1 text-sm">{vo.refunds.map((r) => <li key={r.id}><StatusBadge status={r.status} /> {r.kind.toLowerCase()} {fmt(r.amountCents)} · {r.reason}{r.failureReason ? ` · ${r.failureReason}` : ""} · <Link href={`/admin/refunds?focus=${r.id}`} className="text-brand-700 underline">open</Link></li>)}</ul>}
          {paid && !["REFUNDED", "CANCELLED"].includes(vo.status) && !vo.refunds.some((r) => ["REQUESTED", "APPROVED"].includes(r.status)) && (
            <div className="mt-4 border-t border-line pt-4">
              <AdminRefundForm vendorOrderId={vo.id} items={vo.items.filter((i) => i.quantity > i.refundedQuantity).map((i) => ({ id: i.id, title: `${i.titleSnapshot} (${i.variantSnapshot})`, max: i.quantity - i.refundedQuantity }))} />
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
