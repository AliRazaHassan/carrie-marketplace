import type { Metadata } from "next";
import Link from "next/link";
import { first } from "@/lib/page-data";
import { parseRange } from "@/features/admin/overview";
import { buttonClass, Card, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Reports" };

const REPORTS = [
  {
    type: "connect-transfers",
    title: "Stripe Connect transfers",
    description:
      "Platform-to-connected-account transfers. These are separate from bank deposits.",
  },
  {
    type: "bank-payouts",
    title: "Connected bank payouts",
    description: "Bank payout events and their current status.",
  },
  {
    type: "orders",
    title: "Orders",
    description: "Every order with status, totals, shipping, tax and refunds.",
  },
  {
    type: "commissions",
    title: "Commissions by vendor",
    description:
      "Gross sales, marketplace commission and vendor net from the ledger (refunds included).",
  },
  {
    type: "payouts",
    title: "Payouts",
    description:
      "Payout requests and manually recorded payments with references.",
  },
  {
    type: "reconciliation",
    title: "Payment reconciliation",
    description:
      "Each payment attempt matched against its order total — rows marked NO need attention.",
  },
];
const RANGES = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
  ["365d", "12 months"],
  ["all", "All time"],
] as const;

export default async function AdminReports({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const range = parseRange({ range: first((await searchParams).range) });
  return (
    <div>
      <PageHeader
        title="Reports"
        description="CSV exports generated live from the database. Amounts are in major currency units."
      />
      <nav className="mb-4 flex flex-wrap gap-1" aria-label="Date range">
        {RANGES.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/reports?range=${k}`}
            className={`rounded-full px-3 py-1.5 text-sm ${range.key === k ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map((r) => (
          <Card key={r.type} title={r.title}>
            <p className="mb-3 text-sm text-muted">{r.description}</p>
            <a
              href={`/api/admin/reports/${r.type}?range=${range.key}`}
              className={buttonClass("secondary", "sm")}
              download
            >
              Download CSV
            </a>
          </Card>
        ))}
      </div>
    </div>
  );
}
