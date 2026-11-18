import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { pipelineBoard } from "@/features/vendor-acquisition/metrics";
import { first } from "@/lib/page-data";
import { getSettings } from "@/features/settings/service";
import { PageHeader } from "@/components/ui";
import { ArrowRight } from "lucide-react";
import { PipelineBoard } from "@/components/client/acquisition/pipeline-board";

export const metadata: Metadata = { title: "Recruitment pipeline" };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("/admin/acquisition/pipeline", "ADMIN");
  const sp = await searchParams;
  const settings = await getSettings();
  const categories = settings.recruitmentCategories.length ? settings.recruitmentCategories : ["wellness", "fitness", "beauty", "home"];
  const board = await pipelineBoard(actor, { q: first(sp.q), tag: first(sp.tag), ownerId: first(sp.ownerId), category: first(sp.category) });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>}
        title="Review your vendors"
        description={`${board.total} saved business prospects. Open a vendor to check details, prepare a message, or move them to the next stage.`}
      />
      <div className="mb-5 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">Stage 2 of 3 · Review & prepare outreach</span><Link href="/admin/acquisition/outreach" className="inline-flex items-center gap-2 text-sm font-semibold text-[#27456b] hover:underline">Next: Outreach drafts <ArrowRight size={15}/></Link></div>
      <form className="glass-panel flex flex-wrap gap-2 p-4">
        <input name="q" defaultValue={first(sp.q) ?? ""} placeholder="Search businesses, emails or websites" className="input max-w-sm" />
        <select name="category" defaultValue={first(sp.category) ?? ""} className="input max-w-xs" aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map((category) => <option key={category} value={category}>{category.replace(/\\b\\w/g, (letter) => letter.toUpperCase())}</option>)}
        </select>
        <button className="rounded-lg border border-line bg-white px-3 py-2 text-sm">Filter</button>
      </form>
      <PipelineBoard columns={board.columns} />
    </div>
  );
}
