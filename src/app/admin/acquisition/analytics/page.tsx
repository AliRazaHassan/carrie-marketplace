import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { deliveryReport } from "@/features/vendor-acquisition/work-queue";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Acquisition analytics" };

export default async function AnalyticsPage() {
  const actor = await requirePageActor("/admin/acquisition/analytics", "ADMIN");
  const [metrics, report] = await Promise.all([commandCenterMetrics(actor), deliveryReport()]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Analytics" description="Current-stage counts are not historical conversions. Figures come from recorded activity." />
      <Card title="Outreach delivery · last 30 days">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[["Provider accepted",report.accepted],["Confirmed delivered",report.delivered],["Bounced",report.bounced],["Complaints",report.complained],["Delayed",report.delayed],["Failed",report.failed],["Unconfirmed / unresolved",report.unresolved],["Linked inbound messages",report.inbound],["Manual records",report.manual]].map(([label,value])=><div className="rounded-xl border border-line p-3" key={label}><div className="text-xs text-muted">{label}</div><div className="mt-1 text-2xl font-bold tabular-nums">{value}</div></div>)}
        </div><p className="mt-3 text-xs text-muted">These are message-level counts, not sales. Accepted messages are not necessarily delivered. Incoming messages may relate to an earlier send. SMTP needs separate delivery verification.</p>
      </Card>
      <Card title="Current pipeline stages">
        {metrics.analytics.conversionRatePerStage.every((s) => s.count === 0) ? (
          <EmptyState title="No data" description="Metrics appear as leads move through the pipeline." />
        ) : (
          <ul className="space-y-2 text-sm">
            {metrics.analytics.conversionRatePerStage.map((s) => (
              <li key={s.stage} className="flex justify-between border-b border-line py-2">
                <span>{s.stage}</span>
                <span className="tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By source">
          <ul className="space-y-1 text-sm">{metrics.analytics.bySource.map((s) => <li key={s.source} className="flex justify-between"><span>{s.source}</span><span>{s.count}</span></li>)}</ul>
        </Card>
        <Card title="By category">
          {metrics.analytics.byCategory.length === 0 ? <p className="text-sm text-muted">No categorized leads.</p> : (
            <ul className="space-y-1 text-sm">{metrics.analytics.byCategory.map((s) => <li key={s.category} className="flex justify-between"><span>{s.category}</span><span>{s.count}</span></li>)}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
