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
  hasEnvironmentCredentials?: boolean;
  lastVerifiedAt: string | Date | null;
  lastError: string | null;
};

const SECRET_FIELDS: Record<string, { public: string[]; secrets: string[] }> = {
  google_oauth: { public: ["clientId"], secrets: ["clientSecret"] },
  whatsapp: {
    public: ["phoneNumberId", "businessAccountId", "phoneNumber"],
    secrets: ["accessToken", "webhookVerifyToken", "appSecret"],
  },
  stripe: {
    public: ["publishableKey"],
    secrets: ["secretKey", "webhookSecret"],
  },
  stripe_connect: { public: ["autoTransfers"], secrets: ["webhookSecret"] },
  email: {
    public: [
      "provider",
      "fromEmail",
      "fromName",
      "smtpHost",
      "smtpPort",
      "smtpSecure",
      "smtpUser",
      "autoSend",
    ],
    secrets: ["smtpPass", "apiKey"],
  },
  ai: { public: ["model", "baseUrl"], secrets: ["apiKey"] },
  storage: { public: [], secrets: [] },
  analytics: { public: ["measurementId"], secrets: [] },
  meta_pixel: { public: ["pixelId"], secrets: [] },
};
function labelFor(field: string, provider: string) {
  if (field === "webhookSecret")
    return provider === "stripe_connect"
      ? "Connected-account webhook signing secret"
      : "Checkout webhook signing secret";
  if (field === "apiKey")
    return provider === "ai" ? "OpenAI API key" : "API key";
  return (
    (
      {
        publishableKey: "Stripe publishable key",
        secretKey: "Stripe test secret key",
        autoTransfers: "Automatically transfer cleared vendor earnings",
        model: "OpenAI model",
        baseUrl: "OpenAI API endpoint",
        provider: "Email delivery provider",
        fromEmail: "Sending email address",
        fromName: "Sender name",
        smtpHost: "SMTP outgoing server",
        smtpPort: "SMTP port",
        smtpSecure: "Use TLS (required for port 465)",
        smtpUser: "SMTP login email",
        smtpPass: "SMTP password",
        autoSend: "Automatically send order and shipping emails",
      } as Record<string, string>
    )[field] || field
  );
}

