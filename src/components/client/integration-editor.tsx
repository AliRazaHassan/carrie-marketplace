"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { useApi } from "./use-api";

type Integration = {
  id: string;
  enabled: boolean;
  status: string;
  publicConfig: Record<string, unknown>;
  hasSecrets: boolean;
  lastVerifiedAt: string | Date | null;
  lastError: string | null;
};

const SECRET_FIELDS: Record<string, { public: string[]; secrets: string[] }> = {
  google_oauth: { public: ["clientId"], secrets: ["clientSecret"] },
  whatsapp: { public: ["phoneNumberId", "businessAccountId", "phoneNumber"], secrets: ["accessToken", "webhookVerifyToken", "appSecret"] },
  stripe: { public: ["publishableKey"], secrets: ["secretKey", "webhookSecret"] },
  email: { public: ["fromEmail", "fromName"], secrets: ["apiKey"] },
  ai: { public: ["model", "baseUrl"], secrets: ["apiKey"] },
  storage: { public: ["bucket", "region", "publicBaseUrl"], secrets: ["accessKeyId", "secretAccessKey"] },
  analytics: { public: ["measurementId"], secrets: [] },
  meta_pixel: { public: ["pixelId"], secrets: [] },
};

export function IntegrationEditor({ integration }: { integration: Integration }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const fields = SECRET_FIELDS[integration.id] ?? { public: [], secrets: [] };
  const [enabled, setEnabled] = useState(integration.enabled);
  const [publicConfig, setPublicConfig] = useState<Record<string, string>>(
    Object.fromEntries(fields.public.map((k) => [k, String(integration.publicConfig[k] ?? "")])),
  );
  const [secrets, setSecrets] = useState<Record<string, string>>(Object.fromEntries(fields.secrets.map((k) => [k, ""])));
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function save() {
    setError(null);
    setOk(null);
    const body: Record<string, unknown> = { enabled, publicConfig };
    const filledSecrets = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.trim()));
    if (Object.keys(filledSecrets).length) body.secrets = filledSecrets;
    const res = await call("PATCH", `/api/admin/integrations/${integration.id}`, body);
    if (!res.ok) return setError(res.error.message);
    setSecrets(Object.fromEntries(fields.secrets.map((k) => [k, ""])));
    setOk("Saved. Run Verify when credentials are ready — status will not show Connected until verification succeeds.");
    router.refresh();
  }

  async function testConnection() {
    setError(null);
    setOk(null);
    const res = await call<{ status: string; lastError: string | null; detail: string | null }>(
      "POST",
      `/api/admin/integrations/${integration.id}`,
      { mode: "auto" },
    );
    if (!res.ok) return setError(res.error.message);
    if (res.data.status === "CONNECTED") {
      setOk(res.data.detail ? `Connected — ${res.data.detail}` : "Connected.");
    } else {
      setError(res.data.lastError || "Verification failed");
    }
    router.refresh();
  }

  async function verifyManual(pass: boolean) {
    setError(null);
    setOk(null);
    const res = await call("POST", `/api/admin/integrations/${integration.id}`, {
      mode: "manual",
      ok: pass,
      error: pass ? undefined : "Manual verification failed — check credentials and provider dashboard.",
    });
    if (!res.ok) return setError(res.error.message);
    setOk(pass ? "Manually marked Connected." : "Marked Verification failed and disabled.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      {ok && <Notice tone="ok">{ok}</Notice>}
      {integration.lastError && <Notice tone="warn">{integration.lastError}</Notice>}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Enable when Connected
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.public.map((k) => (
          <Field key={k} label={k} htmlFor={`${integration.id}-${k}`}>
            <input id={`${integration.id}-${k}`} className="input" value={publicConfig[k] ?? ""} onChange={(e) => setPublicConfig({ ...publicConfig, [k]: e.target.value })} />
          </Field>
        ))}
        {fields.secrets.map((k) => (
          <Field key={k} label={`${k}${integration.hasSecrets ? " (leave blank to keep)" : ""}`} htmlFor={`${integration.id}-${k}`}>
            <input id={`${integration.id}-${k}`} type="password" className="input" autoComplete="new-password" value={secrets[k] ?? ""} onChange={(e) => setSecrets({ ...secrets, [k]: e.target.value })} placeholder={integration.hasSecrets ? "••••••••" : ""} />
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass("primary", "md")} disabled={pending} onClick={() => void save()}>
          Save
        </button>
        <button type="button" className={buttonClass("secondary", "md")} disabled={pending} onClick={() => void testConnection()}>
          Test connection
        </button>
        <button type="button" className={buttonClass("ghost", "md")} disabled={pending} onClick={() => void verifyManual(true)}>
          Mark verified
        </button>
        <button type="button" className={buttonClass("ghost", "md")} disabled={pending} onClick={() => void verifyManual(false)}>
          Mark failed
        </button>
      </div>
      <p className="text-[11px] text-muted">
        Status: {integration.status}
        {integration.lastVerifiedAt ? ` · last verified ${new Date(integration.lastVerifiedAt).toLocaleString()}` : ""}
        {integration.hasSecrets ? " · secrets on file" : " · Not configured"}
      </p>
    </div>
  );
}
