import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { bpsToPercentLabel } from "@/lib/money";
import { dateFmt, money } from "@/lib/page-data";
import { getVendorBalance } from "@/features/payouts/service";
import { VENDOR_STATUS_LABEL, VENDOR_TRANSITIONS } from "@/features/vendors/lifecycle";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Vendor" };

const ACTION_LABEL: Record<VendorStatus, string> = { APPLIED: "", UNDER_REVIEW: "Start review", APPROVED: "Approve", REJECTED: "Reject", ACTIVE: "Activate / reinstate", SUSPENDED: "Suspend" };

export default async function AdminVendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await db.vendor.findUnique({ where: { id }, include: { owner: { select: { name: true, email: true, createdAt: true } }, application: true, commissionRules: { where: { isActive: true } } } });
  if (!v) notFound();
  const [balance, fmt, products, defaultRule, history, payouts] = await Promise.all([
    getVendorBalance(v.id),
    money(),
    db.product.groupBy({ by: ["status"], where: { vendorId: v.id }, _count: true }),
    db.commissionRule.findFirst({ where: { scope: "DEFAULT", isActive: true } }),
    db.auditLog.findMany({ where: { entityType: "Vendor", entityId: v.id }, orderBy: { createdAt: "desc" }, take: 15, include: { actor: { select: { name: true } } } }),
    db.payout.findMany({ where: { vendorId: v.id }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const override = v.commissionRules.find((r) => r.scope === "VENDOR");
  const url = `/api/admin/vendors/${v.id}`;
  const social = Object.entries((v.socialLinks ?? {}) as Record<string, string>);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/vendors" className="hover:underline">← Vendors</Link>} title={v.name} description={`${v.businessName} · ${v.owner.email}`} actions={<StatusBadge status={v.status} label={VENDOR_STATUS_LABEL[v.status]} />} />
      {v.statusReason && <Notice tone={v.status === "REJECTED" || v.status === "SUSPENDED" ? "danger" : "neutral"} title="Latest status note">{v.statusReason}</Notice>}

      <Card title="Lifecycle">
        <div className="flex flex-wrap gap-2" data-testid="vendor-actions">
          {VENDOR_TRANSITIONS[v.status].map((to) => {
            const needsReason = to === "REJECTED" || to === "SUSPENDED";
            return (
              <ActionButton
                key={to}
                method="PATCH"
                url={url}
                body={{ action: "status", status: to }}
                variant={needsReason ? "danger" : to === "APPROVED" || to === "ACTIVE" ? "primary" : "secondary"}
                size="md"
                success={`Vendor ${VENDOR_STATUS_LABEL[to].toLowerCase()}`}
                confirm={{
                  title: `${ACTION_LABEL[to]} ${v.name}?`,
                  message: to === "SUSPENDED" ? "Their products will be hidden immediately and they cannot sell until reinstated. Existing paid orders still need fulfilment." : to === "APPROVED" ? "They will be able to list products and receive orders. The vendor is notified." : to === "REJECTED" ? "The applicant is notified with your reason." : "The vendor is notified of the change.",
                  confirmLabel: ACTION_LABEL[to],
                  requireReason: needsReason,
                  reasonLabel: needsReason ? "Reason (shared with the vendor)" : undefined,
                }}
              >
                {ACTION_LABEL[to]}
              </ActionButton>
            );
          })}
          {v.status !== "APPLIED" && v.status !== "UNDER_REVIEW" && v.status !== "REJECTED" && <Link href={`/vendors/${v.slug}`} className="ml-auto self-center text-sm text-brand-700 hover:underline">View storefront</Link>}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Application">
          {v.application ? (
            <dl className="space-y-2 text-sm">
              <div><dt className="text-muted">Categories</dt><dd>{(Array.isArray(v.application.productCategories) ? v.application.productCategories : []).join(", ")}</dd></div>
              <div><dt className="text-muted">What they sell</dt><dd className="whitespace-pre-line">{v.application.productSummary}</dd></div>
              <div className="grid grid-cols-2 gap-2">
                <div><dt className="text-muted">Est. products</dt><dd>{v.application.estimatedSkuCount ?? "—"}</dd></div>
                <div><dt className="text-muted">Fulfilment</dt><dd>{v.application.fulfillmentMethod?.replace(/_/g, " ") ?? "—"}</dd></div>
                <div><dt className="text-muted">Business type</dt><dd>{v.businessType?.replace(/_/g, " ") ?? "—"}</dd></div>
                <div><dt className="text-muted">Location</dt><dd>{[v.region, v.country].filter(Boolean).join(", ") || "—"}</dd></div>
              </div>
              <div><dt className="text-muted">Website</dt><dd>{v.application.websiteUrl ? <a href={v.application.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-brand-700 underline">{v.application.websiteUrl}</a> : "—"}</dd></div>
              <div><dt className="text-muted">Submitted</dt><dd>{dateFmt(v.application.submittedAt, true)} · terms accepted: {v.application.agreeToTerms ? "yes" : "no"}</dd></div>
              {v.application.reviewNotes && <div><dt className="text-muted">Review notes</dt><dd>{v.application.reviewNotes}</dd></div>}
            </dl>
          ) : <p className="text-sm text-muted">No application on file.</p>}
        </Card>
        <Card title="Store profile">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-muted">Owner</dt><dd>{v.owner.name} · {v.owner.email} · since {dateFmt(v.owner.createdAt)}</dd></div>
            <div><dt className="text-muted">Support email</dt><dd>{v.supportEmail ?? "—"}</dd></div>
            <div><dt className="text-muted">Tagline</dt><dd>{v.tagline ?? "—"}</dd></div>
            <div><dt className="text-muted">Social</dt><dd>{social.length ? social.map(([k, u]) => <a key={k} href={u} target="_blank" rel="noopener noreferrer nofollow" className="mr-2 text-brand-700 underline">{k}</a>) : "—"}</dd></div>
            <div><dt className="text-muted">Products</dt><dd>{products.length ? products.map((p) => `${p._count} ${p.status.toLowerCase().replace("_", " ")}`).join(" · ") : "None"}</dd></div>
          </dl>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Commission">
          <p className="mb-3 text-sm text-muted">
            Effective rate: <strong>{bpsToPercentLabel(override?.rateBps ?? defaultRule?.rateBps ?? 0)}</strong> {override ? "(vendor override)" : "(marketplace default or category rate)"}. Changes apply to future orders only.
          </p>
          <JsonForm method="PATCH" url={url} extra={{ action: "commission" }} fields={[{ name: "rateBps", label: "Vendor override (%)", kind: "percent", nullable: true, hint: "Leave empty to remove the override" }, { name: "note", label: "Note" }]} initial={{ rateBps: override ? (override.rateBps / 100).toString() : "" }} submitLabel="Save commission" success="Commission updated" />
        </Card>
        <Card title="Balance">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted">Available</dt><dd className="text-lg font-semibold">{fmt(balance.availableCents)}</dd></div>
            <div><dt className="text-muted">Clearing</dt><dd className="text-lg font-semibold">{fmt(balance.pendingClearanceCents)}</dd></div>
            <div><dt className="text-muted">Lifetime net</dt><dd>{fmt(balance.lifetimeNetCents)}</dd></div>
            <div><dt className="text-muted">Paid out</dt><dd>{fmt(balance.paidOutCents)}</dd></div>
          </dl>
          {payouts.length > 0 && <ul className="mt-3 space-y-1 text-xs text-muted">{payouts.map((p) => <li key={p.id}>{dateFmt(p.createdAt)} · {fmt(p.amountCents)} · {p.status.toLowerCase()}</li>)}</ul>}
          {balance.availableCents > 0 && (
            <div className="mt-4 border-t border-line pt-4">
              <JsonForm method="PATCH" url={url} extra={{ action: "create_payout" }} fields={[{ name: "amountCents", label: "Create payout (amount)", kind: "money", required: true }, { name: "note", label: "Note" }]} initial={{ amountCents: (balance.availableCents / 100).toFixed(2) }} submitLabel="Create payout record" success="Payout created — approve and record it on the Payouts page" />
            </div>
          )}
        </Card>
      </div>

      <Card title="History">
        {history.length === 0 ? <p className="text-sm text-muted">No recorded actions.</p> : (
          <ul className="space-y-1 text-sm">
            {history.map((h) => <li key={h.id}><span className="text-muted">{dateFmt(h.createdAt, true)}</span> · {h.action} · {h.actor?.name ?? "system"}{(h.metadata as { reason?: string })?.reason ? ` — “${(h.metadata as { reason?: string }).reason}”` : ""}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
