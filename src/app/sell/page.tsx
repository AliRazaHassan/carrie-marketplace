import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getActor } from "@/lib/auth/server";
import { hashToken } from "@/lib/auth/tokens";
import { first, getPageSettings } from "@/lib/page-data";
import { bpsToPercentLabel } from "@/lib/money";
import { ButtonLink, Notice } from "@/components/ui";
import { VendorApplyForm } from "@/components/client/vendor-apply-form";

export const metadata: Metadata = { title: "Sell with us", alternates: { canonical: "/sell" } };

export default async function SellPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const invite = first(sp.invite);
  const [actor, settings, categories, defaultRule] = await Promise.all([
    getActor(),
    getPageSettings(),
    db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: { sortOrder: "asc" }, select: { name: true } }),
    db.commissionRule.findFirst({ where: { scope: "DEFAULT", isActive: true }, select: { rateBps: true } }),
  ]);
  const inviteRow = invite ? await db.vendorInvite.findUnique({ where: { tokenHash: hashToken(invite) }, select: { email: true, usedAt: true, expiresAt: true } }) : null;
  const inviteValid = !!inviteRow && !inviteRow.usedAt && inviteRow.expiresAt > new Date();

  return (
    <div className="container-page py-10">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">Sell on {settings.marketplaceName}</p>
          <h1 className="mt-2 text-4xl font-semibold leading-tight">Open your shop to a new audience</h1>
          <ul className="mt-6 space-y-4 text-ink-soft">
            <li><strong className="text-ink">Your own storefront</strong> with your logo, story and products.</li>
            <li><strong className="text-ink">Shared checkout</strong> — customers buy from several shops in one payment.</li>
            <li><strong className="text-ink">Transparent earnings</strong> — every sale shows the marketplace commission and your net earnings.</li>
            <li><strong className="text-ink">Reviewed applications</strong> — we approve every shop to keep quality high.</li>
          </ul>
          <div className="mt-6 rounded-2xl bg-sand p-4 text-sm">
            <div className="font-semibold">Commission</div>
            <p className="text-muted">
              {defaultRule ? `Standard commission is ${bpsToPercentLabel(defaultRule.rateBps)} of item sales. Shipping fees go to you.` : "Commission rates are confirmed during review."} Payouts are made after a {settings.payoutHoldDays}-day hold.
            </p>
          </div>
        </div>
        <div className="card p-6 sm:p-8">
          {invite && (inviteValid ? <div className="mb-4"><Notice tone="ok" title="You were invited">This application will be linked to your invitation.</Notice></div> : <div className="mb-4"><Notice tone="warn">This invitation link has expired or was already used. You can still apply below.</Notice></div>)}
          {actor && actor.role !== "CUSTOMER" ? (
            <div>
              <h2 className="text-xl font-semibold">{actor.role === "VENDOR" ? "You already have a vendor account" : "Admins cannot apply as vendors"}</h2>
              {actor.role === "VENDOR" && <div className="mt-4"><ButtonLink href="/vendor">Go to vendor dashboard</ButtonLink></div>}
            </div>
          ) : (
            <>
              <h2 className="text-xl font-semibold">Vendor application</h2>
              <p className="mb-6 mt-1 text-sm text-muted">{actor ? `Applying as ${actor.email}. Your customer account will become a vendor account.` : "Creates your seller account. Already a customer? Sign in first to use the same account."}</p>
              <VendorApplyForm signedIn={!!actor} categories={categories.map((c) => c.name)} inviteToken={inviteValid ? invite : undefined} inviteEmail={inviteValid ? inviteRow?.email : undefined} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