export function IntegrationEditor({
  integration,
}: {
  integration: Integration;
}) {
  const router = useRouter();
  const { call, pending } = useApi();
  const fields = SECRET_FIELDS[integration.id] ?? { public: [], secrets: [] };
  const [dirty, setDirty] = useState(false);
  const [enabled, setEnabledState] = useState(integration.enabled);
  const [publicConfig, setPublicConfigState] = useState<Record<string, string>>(
    Object.fromEntries(
      fields.public.map((k) => [k, String(integration.publicConfig[k] ?? "")]),
    ),
  );
  const [secrets, setSecretsState] = useState<Record<string, string>>(
    Object.fromEntries(fields.secrets.map((k) => [k, ""])),
  );
  const setEnabled = (value: boolean) => {
    setDirty(true);
    setEnabledState(value);
  };
  const setPublicConfig = (value: Record<string, string>) => {
    setDirty(true);
    setPublicConfigState(value);
  };
  const setSecrets = (value: Record<string, string>) => {
    setDirty(true);
    setSecretsState(value);
  };
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function save() {
    setError(null);
    setOk(null);
    const config = Object.fromEntries(
      Object.entries(publicConfig).map(([k, v]) => [
        k,
        ["autoTransfers", "smtpSecure", "autoSend"].includes(k)
          ? v === "true"
          : v,
      ]),
    );
    const body: Record<string, unknown> = { enabled, publicConfig: config };
    const filledSecrets = Object.fromEntries(
      Object.entries(secrets).filter(([, v]) => v.trim()),
    );
    if (Object.keys(filledSecrets).length) body.secrets = filledSecrets;
    const res = await call(
      "PATCH",
      `/api/admin/integrations/${integration.id}`,
      body,
    );
    if (!res.ok) return setError(res.error.message);
    setSecrets(Object.fromEntries(fields.secrets.map((k) => [k, ""])));
    setDirty(false);
    setOk(
      "Saved. Run Verify when credentials are ready — status will not show Connected until verification succeeds.",
    );
    router.refresh();
  }

  async function testConnection() {
    setError(null);
    setOk(null);
    const res = await call<{
      status: string;
      lastError: string | null;
      detail: string | null;
    }>("POST", `/api/admin/integrations/${integration.id}`, { mode: "auto" });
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
    const res = await call(
      "POST",
      `/api/admin/integrations/${integration.id}`,
      {
        mode: "manual",
        ok: pass,
        error: pass
          ? undefined
          : "Manual verification failed — check credentials and provider dashboard.",
      },
    );
    if (!res.ok) return setError(res.error.message);
    setOk(
      pass
        ? "Manually marked Connected."
        : "Marked Verification failed and disabled.",
    );
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      {ok && <Notice tone="ok">{ok}</Notice>}
      {integration.id === "storage" && (
        <Notice tone="neutral">
          Uploads are stored durably in the marketplace database. No bucket
          credentials are needed. This status control does not disable image
          uploads.
        </Notice>
      )}
      {integration.lastError && (
        <Notice tone="warn">{integration.lastError}</Notice>
      )}
      {integration.hasEnvironmentCredentials && (
        <Notice tone="neutral">
          Deployment credentials are available. Leave password/key fields blank
          to keep using them. Save and test the connection to manage runtime
          settings here.
        </Notice>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 accent-brand-700"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        Enable after successful verification
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.public.map((k) => (
          <Field
            key={k}
            label={labelFor(k, integration.id)}
            htmlFor={`${integration.id}-${k}`}
          >
            {["autoTransfers", "smtpSecure", "autoSend"].includes(k) ? (
              <input
                id={`${integration.id}-${k}`}
                type="checkbox"
                checked={publicConfig[k] === "true"}
                onChange={(e) =>
                  setPublicConfig({
                    ...publicConfig,
                    [k]: String(e.target.checked),
                  })
                }
              />
            ) : k === "provider" ? (
              <select
                id={`${integration.id}-${k}`}
                className="input"
                value={publicConfig[k] || "smtp"}
                onChange={(e) =>
                  setPublicConfig({ ...publicConfig, [k]: e.target.value })
                }
              >
                <option value="smtp">SMTP</option>
                <option value="resend">Resend</option>
              </select>
            ) : (
              <input
                id={`${integration.id}-${k}`}
                className="input"
                readOnly={k === "baseUrl" && integration.id === "ai"}
                value={publicConfig[k] ?? ""}
                onChange={(e) =>
                  setPublicConfig({ ...publicConfig, [k]: e.target.value })
                }
              />
            )}
          </Field>
        ))}
        {fields.secrets.map((k) => (
          <Field
            key={k}
            label={`${labelFor(k, integration.id)}${integration.hasSecrets || integration.hasEnvironmentCredentials ? " (leave blank to keep)" : ""}`}
            htmlFor={`${integration.id}-${k}`}
          >
            <input
              id={`${integration.id}-${k}`}
              type="password"
              className="input"
              autoComplete="new-password"
              value={secrets[k] ?? ""}
              onChange={(e) => setSecrets({ ...secrets, [k]: e.target.value })}
              placeholder={integration.hasSecrets ? "••••••••" : ""}
            />
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass("primary", "md")}
          disabled={pending}
          onClick={() => void save()}
        >
          Save
        </button>
        <button
          type="button"
          className={buttonClass("secondary", "md")}
          disabled={pending || dirty}
          onClick={() => void testConnection()}
        >
          Test connection
        </button>
        {!["stripe", "stripe_connect", "email", "ai"].includes(
          integration.id,
        ) && (
          <>
            <button
              type="button"
              className={buttonClass("ghost", "md")}
              disabled={pending}
              onClick={() => void verifyManual(true)}
            >
              Mark verified
            </button>
            <button
              type="button"
              className={buttonClass("ghost", "md")}
              disabled={pending}
              onClick={() => void verifyManual(false)}
            >
              Mark failed
            </button>
          </>
        )}
      </div>
      {dirty && (
        <p className="text-xs text-muted">
          Save your edits before testing the connection.
        </p>
      )}
      <p className="text-[11px] text-muted">
        Status: {integration.status}
        {integration.lastVerifiedAt
          ? ` · last verified ${new Date(integration.lastVerifiedAt).toLocaleString()}`
          : ""}
        {integration.hasSecrets
          ? " · encrypted credentials saved"
          : integration.hasEnvironmentCredentials
            ? " · deployment credentials available"
            : " · credentials needed"}
      </p>
    </div>
  );
}
