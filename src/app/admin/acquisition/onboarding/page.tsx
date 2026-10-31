import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listOnboardings, ONBOARDING_STEPS } from "@/features/vendor-acquisition/onboarding";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Vendor onboarding" };

export default async function OnboardingListPage() {
  const actor = await requirePageActor("/admin/acquisition/onboarding", "ADMIN");
  const rows = await listOnboardings(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Onboarding" description="Persisted checklists. Start onboarding from a lead after approval." />
      <Card title="Active checklists">
        {rows.length === 0 ? <EmptyState title="No onboarding records" description="Approve a lead, then use Start onboarding on the lead page." /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Business</th><th>Step</th><th>Progress</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((r) => {
              const checklist = (r.checklistJson as { key: string; done: boolean }[]) ?? [];
              const done = checklist.filter((c) => c.done).length;
              return (
                <tr key={r.id}>
                  <td><Link href={`/admin/recruitment/${r.leadId}`} className="hover:underline">{r.lead.businessName}</Link></td>
                  <td>{ONBOARDING_STEPS.find((s) => s.key === r.currentStep)?.label ?? r.currentStep}</td>
                  <td>{done}/{ONBOARDING_STEPS.length}</td>
                  <td className="text-muted">{dateFmt(r.updatedAt)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
