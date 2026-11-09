import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { ensureFoundingCampaign } from "@/features/vendor-acquisition/campaigns";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { AcquisitionConcierge } from "@/components/client/acquisition/concierge-panel";

export const metadata: Metadata = { title: "Vendor Acquisition" };

export default async function AcquisitionCommandCenter() {
  const actor = await requirePageActor("/admin/acquisition", "ADMIN");
  await ensureFoundingCampaign(actor);
  const metrics = await commandCenterMetrics(actor);
  const sources = discoverySourceStatuses();
  const o = metrics.overview;

  const tiles: { label: string; value: number | null; href: string }[] = [
    { label: "Discovered", value: o.totalDiscovered, href: "/admin/acquisition/pipeline" },
    { label: "Unique (with domain)", value: o.uniqueVendors, href: "/admin/acquisition/pipeline" },
    { label: "Verified", value: o.verifiedBusinesses, href: "/admin/acquisition/pipeline?q=" },
    { label: "Qualified", value: o.qualifiedLeads, href: "/admin/acquisition/pipeline" },
    { label: "Contactable", value: o.contactableLeads, href: "/admin/acquisition/pipeline" },
    { label: "Outreach pending", value: o.outreachPending, href: "/admin/acquisition/outreach" },
    { label: "Contacted", value: o.contactedLeads, href: "/admin/acquisition/pipeline" },
    { label: "Interested", value: o.interestedVendors, href: "/admin/acquisition/pipeline" },
    { label: "Catalogs requested", value: o.catalogsRequested, href: "/admin/acquisition/catalog" },
    { label: "Catalogs received", value: o.catalogsReceived, href: "/admin/acquisition/catalog" },
    { label: "Onboarding", value: o.vendorsInOnboarding, href: "/admin/acquisition/onboarding" },
    { label: "Approved", value: o.approvedVendors, href: "/admin/acquisition/pipeline" },
    { label: "Activated", value: o.activatedVendors, href: "/admin/acquisition/pipeline" },
    { label: "First orders", value: o.vendorsWithFirstOrders, href: "/admin/acquisition/analytics" },
    { label: "Rejected / DNC", value: o.rejectedOrDisqualified, href: "/admin/acquisition/pipeline" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor Acquisition"
        description="Command center for discovering, qualifying, and onboarding real vendors. Metrics are zero when the database is empty — never fabricated."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/acquisition/discover" className="rounded-full bg-brand-700 px-3 py-1.5 text-sm text-white">
              Discover
            </Link>
            <Link href="/admin/acquisition/pipeline" className="rounded-full border border-line bg-white px-3 py-1.5 text-sm">
              Pipeline
            </Link>
            <Link href="/founding-sellers" className="rounded-full border border-line bg-white px-3 py-1.5 text-sm">
              Landing
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="rounded-2xl border border-line bg-white/80 p-4 hover:bg-sand/40">
            <div className="text-2xl font-semibold tabular-nums">{t.value ?? "—"}</div>
            <div className="mt-1 text-xs text-muted">{t.label}</div>
          </Link>
        ))}
      </div>

      <Card title="Acquisition funnel">
        {metrics.funnel.every((f) => f.count === 0) ? (
          <EmptyState title="No leads yet" description="Start with Discover Vendors, inbound Founding Seller applications, or manual URL research." />
        ) : (
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.funnel.map((f) => (
              <li key={f.label}>
                <Link href={`/admin/acquisition/pipeline`} className="block rounded-xl border border-line bg-sand/40 px-3 py-3 hover:bg-sand">
                  <div className="text-lg font-semibold tabular-nums">{f.count}</div>
                  <div className="text-sm">{f.label}</div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Discovery sources">
          <ul className="space-y-2 text-sm">
            {sources.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 rounded-xl border border-line px-3 py-2">
                <div>
                  <div className="font-medium">{s.label}</div>
                  {!s.available && s.reason && <div className="text-xs text-muted">{s.reason}</div>}
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${s.available ? "bg-ok-50 text-ok-700" : "bg-sand text-muted"}`}>
                  {s.available ? "Ready" : "Blocked"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <AcquisitionConcierge />
      </div>

      <Card title="Analytics (persisted only)">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <div>
            <dt className="text-muted">Outreach response rate</dt>
            <dd className="font-semibold">{metrics.analytics.outreachResponseRatePct == null ? "—" : `${metrics.analytics.outreachResponseRatePct}%`}</dd>
          </div>
          <div>
            <dt className="text-muted">Catalog acceptance</dt>
            <dd className="font-semibold">{metrics.analytics.catalogAcceptanceRatePct == null ? "—" : `${metrics.analytics.catalogAcceptanceRatePct}%`}</dd>
          </div>
          <div>
            <dt className="text-muted">First-order activation</dt>
            <dd className="font-semibold">{metrics.analytics.firstOrderActivationRatePct == null ? "—" : `${metrics.analytics.firstOrderActivationRatePct}%`}</dd>
          </div>
          <div>
            <dt className="text-muted">Avg onboarding duration</dt>
            <dd className="font-semibold">
              {metrics.analytics.averageOnboardingDurationMs == null
                ? "—"
                : `${Math.round(metrics.analytics.averageOnboardingDurationMs / 86_400_000)}d`}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Vendor acquisition cost</dt>
            <dd className="font-semibold">—</dd>
            <p className="text-xs text-muted">Requires spend tracking (not configured).</p>
          </div>
        </dl>
        {metrics.analytics.bySource.length === 0 ? (
          <div className="mt-4">
            <Notice tone="neutral">No source attribution yet.</Notice>
          </div>
        ) : (
          <ul className="mt-4 space-y-1 text-sm">
            {metrics.analytics.bySource.map((s) => (
              <li key={s.source} className="flex justify-between border-b border-line py-1">
                <span>{s.source}</span>
                <span className="tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
