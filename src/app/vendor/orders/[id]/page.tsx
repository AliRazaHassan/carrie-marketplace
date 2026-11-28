import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { bpsToPercentLabel } from "@/lib/money";
import { dateFmt, money } from "@/lib/page-data";
import { VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { FulfillmentForm } from "@/components/client/fulfillment-form";

export const metadata: Metadata = { title: "Order" };

type Addr = { fullName: string; line1: string; line2?: string | null; city: string; region: string; postalCode: string; country: string; phone?: string | null };

export default async function VendorOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireOperatingVendorPage(`/vendor/orders/${id}`);
  const vo = await db.vendorOrder.findUnique({
    where: { id },
    include: {
      order: { select: { number: true, createdAt: true, paymentStatus: true, shippingAddress: true, customer: { select: { name: true } } } },
      items: true,
      shipments: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!vo || vo.vendorId !== actor.vendorId || vo.status === "AWAITING_PAYMENT") notFound();
  const fmt = await money();
  const addr = vo.order.shippingAddress as Addr;
  const paid = ["PAID", "PARTIALLY_REFUNDED"].includes(vo.order.paymentStatus);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/vendor/orders" className="hover:underline">← Orders</Link>} title={`Order ${vo.order.number}`} description={`Placed ${dateFmt(vo.order.createdAt, true)}`} actions={<StatusBadge status={vo.status} label={VENDOR_ORDER_STATUS_LABEL[vo.status]} />} />
      {vo.refunds.some((r) => r.status === "REQUESTED") && <Notice tone="warn" title="Refund requested">The customer asked for a refund on this order. The marketplace team reviews and decides; you&apos;ll be notified of the outcome.</Notice>}
      <Notice tone="neutral">You arrange shipping with your carrier. Keep processing, tracking and delivery status up to date here; customers see these updates in their order.</Notice>
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <Card title="Items">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Qty</th><th>Line total</th><th>Commission</th><th>Your earnings</th></tr></thead>
              <tbody>
                {vo.items.map((i) => (
                  <tr key={i.id}>
                    <td><div className="font-medium">{i.titleSnapshot}</div><div className="text-xs text-muted">{i.variantSnapshot} · SKU {i.skuSnapshot}</div>{i.refundedQuantity > 0 && <div className="text-xs text-accent-600">{i.refundedQuantity} refunded</div>}</td>
                    <td>{i.quantity}</td>
                    <td className="tabular-nums">{fmt(i.lineTotalCents)}</td>
                    <td className="tabular-nums text-muted">{fmt(i.commissionCents)} ({bpsToPercentLabel(i.commissionRateBps)})</td>
                    <td className="tabular-nums font-medium">{fmt(i.vendorEarningsCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 grid gap-1 text-sm sm:max-w-xs sm:ml-auto">
            <div className="flex justify-between"><dt>Items</dt><dd className="tabular-nums">{fmt(vo.subtotalCents)}</dd></div>
            <div className="flex justify-between"><dt>Shipping collected</dt><dd className="tabular-nums">{fmt(vo.shippingCents)}</dd></div>
            <div className="flex justify-between text-muted"><dt>Commission</dt><dd className="tabular-nums">−{fmt(vo.commissionCents)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Your earnings</dt><dd className="tabular-nums">{fmt(vo.vendorEarningsCents)}</dd></div>
            {vo.refundedCents > 0 && <div className="flex justify-between text-accent-600"><dt>Refunded to customer</dt><dd className="tabular-nums">{fmt(vo.refundedCents)}</dd></div>}
          </dl>
        </Card>
        <div className="space-y-6">
          <Card title="Ship to">
            <p className="text-sm">{addr.fullName}<br />{addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}<br />{addr.city}, {addr.region} {addr.postalCode}<br />{addr.country}{addr.phone ? <><br />{addr.phone}</> : null}</p>
          </Card>
          <Card title="Fulfillment">
            {vo.shipments.map((s) => <p key={s.id} className="mb-2 text-sm">Shipped {dateFmt(s.shippedAt)} · {s.carrier} {s.trackingNumber}{s.deliveredAt ? ` · delivered ${dateFmt(s.deliveredAt)}` : ""}</p>)}
            {paid && ["AWAITING_FULFILLMENT", "PROCESSING", "SHIPPED", "PARTIALLY_REFUNDED"].includes(vo.status) ? <FulfillmentForm vendorOrderId={vo.id} status={vo.status} /> : <p className="text-sm text-muted">No fulfillment actions available.</p>}
          </Card>
        </div>
      </div>
      {vo.refunds.length > 0 && (
        <Card title="Refunds">
          <ul className="space-y-2 text-sm">
            {vo.refunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                <span>{dateFmt(r.createdAt)} · {r.kind.toLowerCase()} · customer refund {fmt(r.amountCents)} · deducted from your earnings {fmt(r.vendorDebitCents)} · “{r.reason}”</span>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

