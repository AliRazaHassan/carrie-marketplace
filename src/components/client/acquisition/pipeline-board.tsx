"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";
import { PIPELINE_LABELS } from "@/features/vendor-acquisition/pipeline";
import type { LeadStatus } from "@prisma/client";
import { Search, ArrowUpRight, UsersRound } from "lucide-react";

type LeadCard = {
  id: string;
  businessName: string;
  status: LeadStatus;
  score: number;
  segment: string;
  category: string | null;
  sourceType: string;
  contactEmail: string | null;
  phone: string | null;
  websiteUrl: string | null;
};

export function PipelineBoard({ columns }: { columns: { status: LeadStatus; leads: LeadCard[] }[] }) {
  const { call, pending } = useApi();
  const { push } = useToast();
  const router = useRouter();
  const [filter, setFilter] = useState("QUALIFIED");
  const [search, setSearch] = useState("");
  const leads = useMemo(() => columns.flatMap((c) => c.leads), [columns]);
  const shown = leads.filter((lead) =>
    (filter === "ALL" || (filter === "QUALIFIED" ? ["QUALIFIED", "OUTREACH_ELIGIBLE"].includes(lead.status) : lead.status === filter)) &&
    [lead.businessName, lead.category ?? "", lead.sourceType].join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  const activeStages = columns.filter((c) => c.leads.length > 0);

  async function move(leadId: string, status: LeadStatus) {
    const res = await call("POST", "/api/admin/acquisition/pipeline", { action: "move", leadId, status });
    if (!res.ok) {
      if (res.error.code !== "IN_FLIGHT") push("error", res.error.message);
      return;
    }
    push("success", "Vendor stage updated");
    router.refresh();
  }

  return (
    <section className="glass-panel overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-[#eef3fb] p-3 text-[#27456b]"><UsersRound size={21}/></span>
          <div><h2 className="font-bold text-slate-900">All vendor prospects</h2><p className="text-xs text-slate-500">{leads.length} saved leads</p></div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
            <Search size={16} className="text-slate-400" />
            <input aria-label="Filter vendors" placeholder="Filter businesses..." className="w-full bg-transparent py-2.5 text-sm outline-none sm:w-48" value={search} onChange={(e) => setSearch(e.target.value)}/>
          </label>
          <select aria-label="Filter by stage" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="QUALIFIED">Qualified leads</option>
            <option value="ALL">All stages</option>
            {activeStages.filter((c) => c.status !== "QUALIFIED").map((c) => <option key={c.status} value={c.status}>{PIPELINE_LABELS[c.status]} ({c.leads.length})</option>)}
          </select>
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <UsersRound size={28} className="mx-auto text-slate-400"/>
          <p className="mt-3 font-semibold text-slate-800">{leads.length ? (filter === "QUALIFIED" ? "No qualified vendors match these filters" : "No vendors match your filters") : "No vendor prospects yet"}</p>
          <p className="mt-1 text-sm text-slate-500">{leads.length ? (filter === "QUALIFIED" ? "Qualify a prospect from its stage menu, or choose All stages to review new discoveries." : "Try a different search, category, or stage.") : "Start by searching for California businesses."}</p>
          {!leads.length && <Link href="/admin/acquisition/discover" className="mt-4 inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Find vendors</Link>}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Business</th><th>Contact details</th><th>Match score</th><th>Current stage</th><th>Next action</th></tr></thead>
            <tbody>
              {shown.map((lead) => (
                <tr key={lead.id}>
                  <td>
                    <Link href={`/admin/leads/${lead.id}`} className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-[#27456b] hover:underline">{lead.businessName}<ArrowUpRight size={14}/></Link>
                    <div className="mt-1 text-xs text-slate-500">{lead.category ?? "Category unknown"} · {lead.sourceType.replace(/_/g, " ").toLowerCase()}</div>
                  </td>
                  <td className="min-w-48 text-xs">
                    {lead.contactEmail ? <a href={"mailto:" + lead.contactEmail} className="block font-medium text-[#27456b] hover:underline">{lead.contactEmail}</a> : <span className="block text-slate-400">No email listed</span>}
                    {lead.phone ? <a href={"tel:" + lead.phone} className="mt-1 block text-slate-700 hover:underline">{lead.phone}</a> : <span className="mt-1 block text-slate-400">No phone listed</span>}
                    {lead.websiteUrl ? <a href={lead.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 block max-w-52 truncate text-slate-500 hover:underline">{lead.websiteUrl}</a> : null}
                  </td>
                  <td><span className="text-sm font-bold text-slate-900">{lead.score}</span><span className="text-xs text-slate-400"> / 100</span></td>
                  <td><span className="inline-block rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700">{PIPELINE_LABELS[lead.status]}</span></td>
                  <td>
                    <div className="flex items-center gap-2">
                      <select aria-label={`Move ${lead.businessName} to stage`} className="max-w-[190px] rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700" disabled={pending} value={lead.status} onChange={(e) => move(lead.id, e.target.value as LeadStatus)}>
                        {columns.map((c) => <option key={c.status} value={c.status}>{PIPELINE_LABELS[c.status]}</option>)}
                      </select>
                      <Link href={`/admin/leads/${lead.id}`} className="shrink-0 text-xs font-semibold text-[#27456b] hover:underline">Details</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
