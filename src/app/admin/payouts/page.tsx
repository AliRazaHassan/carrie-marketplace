import { parseRange } from "@/features/admin/overview";
import type { Metadata } from "next";
import Link from "next/link";
import type { PayoutStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first, money } from "@/lib/page-data";
import { EmptyState, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Payouts" };
const TABS: { key: string; label: string; statuses: PayoutStatus[] }[] = [
  { key: "open", label: "To process", statuses: ["PENDING", "APPROVED"] },
  { key: "paid", label: "Paid", statuses: ["PAID"] },
  {
    key: "closed",
    label: "Failed / cancelled",
    statuses: ["FAILED", "CANCELLED"],
  },
];

export default async function AdminPayouts({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tabKey = first(sp.tab);
  const page = Math.min(
    100000,
    Math.max(1, Math.floor(Number(first(sp.page)) || 1)),
  );
  const range = parseRange({ range: first(sp.range) ?? "all" });
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const [payouts, fmt] = await Promise.all([
    db.payout.findMany({
      where: {
        status: { in: tab.statuses },
        createdAt: { gte: range.from, lte: range.to },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      skip: (page - 1) * 50,
      include: {
        vendor: {
          select: {
            id: true,
            name: true,
            supportEmail: true,
            businessName: true,
          },
        },
      },
    }),
    money(),
  ]);
  const transfers = await db.connectTransfer.findMany({
    where: { createdAt: { gte: range.from, lte: range.to } },
    orderBy: { createdAt: "desc" },
    take: 50,
    skip: (page - 1) * 50,
  });
  const banks = await db.connectBankPayout.findMany({
    where: { updatedAt: { gte: range.from, lte: range.to } },
    orderBy: { updatedAt: "desc" },
    take: 50,
    skip: (page - 1) * 50,
  });
  return (
    <div>
      <PageHeader title="Payouts" />
      <nav className="mb-4 flex flex-wrap gap-4" aria-label="Payout date range">
        {["7d", "30d", "90d", "365d", "all"].map((k) => (
          <Link
            key={k}
            href={`/admin/payouts?tab=${tab.key}&range=${k}`}
            className="underline"
          >
            {k}
          </Link>
        ))}
        <Link href="/admin/reports" className="underline">
          Export payout reports
        </Link>
      </nav>
      <div className="mb-4">
        <Notice tone="warn" title="Manual payouts">
          This section records transfers made outside Stripe Connect. Send the
          transfer through your bank or payment service, then record the
          reference here. “Paid” means a transfer was recorded by an
          administrator — not an automatic transfer.
        </Notice>
      </div>
      <details className="card mb-4 p-4">
        <summary className="cursor-pointer font-semibold">
          Automatic Stripe transfers and bank deposits
        </summary>
        <div className="table-wrap mt-4">
          <table className="table">
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id}>
                  <td>{t.vendorId}</td>
                  <td>
                    {fmt(t.amountCents)} {t.live ? "live" : "test"}
                  </td>
                  <td>
                    {t.status}
                    {t.lastError && <p>{t.lastError}</p>}
                  </td>
                  <td>{t.providerRef ?? "—"}</td>
                </tr>
              ))}
              {banks.map((p) => (
                <tr key={p.id}>
                  <td>{p.vendorId}</td>
                  <td>{fmt(p.amountCents)}</td>
                  <td>Bank: {p.status} ({p.live ? "live" : "test"})</td>
                  <td>{p.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <nav className="mb-4 flex gap-1" aria-label="Filter payouts">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/payouts?tab=${t.key}&range=${range.key}`}
            className={`rounded-full px-3 py-1.5 text-sm ${t.key === tab.key ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {payouts.length === 0 ? (
        <EmptyState title="No payouts here" />
      ) : (
        <ul className="space-y-3">
          {payouts.map((p) => {
            const url = `/api/admin/payouts/${p.id}`;
            return (
              <li key={p.id} className="card p-4" data-testid="payout-row">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="text-sm">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={p.status} />
                      <span className="text-lg font-semibold">
                        {fmt(p.amountCents)}
                      </span>
                    </div>
                    <div className="mt-1">
                      <Link
                        href={`/admin/vendors/${p.vendor.id}`}
                        className="font-medium hover:underline"
                      >
                        {p.vendor.name}
                      </Link>{" "}
                      · {p.vendor.businessName} · requested{" "}
                      {dateFmt(p.createdAt)}
                    </div>
                    {p.reference && (
                      <div className="text-muted">
                        Recorded {p.method.replace("_", " ").toLowerCase()} ref{" "}
                        {p.reference} on {dateFmt(p.paidAt)}
                      </div>
                    )}
                    {p.note && <div className="text-muted">Note: {p.note}</div>}
                    {p.failureReason && (
                      <div className="text-danger-600">{p.failureReason}</div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.status === "PENDING" && (
                      <ActionButton
                        url={url}
                        body={{ action: "approve" }}
                        variant="primary"
                        success="Payout approved — send the transfer, then record it"
                      >
                        Approve
                      </ActionButton>
                    )}
                    {(p.status === "PENDING" || p.status === "APPROVED") && (
                      <>
                        <ActionButton
                          url={url}
                          body={{ action: "mark_failed" }}
                          success="Payout marked failed"
                          confirm={{
                            title: "Mark payout as failed?",
                            message:
                              "The amount returns to the vendor's available balance.",
                            requireReason: true,
                            confirmLabel: "Mark failed",
                          }}
                        >
                          Mark failed
                        </ActionButton>
                        <ActionButton
                          url={url}
                          body={{ action: "cancel" }}
                          variant="ghost"
                          success="Payout cancelled"
                          confirm={{
                            title: "Cancel payout?",
                            message:
                              "The amount returns to the vendor's available balance.",
                            requireReason: true,
                            confirmLabel: "Cancel payout",
                          }}
                        >
                          Cancel
                        </ActionButton>
                      </>
                    )}
                  </div>
                </div>
                {p.status === "APPROVED" && (
                  <div className="mt-4 rounded-xl border border-line p-4">
                    <div className="mb-2 text-sm font-semibold">
                      Record a transfer you already made
                    </div>
                    <JsonForm
                      url={`${url}/record-payment`}
                      columns={2}
                      fields={[
                        {
                          name: "method",
                          label: "Method",
                          kind: "select",
                          options: [
                            { value: "BANK_TRANSFER", label: "Bank transfer" },
                            { value: "PAYPAL", label: "PayPal" },
                            { value: "CHECK", label: "Check" },
                            { value: "OTHER", label: "Other" },
                          ],
                        },
                        {
                          name: "reference",
                          label: "Transfer reference",
                          required: true,
                        },
                        { name: "note", label: "Note", wide: true },
                      ]}
                      submitLabel="Record payment (manual)"
                      success="Transfer recorded and vendor notified"
                      testId="record-payout"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <nav className="mt-5 flex gap-4" aria-label="Payout history pages">
        {page > 1 && (
          <Link
            href={`/admin/payouts?tab=${tab.key}&range=${range.key}&page=${page - 1}`}
          >
            Previous
          </Link>
        )}
        {(payouts.length === 50 ||
          transfers.length === 50 ||
          banks.length === 50) && (
          <Link
            href={`/admin/payouts?tab=${tab.key}&range=${range.key}&page=${page + 1}`}
          >
            Next
          </Link>
        )}
      </nav>
    </div>
  );
}
