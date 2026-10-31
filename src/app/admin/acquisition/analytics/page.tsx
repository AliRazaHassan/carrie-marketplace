import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Acquisition analytics" };

export default async function AnalyticsPage() {
  const actor = await requirePageActor("/admin/acquisition/analytics", "ADMIN");
  const metrics = await commandCenterMetrics(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Analytics" description="All figures from persisted records. Zeros when empty." />
      <Card title="Conversion by funnel stage">
        {metrics.analytics.conversionRatePerStage.every((s) => s.count === 0) ? (
          <EmptyState title="No data" description="Metrics appear as leads move through the pipeline." />
        ) : (
          <ul className="space-y-2 text-sm">
            {metrics.analytics.conversionRatePerStage.map((s) => (
              <li key={s.stage} className="flex justify-between border-b border-line py-2">
                <span>{s.stage}</span>
                <span className="tabular-nums">{s.count}{s.conversionFromPreviousPct != null ? ` · ${s.conversionFromPreviousPct}% from prior` : ""}</span>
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
