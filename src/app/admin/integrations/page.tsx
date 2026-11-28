import type { Metadata } from "next";
import Link from "next/link";
import { getActor } from "@/lib/auth/server";
import { listIntegrations } from "@/features/integrations/service";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { IntegrationEditor } from "@/components/client/integration-editor";

export const metadata: Metadata = { title: "Integrations" };

export default async function AdminIntegrationsPage() {
  const actor = await getActor();
  const integrations = await listIntegrations(actor);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        description="Configure external providers. Secrets are encrypted at rest and never returned to the browser."
      />
      <Notice tone="warn" title="Credentials required">
        Integrations show Connected only after a successful verification. Leaving fields filled does not enable live traffic. Do not paste production secrets into documentation.
      </Notice>

      <div className="grid gap-4">
        {integrations.map((i) => (
          <Card
            key={i.id}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {i.name} <StatusBadge status={i.status} />
                {i.enabled ? <span className="text-xs text-ok-700">Enabled</span> : <span className="text-xs text-muted">Disabled</span>}
              </span>
            }
          >
            <p className="mb-3 text-sm text-muted">{i.description}</p>
            {i.callbackUrl && (
              <p className="mb-3 text-xs text-muted">
                Callback / webhook: <code className="break-all rounded bg-sand px-1">{i.callbackUrl}</code>
              </p>
            )}
            <IntegrationEditor integration={i} />
          </Card>
        ))}
      </div>

      <p className="text-sm text-muted">
        Marketplace settings remain under{" "}
        <Link href="/admin/settings" className="text-brand-700 hover:underline">
          Settings
        </Link>
        .
      </p>
    </div>
  );
}

