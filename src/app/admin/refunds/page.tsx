import type { Metadata } from "next";
import Link from "next/link";
import type { RefundStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first, money } from "@/lib/page-data";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "Refunds" };
const TABS: { key: string; label: string; statuses: RefundStatus[] }[] = [
  { key: "open", label: "Needs action", statuses: ["REQUESTED", "FAILED", "APPROVED"] },
  { key: "processed", label: "Processed", statuses: ["PROCESSED"] },
  { key: "rejected", label: "Rejected", statuses: ["REJECTED"] },
];

export default async function AdminRefunds({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const focus = first(sp.focus);
  const tab = TABS.find((t) => t.key === first(sp.tab)) ?? TABS[0];
  const [refunds, fmt] = await Promise.all([
    db.refund.findMany({ where: focus ? { id: focus } : { status: { in: tab.statuses } }, orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { number: true, email: true } }, vendorOrder: { select: { vendor: { select: { name: true } }, status: true, items: { select: { id: true, titleSnapshot: true, variantSnapshot: true } } } } } }),
    money(),
  ]);
  return (
    <div>
      <PageHeader title="Refunds" description="Approving sends the refund to the payment provider. Amounts are computed by the server from the original order." />
      <nav className="mb-4 flex gap-1" aria-label="Filter refunds">
        {TABS.map((t) => <Link key={t.key} href={`/admin/refunds?tab=${t.key}`} className={`rounded-full px-3 py-1.5 text-sm ${!focus && t.key === tab.key ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>{t.label}</Link>)}
      </nav>
      {refunds.length === 0 ? <EmptyState title="No refunds here" /> : (
        <ul className="space-y-3">
          {refunds.map((r) => {
            const lines = (r.items as { orderItemId: string; quantity: number }[]).map((x) => {
              const it = r.vendorOrder?.items.find((i) => i.id === x.orderItemId);
              return `${x.quantity} × ${it ? `${it.titleSnapshot} (${it.variantSnapshot})` : "item"}`;
            });
            const url = `/api/admin/refunds/${r.id}`;
            return (
              <li key={r.id} className="card p-4" data-testid="refund-row">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="text-sm">
                    <div className="flex flex-wrap items-center gap-2"><StatusBadge status={r.status} /><span className="font-semibold">{fmt(r.amountCents)}</span><span className="text-muted">{r.kind.toLowerCase()}</span></div>
                    <div className="mt-1"><Link href={`/admin/orders/${r.order.number}`} className="font-medium hover:underline">{r.order.number}</Link> · {r.vendorOrder?.vendor.name} · {r.order.email} · {dateFmt(r.createdAt, true)}</div>
                    <div className="text-muted">{lines.join(", ")}</div>
                    <div className="mt-1">“{r.reason}”</div>
                    <div className="mt-1 text-xs text-muted">Items {fmt(r.itemsCents)} · shipping {fmt(r.shippingCents)} · tax {fmt(r.taxCents)} · commission reversed {fmt(r.commissionReversalCents)} · vendor debit {fmt(r.vendorDebitCents)} · restock {r.restock ? "yes" : "no"}</div>
                    {r.failureReason && <div className="mt-1 text-xs text-danger-600">Refund status: {r.failureReason}</div>}
                    {r.decisionNote && <div className="mt-1 text-xs text-muted">Decision note: {r.decisionNote}</div>}
                  </div>
                  {r.status === "APPROVED" && <div className="space-y-2 text-sm">
                    <p className="max-w-xs text-muted">Awaiting provider confirmation or recovery. Accounting updates only after success is confirmed.</p>
                    <ActionButton url={`${url}/reconcile`} success="Refund status checked. Review the updated status below.">Check refund status</ActionButton>
                  </div>}
                  {["REQUESTED", "FAILED"].includes(r.status) && (
                    <div className="flex flex-wrap gap-2">
                      <ActionButton url={url} body={{ decision: "approve", restock: r.restock }} variant="primary" success="Refund approved and sent to the payment provider" confirm={{ title: `Refund ${fmt(r.amountCents)}?`, message: `This sends a refund to the customer's original payment method${r.restock ? " and returns items to stock" : ""}. The vendor's balance is debited ${fmt(r.vendorDebitCents)}.`, confirmLabel: r.status === "FAILED" ? "Retry refund" : "Approve & refund" }}>
                        {r.status === "FAILED" ? "Retry" : "Approve"}
                      </ActionButton>
                      {["REQUESTED", "FAILED"].includes(r.status) && <ActionButton url={url} body={{ decision: "reject" }} variant="danger" success="Refund request rejected" confirm={{ title: "Reject this request?", message: "The customer will see your note.", confirmLabel: "Reject", requireReason: true, reasonKey: "note", reasonLabel: "Note to the customer" }}>{r.status === "FAILED" ? "Close request" : "Reject"}</ActionButton>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

