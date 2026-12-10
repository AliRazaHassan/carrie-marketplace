import { PaymentConfirmationRefresh } from "@/components/client/payment-confirmation-refresh";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageActor } from "@/lib/auth/server";
import { AppError } from "@/lib/errors";
import { dateFmt, first, money } from "@/lib/page-data";
import { getCustomerOrder } from "@/features/orders/service";
import { ORDER_STATUS_LABEL, VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { OrderPaymentActions, RefundRequestForm, ReviewForm } from "@/components/client/order-actions";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

type Addr = { fullName: string; line1: string; line2?: string | null; city: string; region: string; postalCode: string; country: string };

export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { number } = await params;
  const actor = await requirePageActor(`/account/orders/${number}`);
  const sp = await searchParams;
  let order;
  try {
    order = await getCustomerOrder(actor, number);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  if (order.customerId !== actor.userId) notFound();
  const fmt = await money();
  const addr = order.shippingAddress as Addr;
  const pending = order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED";
  const expired = order.reservationExpiresAt < new Date();

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/account/orders" className="hover:underline">← All orders</Link>} title={`Order ${order.number}`} description={`Placed ${dateFmt(order.createdAt, true)}`} actions={<StatusBadge status={order.status} label={ORDER_STATUS_LABEL[order.status]} />} />

      {first(sp.paid) && order.paymentStatus === "PENDING" && <PaymentConfirmationRefresh />}
      {first(sp.paid) && order.paymentStatus === "PENDING" && <Notice tone="brand" title="Confirming your payment">We&apos;re waiting for the payment provider to confirm. This page will show “Paid” once confirmation arrives — we will update this page automatically.</Notice>}
      {first(sp.paid) && order.paymentStatus === "PAID" && <Notice tone="ok" title="Thank you — your order is confirmed">Payment was verified. Each shop will now prepare its part of your order.</Notice>}
      {first(sp.declined) && <Notice tone="danger" title="Payment was declined">No money was taken. You can try again below while your items are still reserved.</Notice>}
      {first(sp.cancelled) && pending && <Notice tone="warn">Payment was cancelled. Your items stay reserved until {dateFmt(order.reservationExpiresAt, true)}.</Notice>}
      {order.status === "CANCELLED" && <Notice tone="neutral">This order was cancelled and any reserved stock was released. You were not charged.</Notice>}

      {pending && order.status !== "CANCELLED" && (
        <Card title="Payment needed">
          <p className="mb-4 text-sm text-muted">{expired ? "The reservation for these items has expired, so this order will be cancelled automatically." : `Complete payment by ${dateFmt(order.reservationExpiresAt, true)} to keep your items reserved.`}</p>
          <OrderPaymentActions number={order.number} canRetry={!expired} />
        </Card>
      )}

      {order.vendorOrders.map((vo) => {
        const openRefund = vo.refunds.find((r) => r.status === "REQUESTED" || r.status === "APPROVED");
        const refundable = vo.items.filter((i) => i.quantity > i.refundedQuantity).map((i) => ({ id: i.id, title: `${i.titleSnapshot} (${i.variantSnapshot})`, max: i.quantity - i.refundedQuantity }));
        const canRequest = ["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus) && !openRefund && refundable.length > 0 && !["CANCELLED", "REFUNDED"].includes(vo.status);
        return (
          <section key={vo.id} className="card overflow-hidden" data-testid="vendor-suborder">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sand/50 px-5 py-3">
              <div className="text-sm">From <Link href={`/vendors/${vo.vendor.slug}`} className="font-semibold hover:underline">{vo.vendor.name}</Link></div>
              <StatusBadge status={vo.status} label={VENDOR_ORDER_STATUS_LABEL[vo.status]} />
            </header>
            <ul className="divide-y divide-line">
              {vo.items.map((i) => (
                <li key={i.id} className="flex gap-4 p-5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sand">{i.imageSnapshot && <img src={i.imageSnapshot} alt="" className="h-full w-full object-cover" />}</div>
                  <div className="min-w-0 flex-1 text-sm">
                    <Link href={`/products/${i.product.slug}`} className="font-medium hover:underline">{i.titleSnapshot}</Link>
                    <div className="text-muted">{i.variantSnapshot} · {i.quantity} × {fmt(i.unitPriceCents)}</div>
                    {i.refundedQuantity > 0 && <div className="text-xs text-accent-600">{i.refundedQuantity} refunded</div>}
                    {["SHIPPED", "DELIVERED"].includes(vo.status) && i.refundedQuantity < i.quantity && (i.review ? <div className="mt-1 text-xs text-ok-700">You reviewed this item ({i.review.rating}/5)</div> : <ReviewForm orderItemId={i.id} />)}
                  </div>
                  <div className="text-sm font-medium tabular-nums">{fmt(i.lineTotalCents)}</div>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t border-line px-5 py-4 text-sm">
              <div className="flex justify-between text-muted"><span>Shipping from this shop</span><span className="tabular-nums">{vo.shippingCents === 0 ? "Free" : fmt(vo.shippingCents)}</span></div>
              {vo.shipments.map((s) => (
                <div key={s.id} className="rounded-xl bg-brand-50 p-3 text-brand-800">
                  Shipped {dateFmt(s.shippedAt)} via {s.carrier} · Tracking{" "}
                  {s.trackingUrl ? <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="font-medium underline">{s.trackingNumber}</a> : <span className="font-medium">{s.trackingNumber}</span>}
                  {s.deliveredAt && ` · Delivered ${dateFmt(s.deliveredAt)}`}
                </div>
              ))}
              {vo.refunds.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                  <span>{r.kind === "CANCELLATION" ? "Cancellation" : "Refund"} request · {fmt(r.amountCents)} · {dateFmt(r.createdAt)}{r.decisionNote ? ` — “${r.decisionNote}”` : ""}</span>
                  <StatusBadge status={r.status} />
                </div>
              ))}
              {canRequest && <RefundRequestForm number={order.number} vendorOrderId={vo.id} items={refundable} label={["AWAITING_FULFILLMENT", "PROCESSING"].includes(vo.status) ? "Request cancellation" : "Request a return / refund"} />}
              <Link href={`/support?order=${order.number}&vendor=${vo.vendor.slug}`} className="inline-block text-brand-700 hover:underline">Contact support about this shipment</Link>
            </div>
          </section>
        );
      })}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Shipping to">
          <p className="text-sm text-ink-soft">{addr.fullName}<br />{addr.line1}{addr.line2 ? `, ${addr.line2}` : ""}<br />{addr.city}, {addr.region} {addr.postalCode}<br />{addr.country}</p>
        </Card>
        <Card title="Payment summary">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd className="tabular-nums">{fmt(order.subtotalCents)}</dd></div>
            <div className="flex justify-between"><dt>Shipping</dt><dd className="tabular-nums">{fmt(order.shippingCents)}</dd></div>
            {order.taxCents > 0 && <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{fmt(order.taxCents)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Total</dt><dd className="tabular-nums">{fmt(order.totalCents)}</dd></div>
            {order.refundedCents > 0 && <div className="flex justify-between text-accent-600"><dt>Refunded</dt><dd className="tabular-nums">−{fmt(order.refundedCents)}</dd></div>}
            <div className="flex justify-between pt-2 text-muted"><dt>Payment status</dt><dd><StatusBadge status={order.paymentStatus} /></dd></div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
