import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { discoverySourceStatuses, listDiscoveryJobs } from "@/features/vendor-acquisition/discovery";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { ResearchForm } from "@/components/client/research-form";
import { JsonForm } from "@/components/client/json-form";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Discover vendors" };

export default async function DiscoverPage() {
  const actor = await requirePageActor("/admin/acquisition/discover", "ADMIN");
  const sources = discoverySourceStatuses();
  const jobs = await listDiscoveryJobs(actor);
  const places = sources.find((s) => s.id === "GOOGLE_PLACES");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Discover vendors" description="Search California, USA for real business prospects. Choose a category and optionally a city. No invented results." />
      <Card title="Source status">
        <ul className="grid gap-2 sm:grid-cols-2">
          {sources.map((s) => (
            <li key={s.id} className="rounded-xl border border-line px-3 py-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{s.label}</span>
                <span className={s.available ? "text-ok-700" : "text-muted"}>{s.available ? "Ready" : "Blocked"}</span>
              </div>
              {s.reason && <p className="mt-1 text-xs text-muted">{s.reason}</p>}
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Google Places search">
          {!places?.available ? (
            <Notice tone="warn" title="Places API not configured">
              Set <code>GOOGLE_PLACES_API_KEY</code> in the Render environment, then verify it with a small test search. Results attribution: Powered by Google.
            </Notice>
          ) : (
            <JsonForm
              url="/api/admin/acquisition/discovery"
              columns={2}
              fields={[
                { name: "category", label: "Business category / type", required: true },
                { name: "keywords", label: "Keywords" },
                { name: "city", label: "City" },
                { name: "region", label: "State / region" },
                { name: "country", label: "Country" },
                { name: "neighborhood", label: "Neighborhood" },
                { name: "maxResults", label: "Max results (1–60)", kind: "int" },
              ]}
              initial={{ region: "California", country: "USA", maxResults: "20" }}
              extra={{ source: "GOOGLE_PLACES" }}
              submitLabel="Search Places"
              success="Discovery job finished"
            />
          )}
        </Card>
        <Card title="Website URL research">
          <ResearchForm />
        </Card>
      </div>
      <Card title="Recent discovery jobs">
        {jobs.length === 0 ? (
          <EmptyState title="No discovery jobs yet" description="Run a Places search when credentials are available." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Status</th>
                  <th>When</th>
                  <th>Results</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td>{j.source}</td>
                    <td>{j.status}</td>
                    <td className="text-muted">{dateFmt(j.createdAt, true)}</td>
                    <td>{j._count.results}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
