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
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Agent activity" description="Durable jobs with idempotency, retries, and human approval gates for campaigns/onboarding." />
      <Card title="Enqueue job">
        <JsonForm url="/api/admin/acquisition/agents" fields={[
          { name: "kind", label: "Kind", kind: "select", options: ["DISCOVERY","RESEARCH","QUALIFICATION","CAMPAIGN","CONVERSATION","CATALOG","ONBOARDING","PERFORMANCE"].map((s)=>({value:s,label:s})) },
          { name: "idempotencyKey", label: "Idempotency key (optional)" },
        ]} submitLabel="Enqueue" success="Job queued" />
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
