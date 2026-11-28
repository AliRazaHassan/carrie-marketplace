import type { Metadata } from "next";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/page-data";
import { getConfiguredEmailProvider } from "@/lib/email";
import { configuredPaymentMode } from "@/lib/payments";
import { aiConfigured } from "@/lib/ai/openai";
import { Card, EmptyState, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "System" };

export default async function AdminSystem() {
  const [counts, recent] = await Promise.all([
    db.notification.groupBy({ by: ["status"], _count: { _all: true } }),
    db.notification.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const email = (await getConfiguredEmailProvider());
  const payments = (await configuredPaymentMode());
  const ai = (await aiConfigured());
  return (
    <div className="space-y-6">
      <PageHeader title="System" description="Integration status, the notification queue and background jobs." actions={<ActionButton url="/api/admin/jobs" variant="primary" success="Background jobs ran">Run background jobs now</ActionButton>} />
      <Card title="Integrations">
        <ul className="grid gap-3 text-sm md:grid-cols-3">
          <li><div className="font-medium">Payments</div><StatusBadge status={payments.mode === "stripe" ? "ACTIVE" : payments.mode === "sandbox" ? "PENDING" : "FAILED"} label={payments.mode === "stripe" ? "Stripe" : payments.mode === "sandbox" ? "Sandbox simulator — no real money" : `Unavailable — ${payments.reason}`} /></li>
          <li><div className="font-medium">Email</div><StatusBadge status={email.configured ? "ACTIVE" : "PENDING"} label={email.configured ? email.name : "Not configured — emails stay queued"} /></li>
          <li><div className="font-medium">AI</div><StatusBadge status={ai ? "ACTIVE" : "PENDING"} label={ai ? "Configured" : "Not configured — catalog search mode"} /></li>
        </ul>
      </Card>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Queued" value={String(count("PENDING"))} />
        <Stat label="Sent" value={String(count("SENT"))} />
        <Stat label="Failed" value={String(count("FAILED"))} />
        <Stat label="Skipped" value={String(count("SKIPPED"))} />
      </div>
      <Card title="Recent notifications">
        {recent.length === 0 ? <EmptyState title="No notifications yet" /> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Created</th><th>Template</th><th>To</th><th>Status</th><th>Attempts</th><th>Last error</th></tr></thead>
            <tbody>{recent.map((n) => (
              <tr key={n.id}>
                <td className="whitespace-nowrap text-muted">{dateFmt(n.createdAt, true)}</td>
                <td>{n.template}<div className="text-xs text-muted">{n.subject}</div></td>
                <td>{n.toEmail}</td>
                <td><StatusBadge status={n.status} /></td>
                <td>{n.attempts}</td>
                <td className="max-w-64 truncate text-xs text-danger-600" title={n.lastError ?? undefined}>{n.lastError ?? ""}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}

