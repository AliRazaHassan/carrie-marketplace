import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { dateFmt, first, getPageSettings, money } from "@/lib/page-data";
import { getVendorBalance } from "@/features/payouts/service";
import { VENDOR_STATUS_LABEL } from "@/features/vendors/lifecycle";
import { VENDOR_ORDER_STATUS_LABEL } from "@/features/orders/states";
import { GlassCard, GlassStat } from "@/components/dashboard/glass-shell";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Vendor dashboard" };

export default async function VendorHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("/vendor", "VENDOR");
  const sp = await searchParams;
  const vendor = await db.vendor.findUniqueOrThrow({ where: { id: actor.vendorId! }, include: { application: true } });
  const operating = actor.emailVerified !== false && (vendor.status === "APPROVED" || vendor.status === "ACTIVE");

  if (!operating) {
    const steps = ["APPLIED", "UNDER_REVIEW", "APPROVED"];
    const idx = vendor.status === "REJECTED" || vendor.status === "SUSPENDED" ? -1 : steps.indexOf(vendor.status);
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold text-white" style={{ fontFamily: "var(--font-display)" }}>{vendor.name}</h1>
          <p className="mt-1 text-sm text-white/55">Status: {VENDOR_STATUS_LABEL[vendor.status]}</p>
        </div>
        {first(sp.applied) && (
          <GlassCard><p className="text-sm text-emerald-200">Application received. The marketplace team will review and email you.</p></GlassCard>
        )}
        {(vendor.status === "REJECTED" || vendor.status === "SUSPENDED") && (
          <GlassCard>
            <p className="text-sm text-rose-200">{vendor.statusReason ?? (vendor.status === "SUSPENDED" ? "Your store is suspended." : "Application not approved.")}</p>
          </GlassCard>
        )}
        {idx >= 0 && (
          <GlassCard title="Review progress">
            <ol className="grid gap-3 sm:grid-cols-3">
              {["Application submitted", "Under review", "Approved — start listing"].map((label, i) => (
                <li key={label} className={`rounded-xl border p-4 text-sm ${i <= idx ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100" : "border-white/10 text-white/40"}`}>
                  <div className="text-xs font-semibold opacity-70">Step {i + 1}</div>
                  {label}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-white/50">
              Submitted {dateFmt(vendor.application?.submittedAt ?? vendor.createdAt)}. Prepare your{" "}
              <Link href="/vendor/settings" className="text-violet-200 underline">store profile</Link>.
            </p>
          </GlassCard>
        )}
        <Link href="/support" className="inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15">Contact support</Link>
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
    db.vendorOrder.findMany({ where: { vendorId: vendor.id, status: { not: "AWAITING_PAYMENT" } }, orderBy: { createdAt: "desc" }, take: 8, include: { order: { select: { number: true, createdAt: true } }, _count: { select: { items: true } } } }),
    db.refund.count({ where: { vendorOrder: { vendorId: vendor.id }, status: "REQUESTED" } }),
  ]);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>{vendor.name}</h1>
          <p className="mt-1 text-sm text-white/55">
            Storefront: <Link className="text-violet-200 underline" href={`/vendors/${vendor.slug}`}>/vendors/{vendor.slug}</Link>
          </p>
        </div>
        <Link href="/vendor/products/new" className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-emerald-50">
          Add product
        </Link>
      </div>

      {vendor.status === "APPROVED" && published === 0 && (
        <GlassCard><p className="text-sm text-emerald-200">You&apos;re approved — add your first product and submit it for publish.</p></GlassCard>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat label="Orders to fulfil" value={toFulfill} href="/vendor/orders?status=open" tone={toFulfill ? "warn" : "default"} />
        <GlassStat label="Available balance" value={fmt(balance.availableCents)} hint={`${fmt(balance.pendingClearanceCents)} clearing`} href="/vendor/earnings" tone="ok" />
        <GlassStat label="Published products" value={published} hint={drafts ? `${drafts} draft / in review` : undefined} href="/vendor/products" />
        <GlassStat label="Refund requests" value={openRefunds} href="/vendor/orders?status=refunds" tone={openRefunds ? "warn" : "default"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <GlassCard title="Recent orders" action={<Link href="/vendor/orders" className="text-xs font-semibold text-violet-200 hover:underline">All orders</Link>}>
          {recent.length === 0 ? (
            <p className="text-sm text-white/50">Paid orders for your products will appear here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wider text-white/40">
                    <th className="pb-2 font-medium">Order</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 text-right font-medium">Earnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {recent.map((vo) => (
                    <tr key={vo.id}>
                      <td className="py-2.5">
                        <Link href={`/vendor/orders/${vo.id}`} className="font-medium text-violet-200 hover:underline">{vo.order.number}</Link>
                        <div className="text-xs text-white/40">{plural(vo._count.items, "item")}</div>
                      </td>
                      <td className="py-2.5 text-white/55">{dateFmt(vo.order.createdAt)}</td>
                      <td className="py-2.5 text-white/75">{VENDOR_ORDER_STATUS_LABEL[vo.status]}</td>
                      <td className="py-2.5 text-right tabular-nums text-white">{fmt(vo.vendorEarningsCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        <GlassCard title="Low stock">
          {lowStock.length === 0 ? (
            <p className="text-sm text-white/50">All published variants are above {settings.lowStockThreshold} units.</p>
          ) : (
            <ul className="divide-y divide-white/8 text-sm">
              {lowStock.map((v) => (
                <li key={v.id} className="flex justify-between gap-2 py-2.5">
                  <Link href={`/vendor/products/${v.product.id}`} className="min-w-0 truncate text-white hover:underline">{v.product.title} — {v.name}</Link>
                  <span className={v.stock === 0 ? "font-semibold text-rose-300" : "text-amber-200"}>{v.stock} left</span>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </div>

      <GlassCard title="Lifetime earnings">
        <dl className="grid gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-white/45">Gross sales</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-white">{fmt(balance.lifetimeGrossCents)}</dd></div>
          <div><dt className="text-white/45">Commission</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-white">{fmt(balance.lifetimeCommissionCents)}</dd></div>
          <div><dt className="text-white/45">Net earnings</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-white">{fmt(balance.lifetimeNetCents)}</dd></div>
          <div><dt className="text-white/45">Paid out</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-white">{fmt(balance.paidOutCents)}</dd></div>
        </dl>
      </GlassCard>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { href: "/vendor/products", label: "Manage catalog", desc: "Create, edit, stock" },
          { href: "/vendor/orders", label: "Fulfil orders", desc: "Ship & track" },
          { href: "/vendor/settings", label: "Store settings", desc: "Profile, returns, payouts" },
        ].map((q) => (
          <Link key={q.href} href={q.href} className="glass-panel block p-4 transition hover:bg-white/12">
            <div className="font-semibold text-white">{q.label}</div>
            <p className="mt-1 text-xs text-white/45">{q.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
