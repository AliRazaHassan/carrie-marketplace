import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listAgentActions, listAgentJobs } from "@/features/vendor-acquisition/agents";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
import { dateFmt } from "@/lib/page-data";

export const metadata: Metadata = { title: "Agent activity" };

export default async function AgentsPage() {
  const actor = await requirePageActor("/admin/acquisition/agents", "ADMIN");
  const jobs = await listAgentJobs(actor);
  const actions = await listAgentActions(actor, 40);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Agent activity" description="Run bounded agent jobs for testing. Research and draft generation do not send outreach or publish catalogs." />
      <Card title="Manual execution">\n        <p className="mb-3 text-sm text-muted">Process up to five queued jobs now. Useful when the cron worker is not configured; actions may consume approved Google Places or AI API quota.</p>\n        <ActionButton url="/api/admin/acquisition/agents/run" body={{}} success="Queued job processing completed">Run queued jobs (max 5)</ActionButton>\n      </Card>\n      <Card title="Performance snapshot job">
        <JsonForm url="/api/admin/acquisition/agents" fields={[
          { name: "kind", label: "Kind", kind: "select", options: [{ value: "PERFORMANCE", label: "PERFORMANCE (read-only)" }] },
          { name: "idempotencyKey", label: "Idempotency key (optional)" },
        ]} submitLabel="Enqueue" success="Performance job queued" />
      </Card>
      <Card title="Jobs">
        {jobs.length === 0 ? <EmptyState title="No jobs" description="" /> : (
          <ul className="space-y-2">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                <div>
                  <div className="font-medium">{j.kind}</div>
                  <div className="text-xs text-muted">{dateFmt(j.createdAt, true)} · attempts {j.attempts}</div>
                  {j.error && <div className="text-xs text-danger-600">{j.error}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={j.status} />
                  {j.status === "AWAITING_APPROVAL" && <ActionButton url={`/api/admin/acquisition/agents/${j.id}`} body={{ action: "approve" }} success="Approved">Approve</ActionButton>}
                  {["QUEUED","RUNNING","AWAITING_APPROVAL"].includes(j.status) && <ActionButton url={`/api/admin/acquisition/agents/${j.id}`} body={{ action: "cancel" }} variant="danger" success="Cancelled">Cancel</ActionButton>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Recent actions">
        <ul className="space-y-1 text-sm">
          {actions.map((a) => <li key={a.id}><span className="text-muted">{dateFmt(a.createdAt, true)}</span> · {a.agent} · {a.action}</li>)}
        </ul>
      </Card>
    </div>
  );
}
