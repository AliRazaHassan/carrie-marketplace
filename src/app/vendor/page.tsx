import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { dateFmt, first, getPageSettings, money } from "@/lib/page-data";
import { getVendorBalance } from "@/features/payouts/service";
import { VENDOR_STATUS_LABEL } from "@/features/vendors/lifecycle";
import { VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { ButtonLink, Card, EmptyState, Notice, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Vendor dashboard" };

export default async function VendorHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("/vendor", "VENDOR");
  const sp = await searchParams;
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: actor.vendorId! }, include: { application: true } });
  const operating = vendor.status === "APPROVED" || vendor.status === "ACTIVE";

  if (!operating) {
    const steps = ["APPLIED", "UNDER_REVIEW", "APPROVED"];
    const idx = vendor.status === "REJECTED" || vendor.status === "SUSPENDED" ? -1 : steps.indexOf(vendor.status);
    return (
      <div className="space-y-6">
        <PageHeader title={vendor.name} description="Vendor application" actions={<StatusBadge status={vendor.status} label={VENDOR_STATUS_LABEL[vendor.status]} />} />
        {first(sp.applied) && <Notice tone="ok" title="Application received">Thanks for applying. The marketplace team will review your application and email you with the outcome.</Notice>}
        {vendor.status === "REJECTED" && <Notice tone="danger" title="Application not approved">{vendor.statusReason ?? "No reason was provided."} You can contact support if you have questions.</Notice>}
        {vendor.status === "SUSPENDED" && <Notice tone="danger" title="Store suspended">{vendor.statusReason ?? "Your store is suspended."} Your products are hidden from customers. Contact marketplace support to resolve this.</Notice>}
        {idx >= 0 && (
          <Card title="Review progress">
            <ol className="grid gap-3 sm:grid-cols-3">
              {["Application submitted", "Under review", "Approved — start listing"].map((label, i) => (
                <li key={label} className={`rounded-xl border p-4 text-sm ${i <= idx ? "border-brand-200 bg-brand-50 text-brand-800" : "border-line text-muted"}`}>
                  <div className="text-xs font-semibold">Step {i + 1}</div>
                  {label}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-muted">Submitted {dateFmt(vendor.application?.submittedAt ?? vendor.createdAt)}. Meanwhile you can prepare your <Link href="/vendor/settings" className="underline">store profile</Link>.</p>
          </Card>
        )}
        <ButtonLink href="/support" variant="secondary">Contact support</ButtonLink>
      </div>
    );
  }

  const settings = await getPageSettings();
  const [balance, fmt, published, drafts, toFulfill, lowStock, recent, openRefunds] = await Promise.all([
    getVendorBalance(vendor.id),
    money(),
    db.product.count({ where: { vendorId: vendor.id, status: "PUBLISHED" } }),
    db.product.count({ where: { vendorId: vendor.id, status: { in: ["DRAFT", "REJECTED", "PENDING_REVIEW"] } } }),
    db.vendorOrder.count({ where: { vendorId: vendor.id, status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } }),
    db.productVariant.findMany({ where: { isActive: true, stock: { lte: settings.lowStockThreshold }, product: { vendorId: vendor.id, status: "PUBLISHED" } }, take: 8, include: { product: { select: { id: true, title: true } } }, orderBy: { stock: "asc" } }),
    db.vendorOrder.findMany({ where: { vendorId: vendor.id, status: { not: "AWAITING_PAYMENT" } }, orderBy: { createdAt: "desc" }, take: 6, include: { order: { select: { number: true, createdAt: true } }, _count: { select: { items: true } } } }),
    db.refund.count({ where: { vendorOrder: { vendorId: vendor.id }, status: "REQUESTED" } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title={vendor.name} description={<>Your storefront: <Link className="underline" href={`/vendors/${vendor.slug}`}>/vendors/{vendor.slug}</Link></>} actions={<ButtonLink href="/vendor/products/new">Add product</ButtonLink>} />
      {vendor.status === "APPROVED" && published === 0 && <Notice tone="brand" title="You're approved!">Add your first product and submit it. Your store goes live once a product is published.</Notice>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders to fulfil" value={toFulfill} href="/vendor/orders?status=open" tone={toFulfill ? "warn" : undefined} />
        <Stat label="Available balance" value={fmt(balance.availableCents)} hint={`${fmt(balance.pendingClearanceCents)} clearing`} href="/vendor/earnings" />
        <Stat label="Published products" value={published} hint={drafts ? `${drafts} draft / in review` : undefined} href="/vendor/products" />
        <Stat label="Refund requests" value={openRefunds} href="/vendor/orders?status=refunds" tone={openRefunds ? "warn" : undefined} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Recent orders" action={<Link href="/vendor/orders" className="text-sm font-medium text-brand-700 hover:underline">All orders</Link>}>
          {recent.length === 0 ? <EmptyState title="No orders yet" description="Paid orders for your products will appear here." /> : (
            <ul className="divide-y divide-line text-sm">
              {recent.map((vo) => (
                <li key={vo.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={`/vendor/orders/${vo.id}`} className="font-medium hover:underline">{vo.order.number}</Link>
                  <span className="text-muted">{dateFmt(vo.order.createdAt)} · {plural(vo._count.items, "item")}</span>
                  <StatusBadge status={vo.status} label={VENDOR_ORDER_STATUS_LABEL[vo.status]} />
                  <span className="tabular-nums">{fmt(vo.vendorEarningsCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Low stock">
          {lowStock.length === 0 ? <p className="text-sm text-muted">All published variants are above {settings.lowStockThreshold} units.</p> : (
            <ul className="divide-y divide-line text-sm">
              {lowStock.map((v) => (
                <li key={v.id} className="flex justify-between gap-2 py-2.5">
                  <Link href={`/vendor/products/${v.product.id}`} className="min-w-0 truncate hover:underline">{v.product.title} — {v.name}</Link>
                  <span className={v.stock === 0 ? "font-semibold text-danger-600" : "text-accent-600"}>{v.stock} left</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card title="Lifetime earnings">
        <dl className="grid gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-muted">Gross sales</dt><dd className="text-lg font-semibold tabular-nums">{fmt(balance.lifetimeGrossCents)}</dd></div>
          <div><dt className="text-muted">Marketplace commission</dt><dd className="text-lg font-semibold tabular-nums">{fmt(balance.lifetimeCommissionCents)}</dd></div>
          <div><dt className="text-muted">Net earnings</dt><dd className="text-lg font-semibold tabular-nums">{fmt(balance.lifetimeNetCents)}</dd></div>
          <div><dt className="text-muted">Paid out</dt><dd className="text-lg font-semibold tabular-nums">{fmt(balance.paidOutCents)}</dd></div>
        </dl>
      </Card>
    </div>
  );
}
