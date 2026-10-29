import type { Metadata } from "next";
import Link from "next/link";
import { getAdminOverview, parseRange } from "@/features/admin/overview";
import { first, money } from "@/lib/page-data";
import { paymentMode } from "@/lib/payments";
import { getEmailProvider } from "@/lib/email";
import { aiConfigured } from "@/lib/ai/openai";
import { Card, EmptyState, Notice, PageHeader, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Command center" };

const RANGES = [{ k: "7d", l: "7 days" }, { k: "30d", l: "30 days" }, { k: "90d", l: "90 days" }, { k: "365d", l: "12 months" }, { k: "all", l: "All time" }];

export default async function AdminOverview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = parseRange({ range: first((await searchParams).range) });
  const [o, fmt] = await Promise.all([getAdminOverview(range), money()]);
  const payment = paymentMode();
  const email = getEmailProvider();
  const maxDay = Math.max(1, ...o.daily.map((d) => d.salesCents));
  const queues = [
    { label: "Vendor applications", value: o.pendingVendors, href: "/admin/vendors?status=pending" },
    { label: "Products awaiting review", value: o.pendingProducts, href: "/admin/products?status=PENDING_REVIEW" },
    { label: "Refund requests", value: o.refundRequests, href: "/admin/refunds" },
    { label: "Payouts to process", value: o.pendingPayoutCount, href: "/admin/payouts", hint: o.pendingPayoutCount ? fmt(o.pendingPayoutCents) : undefined },
    { label: "Orders flagged for review", value: o.flaggedOrders, href: "/admin/orders?flagged=1" },
    { label: "Open support tickets", value: o.openTickets, href: "/admin/support" },
    { label: "Recruitment follow-ups due", value: o.followUpsDue, href: "/admin/recruitment?due=1" },
    { label: "Low-stock variants", value: o.lowStock, href: "/admin/products?lowStock=1" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Command center"
        description="Live figures from the marketplace database."
        actions={
          <nav aria-label="Date range" className="flex flex-wrap gap-1">
            {RANGES.map((r) => <Link key={r.k} href={`/admin?range=${r.k}`} aria-current={r.k === range.key ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-sm ${r.k === range.key ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}>{r.l}</Link>)}
          </nav>
        }
      />
      {(payment.mode !== "stripe" || !email.configured || !aiConfigured()) && (
        <Notice tone="warn" title="Integrations not yet live">
          <ul className="list-inside list-disc">
            {payment.mode === "sandbox" && <li>Payments use the <strong>sandbox simulator</strong> — no real money is collected. Add Stripe keys to go live.</li>}
            {payment.mode === "unavailable" && <li><strong>Checkout is disabled:</strong> {payment.reason}.</li>}
            {!email.configured && <li>No email provider is configured — {o.queuedNotifications} notifications are queued, not sent.</li>}
            {!aiConfigured() && <li>No AI model key — the shopping assistant runs in catalog-search mode and outreach drafts use templates.</li>}
          </ul>
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gross sales (paid)" value={fmt(o.grossSalesCents)} hint={`${o.orderCount} paid orders`} href="/admin/orders" />
        <Stat label="Marketplace commission" value={fmt(o.commissionCents)} hint="Net of refund reversals" href="/admin/reports" />
        <Stat label="Refunded" value={fmt(o.refundedCents)} href="/admin/refunds" />
        <Stat label="Active vendors" value={o.activeVendors} hint={`${o.publishedProducts} published products`} href="/admin/vendors" />
      </div>
      <Card title="Action queues">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {queues.map((q) => <Stat key={q.label} label={q.label} value={q.value} hint={q.hint} href={q.href} tone={q.value > 0 ? "warn" : undefined} />)}
        </div>
      </Card>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Daily paid sales">
          {o.daily.length === 0 ? <EmptyState title="No paid orders in this period" /> : (
            <ul className="space-y-1.5" aria-label="Daily sales">
              {o.daily.slice(-31).map((d) => (
                <li key={d.day} className="grid grid-cols-[5.5rem_1fr_6rem] items-center gap-2 text-xs">
                  <span className="text-muted">{d.day}</span>
                  <span className="h-3 rounded-full bg-brand-500" style={{ width: `${Math.max(2, (d.salesCents / maxDay) * 100)}%` }} aria-hidden />
                  <span className="text-right tabular-nums">{fmt(d.salesCents)} · {d.orders}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6">
          <Card title="Top vendors">
            {o.topVendors.length === 0 ? <p className="text-sm text-muted">No sales in this period.</p> : (
              <ol className="space-y-2 text-sm">
                {o.topVendors.map((v, i) => <li key={v.id} className="flex justify-between gap-2"><Link href={`/admin/vendors/${v.id}`} className="hover:underline">{i + 1}. {v.name}</Link><span className="tabular-nums">{fmt(v.grossCents)} <span className="text-muted">({fmt(v.commissionCents)})</span></span></li>)}
              </ol>
            )}
          </Card>
          <Card title="AI & recruitment">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">Assistant messages</dt><dd className="text-lg font-semibold">{o.aiMessages}</dd></div>
              <div><dt className="text-muted">Conversations</dt><dd className="text-lg font-semibold">{o.aiConversations}</dd></div>
              {["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "ONBOARDING", "CONVERTED"].map((s) => <div key={s}><dt className="text-muted capitalize">{s.toLowerCase()} leads</dt><dd className="text-lg font-semibold">{o.leads[s] ?? 0}</dd></div>)}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
