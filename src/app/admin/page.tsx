import type { Metadata } from "next";
import Link from "next/link";
import { getAdminOverview, parseRange } from "@/features/admin/overview";
import { dateFmt, first, money } from "@/lib/page-data";
import { configuredPaymentMode } from "@/lib/payments";
import { getConfiguredEmailProvider } from "@/lib/email";
import { aiConfigured } from "@/lib/ai/openai";
import { GlassCard, GlassStat } from "@/components/dashboard/glass-shell";
import { OrdersBarChart, SalesAreaChart } from "@/components/dashboard/sales-chart";

export const metadata: Metadata = { title: "Admin overview" };

const RANGES = [
  { k: "7d", l: "7d" },
  { k: "30d", l: "30d" },
  { k: "90d", l: "90d" },
  { k: "365d", l: "1y" },
  { k: "all", l: "All" },
];

export default async function AdminOverview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = parseRange({ range: first((await searchParams).range) });
  const [o, fmt] = await Promise.all([getAdminOverview(range), money()]);
  const payment = (await configuredPaymentMode());
  const email = (await getConfiguredEmailProvider());
  const delta = o.salesDeltaPct == null ? undefined : `${o.salesDeltaPct > 0 ? "+" : ""}${o.salesDeltaPct}%`;

  const queues = [
    { label: "Vendor apps", value: o.pendingVendors, href: "/admin/vendors?status=pending" },
    { label: "Product review", value: o.pendingProducts, href: "/admin/products?status=PENDING_REVIEW" },
    { label: "Refunds", value: o.refundRequests, href: "/admin/refunds" },
    { label: "Payouts", value: o.pendingPayoutCount, href: "/admin/payouts", hint: o.pendingPayoutCount ? fmt(o.pendingPayoutCents) : undefined },
    { label: "Flagged orders", value: o.flaggedOrders, href: "/admin/orders?flagged=1" },
    { label: "Support", value: o.openTickets, href: "/admin/support" },
    { label: "Follow-ups", value: o.followUpsDue, href: "/admin/recruitment?due=1" },
    { label: "Low stock", value: o.lowStock, href: "/admin/products?lowStock=1" },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
            Overview
          </h1>
          <p className="mt-1 text-sm text-white/55">Live marketplace controls — sales, queues, vendors and support.</p>
        </div>
        <nav aria-label="Date range" className="flex flex-wrap gap-1">
          {RANGES.map((r) => (
            <Link
              key={r.k}
              href={`/admin?range=${r.k}`}
              aria-current={r.k === range.key ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${r.k === range.key ? "bg-white text-slate-900" : "bg-white/10 text-white/70 hover:bg-white/15"}`}
            >
              {r.l}
            </Link>
          ))}
        </nav>
      </div>

      {(payment.mode !== "stripe" || !email.configured || !(await aiConfigured())) && (
        <GlassCard>
          <p className="text-sm text-amber-200/90">
            {payment.mode === "sandbox" && "Payments are in sandbox. "}
            {!email.configured && `${o.queuedNotifications} notifications queued (email not configured). `}
            {!(await aiConfigured()) && "AI assistant is in catalog-search mode."}
          </p>
        </GlassCard>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat label="Gross sales" value={fmt(o.grossSalesCents)} hint={`${o.orderCount} paid orders`} href="/admin/orders" delta={delta} />
        <GlassStat label="Commission" value={fmt(o.commissionCents)} hint="Net of refund reversals" href="/admin/reports" tone="ok" />
        <GlassStat label="Refunded" value={fmt(o.refundedCents)} href="/admin/refunds" tone={o.refundedCents > 0 ? "warn" : "default"} />
        <GlassStat label="Active vendors" value={o.activeVendors} hint={`${o.publishedProducts} published products`} href="/admin/vendors" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <GlassCard
          title="Revenue & sales"
          action={<span className="text-xs text-emerald-300/90">{delta ? `${delta} vs prior period` : "Compared to prior period"}</span>}
        >
          <SalesAreaChart data={o.daily} currency={o.currency} />
        </GlassCard>
        <GlassCard title="Order volume">
          <OrdersBarChart data={o.daily} />
        </GlassCard>
      </div>

      <GlassCard title="Action queues — control everything from here">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {queues.map((q) => (
            <GlassStat key={q.label} label={q.label} value={q.value} hint={q.hint} href={q.href} tone={q.value > 0 ? "warn" : "default"} />
          ))}
        </div>
      </GlassCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <GlassCard title="Latest transactions" action={<Link href="/admin/orders" className="text-xs font-semibold text-violet-200 hover:underline">All orders</Link>}>
          {o.recentOrders.length === 0 ? (
            <p className="text-sm text-white/50">No paid orders yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wider text-white/40">
                    <th className="pb-2 font-medium">Customer</th>
                    <th className="pb-2 font-medium">Order</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 text-right font-medium">Amount</th>
                    <th className="pb-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {o.recentOrders.map((ord) => (
                    <tr key={ord.id} className="text-white/85">
                      <td className="py-2.5 pr-2">
                        <div className="font-medium text-white">{ord.customer?.name ?? "Guest"}</div>
                        <div className="truncate text-xs text-white/40">{ord.customer?.email}</div>
                      </td>
                      <td className="py-2.5">
                        <Link href={`/admin/orders/${ord.number}`} className="font-medium text-violet-200 hover:underline">
                          {ord.number}
                        </Link>
                      </td>
                      <td className="py-2.5 text-white/55">{ord.paidAt ? dateFmt(ord.paidAt) : "—"}</td>
                      <td className="py-2.5 text-right tabular-nums">{fmt(ord.totalCents)}</td>
                      <td className="py-2.5 text-right">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ord.refundedCents > 0 ? "bg-amber-400/15 text-amber-200" : "bg-emerald-400/15 text-emerald-200"}`}>
                          {ord.refundedCents > 0 ? "Partial refund" : "Paid"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        <div className="space-y-4">
          <GlassCard title="Top vendors" action={<Link href="/admin/vendors" className="text-xs font-semibold text-violet-200 hover:underline">Manage</Link>}>
            {o.topVendors.length === 0 ? (
              <p className="text-sm text-white/50">No sales in this period.</p>
            ) : (
              <ol className="space-y-2.5 text-sm">
                {o.topVendors.map((v, i) => (
                  <li key={v.id} className="flex items-center justify-between gap-2">
                    <Link href={`/admin/vendors/${v.id}`} className="min-w-0 truncate text-white hover:underline">
                      {i + 1}. {v.name}
                    </Link>
                    <span className="shrink-0 tabular-nums text-white/70">
                      {fmt(v.grossCents)} <span className="text-white/35">({fmt(v.commissionCents)})</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </GlassCard>

          <GlassCard title="New customers">
            {o.newCustomers.length === 0 ? (
              <p className="text-sm text-white/50">No new customers in this period.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {o.newCustomers.map((u) => (
                  <li key={u.id} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-white">{u.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-white/40">{u.email}</span>
                    </span>
                    <span className="shrink-0 text-xs text-white/45">{dateFmt(u.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/admin/settings", label: "Marketplace settings", desc: "Name, shipping, hero, AI" },
          { href: "/admin/content", label: "Homepage content", desc: "Promos & featured blocks" },
          { href: "/admin/commissions", label: "Commission rates", desc: "Default & category overrides" },
          { href: "/admin/recruitment", label: "Vendor recruitment", desc: "Leads & outreach drafts" },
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

