import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { pipelineBoard } from "@/features/vendor-acquisition/metrics";
import { first } from "@/lib/page-data";
import { PageHeader } from "@/components/ui";
import { PipelineBoard } from "@/components/client/acquisition/pipeline-board";

export const metadata: Metadata = { title: "Recruitment pipeline" };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("/admin/acquisition/pipeline", "ADMIN");
  const sp = await searchParams;
  const board = await pipelineBoard(actor, { q: first(sp.q), tag: first(sp.tag), ownerId: first(sp.ownerId) });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>}
        title="Recruitment pipeline"
        description={`${board.total} leads on the board. Stage moves enforce mandatory gates (consent, onboarding).`}
      />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={first(sp.q) ?? ""} placeholder="Search business, email, domain" className="input max-w-sm" />
        <button className="rounded-lg border border-line bg-white px-3 py-2 text-sm">Filter</button>
      </form>
      <PipelineBoard columns={board.columns} />
    </div>
  );
}
