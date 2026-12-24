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
      <section className="container-page grid gap-10 py-12 sm:py-16 lg:min-h-[74vh] lg:grid-cols-[1fr_0.9fr] lg:items-center lg:gap-14 lg:py-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">{settings.marketplaceName}</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-[1.05] sm:text-5xl">Founding Sellers</h1>
          <p className="mt-4 max-w-lg text-lg leading-7 text-ink-soft">
            Join selected early partners building the catalog before launch — keep your existing channels, list with us, and ship on your terms.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#apply" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
              {live ? "Apply now" : "Application status"}
            </a>
            {live ? (
              <a href="#apply" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
                Jump to form
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600">
                Applications opening soon
              </span>
            )}
          </div>
        </div>

        <div role="img" aria-label={`${settings.marketplaceName} founding seller preview`} className="relative isolate flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[24px] bg-[#14243a] p-6 text-white shadow-[0_22px_60px_rgba(15,23,42,0.16)] sm:min-h-[360px] sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[#7187aa]/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-20 -z-10 h-64 w-64 rounded-full bg-[#c89654]/25 blur-3xl" />
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-300">{settings.marketplaceName}</p>
              <p className="mt-2 text-xl font-semibold sm:text-2xl">Your next sales channel</p>
            </div>
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white">Founding partner</span>
          </div>
          <div className="mt-10 grid grid-cols-[1fr_auto] items-end gap-4">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm sm:p-5">
              <p className="text-xs font-medium text-slate-300">A simple path to launch</p>
              <div className="mt-4 flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-900">1</span>
                <div><p className="text-sm font-semibold text-white">Apply once</p><p className="mt-0.5 text-xs text-slate-300">Tell us about your shop</p></div>
              </div>
              <div className="my-2 ml-4 h-5 border-l border-white/25" />
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d8b889] text-sm font-bold text-slate-900">2</span>
                <div><p className="text-sm font-semibold text-white">Choose how to sell</p><p className="mt-0.5 text-xs text-slate-300">Your shop, your fulfillment terms</p></div>
              </div>
            </div>
            <div className="hidden rounded-2xl bg-white p-4 text-slate-900 shadow-xl sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Seller setup</p>
              <div className="mt-3 flex h-16 w-16 items-center justify-center rounded-xl bg-[#f3eee6] text-2xl">✦</div>
              <p className="mt-3 text-xs font-semibold">Built with partners</p>
            </div>
          </div>
        </div>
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
            <p id="privacy" className="mt-2 scroll-mt-6 text-ink-soft">Privacy: we use your details to evaluate partnership fit and contact you about onboarding if you consent.</p>
          </div>
          <div className="card p-6 sm:p-8">
            <FoundingApplyForm referralCode={ref} campaignLive={live} />
          </div>
        </div>
      </section>
    </div>
  );
}
