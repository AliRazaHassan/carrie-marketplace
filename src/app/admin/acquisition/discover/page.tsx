import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { discoverySourceStatuses, listDiscoveryJobs } from "@/features/vendor-acquisition/discovery";
import { EmptyState } from "@/components/ui";
import { ResearchForm } from "@/components/client/research-form";
import { JsonForm } from "@/components/client/json-form";
import { dateFmt } from "@/lib/page-data";
import { getSettings } from "@/features/settings/service";
import { CITIES_BY_STATE, US_STATES } from "@/lib/us-locations";
import { Search, MapPin, ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, Globe2, Clock3 } from "lucide-react";

export const metadata: Metadata = { title: "Find US vendors | Carrie" };

export default async function DiscoverPage() {
  const actor = await requirePageActor("/admin/acquisition/discover", "ADMIN");
  const sources = discoverySourceStatuses();
  const [jobs, settings] = await Promise.all([listDiscoveryJobs(actor), getSettings()]);
  const categories = settings.recruitmentCategories.length ? settings.recruitmentCategories : ["wellness", "fitness", "beauty", "home"];
  const placesReady = !!sources.find((s) => s.id === "GOOGLE_PLACES")?.available;
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/acquisition" className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft size={14}/> Overview</Link>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-slate-500"><Search size={15}/> Stage 1 of 3</div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Find the right vendors</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Search businesses anywhere in the United States. Leave state and city blank to search nationwide, or narrow the results when needed.</p>
        </div>
        <Link href="/admin/acquisition/pipeline" className="inline-flex items-center gap-2 rounded-xl border border-slate-200/70 bg-white/65 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-white/90">Next: Review vendors <ArrowRight size={16}/></Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.7fr)]">
        <section className="glass-elevated p-6 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-[#eef3fb] p-3 text-[#27456b]"><MapPin size={21}/></span>
              <div><h2 className="text-lg font-bold text-slate-900">Search businesses</h2><p className="mt-0.5 text-xs text-slate-500">United States · Google Places</p></div>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${placesReady ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
              {placesReady ? "Key configured" : "Setup required"}
            </span>
          </div>
          {placesReady ? (
            <JsonForm
              url="/api/admin/acquisition/discovery"
              columns={2}
              fields={[
                { name: "category", label: "What vendors are you looking for?", kind: "select", options: categories.map((category) => ({ value: category, label: category.charAt(0).toUpperCase() + category.slice(1) })), required: true, wide: true },
                { name: "region", label: "State (optional)", kind: "select", options: [{ value: "", label: "Any US state" }, ...US_STATES.map((state) => ({ value: state, label: state }))] },
                { name: "city", label: "City (optional)", kind: "select", dependsOn: "region", optionsByDependency: CITIES_BY_STATE },
                { name: "keywords", label: "More specific search (optional)", placeholder: "e.g. independent retailer", wide: true },
                { name: "maxResults", label: "Maximum businesses", kind: "int", hint: "Up to 60 per search." },
                { name: "country", label: "Country", kind: "select", options: [{ value: "USA", label: "United States" }], wide: false },
              ]}
              initial={{ region: "", city: "", country: "USA", maxResults: "10" }}
              extra={{ source: "GOOGLE_PLACES" }}
              submitLabel="Find businesses"
              success="Business search completed. Review qualified leads in Pipeline."
            />
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-center gap-2 font-semibold text-amber-900"><AlertTriangle size={18}/> Google Places connection needed</div>
              <p className="mt-2 text-[13px] leading-6 text-amber-900/80">Add a valid Google Places API (New) key in Render to search businesses. You can still research a known website below.</p>
              <Link className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-amber-900 shadow-sm" href="/admin/acquisition/settings">Open integration settings <ArrowRight size={14}/></Link>
            </div>
          )}
        </section>
        <div className="space-y-5">
          <section className="glass-panel p-6">
            <h2 className="text-base font-bold text-slate-900">Simple workflow</h2>
            <div className="mt-5 space-y-5">
              {[
                ["1", "Find", "Choose a category and search all US states, or narrow by state and city."],
                ["2", "Qualify", "Review evidence and contact details before a lead becomes ready."],
                ["3", "Reach out", "Use a human-reviewed message or an enabled automated campaign."],
              ].map(([n, title, desc]) => (
                <div key={n} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">{n}</span>
                  <div><h3 className="text-[13px] font-semibold text-slate-800">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{desc}</p></div>
                </div>
              ))}
            </div>
          </section>
          <section className="glass-panel p-6">
            <div className="flex items-start gap-3"><CheckCircle2 size={19} className="mt-0.5 shrink-0 text-emerald-600"/><div><h3 className="text-[13px] font-semibold text-slate-800">Search does not contact vendors</h3><p className="mt-1 text-xs leading-5 text-slate-500">New results are saved for review. Outreach uses separate manual or automated workflows.</p></div></div>
          </section>
        </div>
      </div>
      <details className="glass-panel group p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-slate-800">
          <span className="flex items-center gap-2"><Globe2 size={19} className="text-slate-500"/> Research a known vendor website</span>
          <span className="text-xs font-medium text-slate-500 group-open:hidden">Expand</span>
        </summary>
        <div className="mt-5 border-t border-slate-100 pt-5"><ResearchForm /></div>
      </details>
      <section className="glass-panel p-6">
        <div className="mb-5 flex items-center gap-2"><Clock3 size={19} className="text-slate-500"/><h2 className="text-lg font-bold text-slate-900">Recent searches</h2></div>
        {jobs.length === 0 ? (
          <EmptyState title="No searches yet" description="Search nationally or add a state or city to narrow the market." />
        ) : (
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>Source</th><th>Status</th><th>When</th><th>Businesses</th></tr></thead>
            <tbody>{jobs.slice(0, 15).map((j) => (
              <tr key={j.id}>
                <td>{j.source === "GOOGLE_PLACES" ? "Google Places" : j.source}</td>
                <td><span className="font-medium text-slate-700">{j.status.toLowerCase().replace(/_/g, " ")}</span></td>
                <td className="text-slate-500">{dateFmt(j.createdAt, true)}</td>
                <td className="font-semibold">{j._count.results}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
      <details className="glass-panel p-4 text-sm text-slate-700">
        <summary className="cursor-pointer font-semibold text-slate-600">Other discovery integrations (advanced)</summary>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {sources.filter((s) => s.id !== "GOOGLE_PLACES").map((s) => (
            <div key={s.id} className="rounded-lg bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2"><strong className="text-xs text-slate-700">{s.label}</strong><span className="text-xs">{s.available ? "Available" : "Not connected"}</span></div>
              {s.reason && <p className="mt-1 text-xs leading-5 text-slate-500">{s.reason}</p>}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
