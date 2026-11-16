import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listOnboardings, ONBOARDING_STEPS } from "@/features/vendor-acquisition/onboarding";
import { getRequiredOnboardingProgress } from "@/features/vendor-acquisition/onboarding-progress";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { dateFmt } from "@/lib/page-data";
import { UserRoundCheck, ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Vendor onboarding" };

export default async function OnboardingListPage() {
  const actor = await requirePageActor("/admin/acquisition/onboarding", "ADMIN");
  const rows = await listOnboardings(actor);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Seller onboarding" description="Track approved sellers as they finish their account, business verification, payouts, and products." />
      <div className="glass-panel px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">Stage 3 of 3 · Onboard sellers</div>
      <Card title={<span className="flex items-center gap-2"><UserRoundCheck size={19}/> Seller setup progress</span>}>
        {rows.length === 0 ? <EmptyState title="No sellers in onboarding yet" description="Review a vendor, approve their application, then start onboarding from the vendor details page." action={<Link href="/admin/acquisition/pipeline" className="inline-flex items-center gap-2 glass-button px-4 py-2.5 text-sm font-semibold text-slate-900">Review vendors <ArrowRight size={15}/></Link>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Business</th><th>Step</th><th>Progress</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((r) => {
              const checklist = (r.checklistJson as { key: string; done: boolean }[]) ?? [];
              const progress = getRequiredOnboardingProgress(ONBOARDING_STEPS, checklist);
              return (
                <tr key={r.id}>
                  <td><Link href={`/admin/leads/${r.leadId}`} className="hover:underline">{r.lead.businessName}</Link></td>
                  <td>{ONBOARDING_STEPS.find((s) => s.key === r.currentStep)?.label ?? r.currentStep}</td>
                  <td><div className="flex min-w-[120px] items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#27456b]" style={{ width: `${progress.percent}%` }}/></div><span className="text-xs font-semibold text-slate-600">{progress.done}/{progress.total} required · {progress.percent}%</span></div></td>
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
