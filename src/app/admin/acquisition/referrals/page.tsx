import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listReferrals } from "@/features/vendor-acquisition/referrals";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Referrals" };

export default async function ReferralsPage() {
  const actor = await requirePageActor("/admin/acquisition/referrals", "ADMIN");
  const referrals = await listReferrals(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Referrals" description="Incentives require admin approval — never automatic monetary payouts." />
      <Card title="Create referral link">
        <JsonForm url="/api/admin/acquisition/referrals" fields={[
          { name: "referrerLeadId", label: "Referrer lead ID (optional)" },
          { name: "referrerVendorId", label: "Referrer vendor ID (optional)" },
          { name: "incentiveNote", label: "Incentive note", kind: "textarea", wide: true },
        ]} submitLabel="Create link" success="Referral link created" />
      </Card>
      <Card title="Referral performance">
        {referrals.length === 0 ? <EmptyState title="No referrals" description="" /> : (
          <ul className="space-y-3">
            {referrals.map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">Code {r.code}</div>
                    <div className="text-xs text-muted">Created {dateFmt(r.createdAt)} · referred: {r.referredLead?.businessName ?? "—"}</div>
                    <div className="text-xs break-all text-muted">/founding-sellers?ref={r.code}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <ActionButton url={`/api/admin/acquisition/referrals/${r.id}`} body={{ action: "qualify" }} success="Qualified">Qualify</ActionButton>
                  <ActionButton url={`/api/admin/acquisition/referrals/${r.id}`} body={{ action: "reward" }} success="Marked rewarded">Mark rewarded</ActionButton>
                  <ActionButton url={`/api/admin/acquisition/referrals/${r.id}`} body={{ action: "reject" }} variant="danger" success="Rejected">Reject</ActionButton>
                  <ActionButton url={`/api/admin/acquisition/referrals/${r.id}`} body={{ action: "fraud_hold" }} variant="danger" success="Held">Fraud hold</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
