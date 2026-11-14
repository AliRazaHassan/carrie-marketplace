import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listOnboardings, ONBOARDING_STEPS } from "@/features/vendor-acquisition/onboarding";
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
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-500">Step 4 of 4 · Activate sellers</div>
      <Card title={<span className="flex items-center gap-2"><UserRoundCheck size={19}/> Seller setup progress</span>}>
        {rows.length === 0 ? <EmptyState title="No sellers in onboarding yet" description="Review a vendor, approve their application, then start onboarding from the vendor details page." action={<Link href="/admin/acquisition/pipeline" className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Review vendors <ArrowRight size={15}/></Link>} /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Business</th><th>Step</th><th>Progress</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((r) => {
              const checklist = (r.checklistJson as { key: string; done: boolean }[]) ?? [];
              const done = checklist.filter((c) => c.done).length;
              return (
                <tr key={r.id}>
                  <td><Link href={`/admin/leads/${r.leadId}`} className="hover:underline">{r.lead.businessName}</Link></td>
                  <td>{ONBOARDING_STEPS.find((s) => s.key === r.currentStep)?.label ?? r.currentStep}</td>
                  <td><div className="flex min-w-[120px] items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#27456b]" style={{ width: `${Math.round(done / ONBOARDING_STEPS.length * 100)}%` }}/></div><span className="text-xs font-semibold text-slate-600">{Math.round(done / ONBOARDING_STEPS.length * 100)}%</span></div></td>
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
