import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { first, getPageSettings } from "@/lib/page-data";
import { FoundingApplyForm } from "@/components/client/acquisition/founding-apply-form";
import { FOUNDING_CAMPAIGN_SLUG, PROPOSED_FOUNDING_INCENTIVES } from "@/features/vendor-acquisition/campaigns";

export const metadata: Metadata = { title: "Founding Sellers" };

export default async function FoundingSellersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ref = first(sp.ref);
  const [settings, campaign] = await Promise.all([
    getPageSettings(),
    db.recruitmentCampaign.findUnique({ where: { slug: FOUNDING_CAMPAIGN_SLUG } }),
  ]);
  const defaultRule = null as { rateBps: number } | null;

  const live = !!campaign && campaign.status === "LIVE" && campaign.landingEnabled && campaign.commercialApproved;
  const incentives = (campaign?.incentivesJson as { key: string; label: string; approved: boolean }[] | null) ?? PROPOSED_FOUNDING_INCENTIVES;
  const approvedIncentives = incentives.filter((i) => i.approved);
  const showProposed = !live;

  return (
    <div className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(1200px 500px at 10% -10%, rgba(161,98,7,0.18), transparent 55%), radial-gradient(900px 480px at 90% 0%, rgba(15,23,42,0.12), transparent 50%), linear-gradient(180deg, #f7f3eb 0%, #f6f5f2 40%, #eef2f6 100%)",
        }}
      />
      <section className="container-page grid min-h-[88vh] items-end gap-10 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-600">{settings.marketplaceName}</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-[1.05] sm:text-5xl">Founding Sellers</h1>
          <p className="mt-4 max-w-lg text-lg text-ink-soft">
            Join selected early partners building the catalog before launch — keep your existing channels, list with us, and ship on your terms.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#apply" className="rounded-full bg-brand-700 px-5 py-2.5 text-sm font-medium text-white">
              {live ? "Apply now" : "Application status"}
            </a>
            {live ? (
              <a href="#apply" className="rounded-full border border-brand-700/20 bg-white/70 px-5 py-2.5 text-sm font-medium backdrop-blur">
                Jump to form
              </a>
            ) : (
              <span className="rounded-full border border-line bg-white/70 px-5 py-2.5 text-sm font-medium text-muted">
                Applications opening soon
              </span>
            )}
          </div>
        </div>
        <div
          className="min-h-[280px] rounded-[2rem] border border-white/50 shadow-[0_30px_80px_rgba(15,23,42,0.12)]"
          style={{
            background:
              "linear-gradient(145deg, #0f172a 0%, #334155 48%, #a16207 140%), radial-gradient(circle at 30% 20%, rgba(255,255,255,0.18), transparent 45%)",
          }}
          role="img"
          aria-label="Marketplace atmosphere"
        />
      </section>

      <section className="container-page py-16">
        <h2 className="text-3xl font-semibold">How selling works</h2>
        <p className="mt-2 max-w-2xl text-ink-soft">Customers buy across shops in one checkout. You fulfill your items, earn net of marketplace commission, and request payouts after the hold period.</p>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            ["Apply & verify", "Share your business details. We review every shop for fit and legitimacy."],
            ["List products", "Upload your catalog or partner with us on a managed listing model."],
            ["Fulfill & get paid", "Ship orders with tracking. Earnings land in the vendor ledger."],
          ].map(([t, d]) => (
            <li key={t}>
              <h3 className="text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-sm text-ink-soft">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page py-16">
        <h2 className="text-3xl font-semibold">Founding Seller benefits</h2>
        {showProposed ? (
          <p className="mt-2 max-w-2xl text-sm text-accent-600">
            Proposed launch incentives (not an offer until commercially approved and the campaign is live):
          </p>
        ) : (
          <p className="mt-2 max-w-2xl text-ink-soft">Approved benefits for eligible partners in this cohort:</p>
        )}
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {(showProposed ? incentives : approvedIncentives).map((i) => (
            <li key={i.key} className="rounded-2xl border border-line bg-white/70 px-4 py-3 text-sm">
              {i.label}
              {showProposed && !i.approved ? <span className="ml-2 text-xs text-muted">(proposed)</span> : null}
            </li>
          ))}
          {!showProposed && approvedIncentives.length === 0 ? (
            <li className="text-sm text-muted">Benefits will appear here once commercial terms are approved.</li>
          ) : null}
        </ul>
      </section>

      <section className="container-page grid gap-10 py-16 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-semibold">Marketplace vs managed listing</h2>
          <p className="mt-3 text-ink-soft">
            <strong className="text-ink">Marketplace seller:</strong> you own the storefront, inventory, and shipping.
          </p>
          <p className="mt-3 text-ink-soft">
            <strong className="text-ink">Supplier-fulfilled:</strong> with permission, we may list your catalog and route eligible orders to you under a written partnership — supplier payout is separate from marketplace commission.
          </p>
        </div>
        <div>
          <h2 className="text-3xl font-semibold">Payouts & shipping</h2>
          <p className="mt-3 text-ink-soft">
            Standard commission today is {defaultRule ? `${(defaultRule.rateBps / 100).toFixed(2)}%` : "set during review"} of item sales unless a commercially approved campaign override applies. Shipping fees typically accrue to you. Payouts follow a {settings.payoutHoldDays}-day hold after clearance.
          </p>
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-3xl font-semibold">FAQ</h2>
        <dl className="mt-6 space-y-4">
          {[
            ["Do I need exclusivity?", "No exclusivity is proposed for Founding Sellers unless separately contracted."],
            ["Is there buyer demand already?", "We are pre-launch. We do not invent traffic, sales, or reviews."],
            ["How do I opt out of email?", "Reply to any message or tell us during review — we suppress contacts on request."],
          ].map(([q, a]) => (
            <div key={q} className="border-b border-line pb-4">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 text-sm text-ink-soft">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="apply" className="container-page py-16">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-semibold">Apply</h2>
            <p className="mt-2 text-ink-soft">Privacy: we use your details to evaluate partnership fit and contact you about onboarding if you consent.</p>
          </div>
          <div className="card p-6 sm:p-8">
            <FoundingApplyForm referralCode={ref} campaignLive={live} />
          </div>
        </div>
      </section>
    </div>
  );
}
