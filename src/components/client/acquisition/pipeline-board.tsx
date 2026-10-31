"use client";

import { useRouter } from "next/navigation";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";
import { PIPELINE_LABELS } from "@/features/vendor-acquisition/pipeline";
import type { LeadStatus } from "@prisma/client";

type LeadCard = {
  id: string;
  businessName: string;
  status: LeadStatus;
  score: number;
  segment: string;
  category: string | null;
  sourceType: string;
};

export function PipelineBoard({ columns }: { columns: { status: LeadStatus; leads: LeadCard[] }[] }) {
  const { call, pending } = useApi();
  const { push } = useToast();
  const router = useRouter();

  async function move(leadId: string, status: LeadStatus) {
    const res = await call("POST", "/api/admin/acquisition/pipeline", { action: "move", leadId, status });
    if (!res.ok) {
      if (res.error.code !== "IN_FLIGHT") push("error", res.error.message);
      return;
    }
    push("success", "Stage updated");
    router.refresh();
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {columns.map((col) => (
        <section key={col.status} className="w-64 shrink-0 rounded-2xl border border-line bg-white/70 p-3">
          <header className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">{PIPELINE_LABELS[col.status]}</h3>
            <span className="text-xs text-muted">{col.leads.length}</span>
          </header>
          <ul className="space-y-2">
            {col.leads.length === 0 ? (
              <li className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">Empty</li>
            ) : (
              col.leads.map((lead) => (
                <li key={lead.id} className="rounded-xl border border-line bg-white p-3 shadow-sm">
                  <a href={`/admin/recruitment/${lead.id}`} className="text-sm font-medium hover:underline">
                    {lead.businessName}
                  </a>
                  <div className="mt-1 text-xs text-muted">
                    {lead.score}/100 · {lead.segment.replace("_", " ")}
                    {lead.category ? ` · ${lead.category}` : ""}
                  </div>
                  <label className="mt-2 block text-[11px] text-muted">
                    Move to
                    <select
                      className="input mt-1 py-1 text-xs"
                      disabled={pending}
                      defaultValue={lead.status}
                      onChange={(e) => move(lead.id, e.target.value as LeadStatus)}
                    >
                      {columns.map((c) => (
                        <option key={c.status} value={c.status}>
                          {PIPELINE_LABELS[c.status]}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              ))
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
