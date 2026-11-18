import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { DEFAULT_WEIGHTS, FACTOR_LABELS } from "@/features/vendor-acquisition/scoring";
import { Card, Notice, PageHeader } from "@/components/ui";
import { getSettings } from "@/features/settings/service";
import { env } from "@/lib/env";
import { ActionButton } from "@/components/client/action-button";
import { ResetAcquisitionDataButton } from "@/components/client/acquisition/reset-acquisition-data-button";

export const metadata: Metadata = { title: "Acquisition settings" };

export default async function AcquisitionSettingsPage() {
  await requirePageActor("/admin/acquisition/settings", "ADMIN");
  const settings = await getSettings();
  const sources = discoverySourceStatuses();
  const e = env();
  const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Record<string, number>) };
  const emailReady = e.EMAIL_PROVIDER === "resend" && !!e.RESEND_API_KEY;
  const aiReady = (e.AI_PROVIDER === "openai" && !!e.OPENAI_API_KEY) || (e.AI_PROVIDER === "gemini" && !!e.GEMINI_API_KEY);
  const placesReady = !!process.env.GOOGLE_PLACES_API_KEY?.trim();
  const readyCount = sources.filter((s) => s.available).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>}
        title="Integrations & settings"
        description="Connect the services needed for discovery, AI assistance, and outreach. API keys are entered securely in Render."
      />

      <Card title="Ship-ready checklist">
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between border-b border-line py-2">
            <span>Manual lead create + pipeline</span>
            <span className="text-ok-700">Ready</span>
          </li>
          <li className="flex justify-between border-b border-line py-2">
            <span>Inbound Founding Sellers (campaign Live)</span>
            <span className="text-muted">Control on Campaigns page</span>
          </li>
          <li className="flex justify-between border-b border-line py-2">
            <span>Google Places discovery</span>
            <span className={placesReady ? "text-ok-700" : "text-muted"}>{placesReady ? "Key present — test required" : "Needs GOOGLE_PLACES_API_KEY"}</span>
          </li>
          <li className="flex justify-between border-b border-line py-2">
            <span>Email delivery</span>
            <span className={emailReady ? "text-ok-700" : "text-muted"}>
              {emailReady ? "Resend key present" : "Log mode (EMAIL_PROVIDER=log)"}
            </span>
          </li>
          <li className="flex justify-between border-b border-line py-2">
            <span>AI outreach assist</span>
            <span className={aiReady ? "text-ok-700" : "text-muted"}>
              {aiReady ? `${e.AI_PROVIDER === "gemini" ? "Gemini" : "OpenAI"} key configured` : "Template mode (AI_PROVIDER=none or missing key)"}
            </span>
          </li>
          <li className="flex justify-between py-2">
            <span>Discovery sources ready</span>
            <span className="tabular-nums">{readyCount}/{sources.length}</span>
          </li>
        </ul>
      </Card>

      {!placesReady && (
        <Notice tone="neutral" title="Optional: Google Places">
          Set <code className="text-xs">GOOGLE_PLACES_API_KEY</code> on the Render service to unlock Places discovery.
          Until then, use Website URL research, manual leads, referrals, and inbound applications.
        </Notice>
      )}
      {!emailReady && (
        <Notice tone="neutral" title="Email is in log mode">
          Outreach drafts still work and require human approval. Sends are logged server-side until you set{" "}
          <code className="text-xs">EMAIL_PROVIDER=resend</code> and <code className="text-xs">RESEND_API_KEY</code>.
        </Notice>
      )}

      <Card title="Safe integration smoke tests">
        <p className="mb-3 text-sm text-muted">Tests make one small external API request. They do not save vendors, send emails, or publish listings. Provider billing may apply.</p>
        <div className="flex flex-wrap gap-2">
          <ActionButton url="/api/admin/acquisition/integrations/test" body={{ provider: "places" }} success="Google Places API responded successfully" disabled={!placesReady} disabledReason="Add GOOGLE_PLACES_API_KEY first">Test Google Places</ActionButton>
          <ActionButton url="/api/admin/acquisition/integrations/test" body={{ provider: "ai" }} success="AI provider responded successfully" disabled={!aiReady} disabledReason="Configure AI_PROVIDER and provider API key first">Test AI</ActionButton>
        </div>
      </Card>

      <Card title="Clear old acquisition data">
        <ResetAcquisitionDataButton />
      </Card>

      <details className="glass-panel p-5"><summary className="cursor-pointer text-sm font-semibold text-slate-900">Advanced: Scoring weights</summary><div className="mt-5"><Card title="Scoring weights (effective)">
        <ul className="space-y-1 text-sm">
          {Object.entries(FACTOR_LABELS).map(([k, label]) => (
            <li key={k} className="flex justify-between border-b border-line py-1">
              <span>{label}</span>
              <span className="tabular-nums">{weights[k as keyof typeof DEFAULT_WEIGHTS] ?? 0}</span>
            </li>
          ))}
        </ul>
      </Card>

      </div></details>
      <details className="glass-panel p-5" open><summary className="cursor-pointer text-sm font-semibold text-slate-900">All integrations</summary><div className="mt-5"><Card title="Integration status">
        <ul className="space-y-2 text-sm">
          {sources.map((s) => (
            <li key={s.id} className="rounded-xl border border-line px-3 py-2">
              <div className="flex justify-between gap-3">
                <span className="font-medium">{s.label}</span>
                <span className={s.available ? "text-ok-700" : "text-muted"}>{s.available ? "Ready" : "Needs setup"}</span>
              </div>
              {s.reason && <p className="mt-1 text-xs text-muted">{s.reason}</p>}
              {!s.available && s.id === "GOOGLE_PLACES" && (
                <p className="mt-1 text-xs text-muted">Env: GOOGLE_PLACES_API_KEY</p>
              )}
            </li>
          ))}
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between">
              <span className="font-medium">Email</span>
              <span className={emailReady ? "text-ok-700" : "text-muted"}>{emailReady ? "Resend" : "Log mode"}</span>
            </div>
            {!emailReady && <p className="mt-1 text-xs text-muted">Env: EMAIL_PROVIDER=resend, RESEND_API_KEY, EMAIL_FROM</p>}
          </li>
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between">
              <span className="font-medium">AI provider</span>
              <span className={aiReady ? "text-ok-700" : "text-muted"}>{aiReady ? `${e.AI_PROVIDER} key present` : "Off (templates)"}</span>
            </div>
            {!aiReady && <p className="mt-1 text-xs text-muted">Env: AI_PROVIDER=gemini with GEMINI_API_KEY, or AI_PROVIDER=openai with OPENAI_API_KEY</p>}
          </li>
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between">
              <span className="font-medium">WhatsApp Business</span>
              <span className={process.env.WHATSAPP_ACCESS_TOKEN ? "text-ok-700" : "text-muted"}>
                {process.env.WHATSAPP_ACCESS_TOKEN ? "Configured" : "Needs setup"}
              </span>
            </div>
            {!process.env.WHATSAPP_ACCESS_TOKEN && (
              <p className="mt-1 text-xs text-muted">Env: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID (opt-in templates only)</p>
            )}
          </li>
        </ul>
      </Card>
      </div></details>
    </div>
  );
}
