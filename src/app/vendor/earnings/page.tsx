import Link from "next/link";
import { parseRange } from "@/features/admin/overview";
import { ConnectPayoutPanel } from "@/components/connect-payout-panel";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { dateFmt, getPageSettings, money } from "@/lib/page-data";
import { getVendorBalance } from "@/features/payouts/service";
import {
  Card,
  EmptyState,
  Notice,
  PageHeader,
  Stat,
  StatusBadge,
} from "@/components/ui";
import { PayoutRequestForm } from "@/components/client/payout-request";

export const metadata: Metadata = { title: "Earnings & payouts" };

export default async function VendorEarnings({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const range = parseRange({ range: sp.range ?? "all" });
  const page = Math.min(100000, Math.max(1, Math.floor(Number(sp.page) || 1)));
  const actor = await requireOperatingVendorPage("/vendor/earnings");
  const settings = await getPageSettings();
  const [balance, fmt, payouts, ledger] = await Promise.all([
    getVendorBalance(actor.vendorId),
    money(),
    db.payout.findMany({
      where: {
        vendorId: actor.vendorId,
        createdAt: { gte: range.from, lte: range.to },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      skip: (page - 1) * 25,
    }),
    db.vendorLedgerEntry.findMany({
      where: {
        vendorId: actor.vendorId,
        createdAt: { gte: range.from, lte: range.to },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      skip: (page - 1) * 50,
    }),
  ]);
  const openPayout =
    (await db.payout.count({
      where: {
        vendorId: actor.vendorId,
        status: { in: ["PENDING", "APPROVED"] },
      },
    })) > 0;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Earnings & payouts"
        description={`Earnings clear ${settings.payoutHoldDays} days after payment. Minimum payout ${fmt(settings.minimumPayoutCents)}.`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Available for payout"
          value={fmt(balance.availableCents)}
        />
        <Stat
          label="Clearing"
          value={fmt(balance.pendingClearanceCents)}
          hint="Within hold period"
        />
        <Stat
          label="Requested / approved"
          value={fmt(balance.reservedForPayoutsCents)}
        />
        <Stat label="Paid out (lifetime)" value={fmt(balance.paidOutCents)} />
      </div>
      <nav className="flex flex-wrap gap-4" aria-label="Earnings date range">
        {["7d", "30d", "90d", "365d", "all"].map((k) => (
          <Link
            key={k}
            href={`/vendor/earnings?range=${k}`}
            aria-current={range.key === k ? "page" : undefined}
            className="underline"
          >
            {k}
          </Link>
        ))}
        <Link
          href={`/api/vendor/reports/ledger?range=${range.key}`}
          className="underline"
        >
          Export ledger CSV
        </Link>
        <Link href="/api/vendor/reports/payouts" className="underline">
          Export payouts CSV
        </Link>
      </nav>
      <ConnectPayoutPanel vendorId={actor.vendorId} />
      <Card title="Request a manual payout">
        <Notice tone="neutral">
          Payouts are sent manually by the marketplace team using the payout
          details agreed with you. A payout shows “Paid” only after the team
          records the transfer reference.
        </Notice>
        <div className="mt-4">
          {openPayout ? (
            <p className="text-sm text-muted">
              You have a payout in progress. You can request another once it is
              completed.
            </p>
          ) : balance.availableCents < settings.minimumPayoutCents ? (
            <p className="text-sm text-muted">
              Your available balance is below the minimum payout.
            </p>
          ) : (
            <PayoutRequestForm
              maxCents={balance.availableCents}
              minCents={settings.minimumPayoutCents}
              currency={settings.currency}
            />
          )}
        </div>
      </Card>
      <Card title="Payouts">
        {payouts.length === 0 ? (
          <EmptyState title="No payouts yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Requested</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td>{dateFmt(p.createdAt)}</td>
                    <td className="tabular-nums">{fmt(p.amountCents)}</td>
                    <td>
                      <StatusBadge status={p.status} />
                      {p.failureReason && (
                        <div className="text-xs text-danger-600">
                          {p.failureReason}
                        </div>
                      )}
                    </td>
                    <td className="text-muted">
                      {p.reference ?? "—"}
                      {p.paidAt ? ` · ${dateFmt(p.paidAt)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={`Ledger · page ${page}`}>
        {ledger.length === 0 ? (
          <EmptyState
            title="No ledger entries yet"
            description="Entries appear when an order is paid."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Gross</th>
                  <th>Commission</th>
                  <th>Net</th>
                  <th>Clears</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((l) => (
                  <tr key={l.id}>
                    <td>{dateFmt(l.createdAt)}</td>
                    <td>
                      <span className="text-xs font-medium">{l.type}</span>
                      {l.memo && (
                        <div className="text-xs text-muted">{l.memo}</div>
                      )}
                    </td>
                    <td className="tabular-nums">{fmt(l.grossCents)}</td>
                    <td className="tabular-nums text-muted">
                      {fmt(l.commissionCents)}
                    </td>
                    <td
                      className={`tabular-nums font-medium ${l.netCents < 0 ? "text-danger-600" : ""}`}
                    >
                      {fmt(l.netCents)}
                    </td>
                    <td className="text-muted">{dateFmt(l.availableAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <nav aria-label="History pages" className="flex gap-5">
        {page > 1 && (
          <Link href={`/vendor/earnings?range=${range.key}&page=${page - 1}`}>
            Previous
          </Link>
        )}
        {(ledger.length === 50 || payouts.length === 25) && (
          <Link href={`/vendor/earnings?range=${range.key}&page=${page + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </div>
  );
}
