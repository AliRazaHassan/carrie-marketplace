import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { DEFAULT_WEIGHTS, FACTOR_LABELS } from "@/features/vendor-acquisition/scoring";
import { Card, Notice, PageHeader } from "@/components/ui";
import { getSettings } from "@/features/settings/service";
import { emailOutreachReady, getEmailProvider } from "@/lib/email";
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
  const emailReady = emailOutreachReady();
  const aiReady = (e.AI_PROVIDER === "openai" && !!e.OPENAI_API_KEY) || (e.AI_PROVIDER === "gemini" && !!e.GEMINI_API_KEY);
  const placesReady = !!process.env.GOOGLE_PLACES_API_KEY?.trim();
  const testReady = getEmailProvider().configured && !!e.OUTREACH_TEST_EMAIL;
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
              {emailReady ? "Transport enabled; delivery not confirmed" : "Live sending disabled"}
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
        <Notice tone="neutral" title="Live email is disabled">
          Outreach drafts still work. Configure Resend or SMTP, set a controlled OUTREACH_TEST_EMAIL, verify the test delivery, then explicitly set EMAIL_OUTREACH_ENABLED=true.
        </Notice>
      )}

      <Card title="Safe integration smoke tests">
        <p className="mb-3 text-sm text-muted">Tests make one small external API request. They do not save vendors, send emails, or publish listings. Provider billing may apply.</p>
        <div className="flex flex-wrap gap-2">
          <ActionButton url="/api/admin/acquisition/integrations/test" body={{ provider: "places" }} success="Google Places API responded successfully" disabled={!placesReady} disabledReason="Add GOOGLE_PLACES_API_KEY first">Test Google Places</ActionButton>
          <ActionButton url="/api/admin/acquisition/integrations/test" body={{ provider: "ai" }} success="AI provider responded successfully" disabled={!aiReady} disabledReason="Configure AI_PROVIDER and provider API key first">Test AI</ActionButton>
        </div>
      </Card>

      <Card title="Controlled email test">
        <p className="mb-3 text-sm text-muted">One test message goes only to the owner-controlled OUTREACH_TEST_EMAIL configured on the server. Provider acceptance is not delivery confirmation.</p>
        <ActionButton url="/api/admin/acquisition/integrations/test" body={{ provider: "email" }} success="Test accepted by transport; check the test mailbox" disabled={!testReady} disabledReason="Configure transport and OUTREACH_TEST_EMAIL" confirm={{ title: "Send one test email?", message: "Only the configured test mailbox receives this email." }}>Send controlled test</ActionButton>
      </Card>
      <Card title="Inbox and delivery tracking">
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span>Signed Resend webhook</span><span className={e.RESEND_WEBHOOK_SECRET?"text-emerald-700":"text-muted"}>{e.RESEND_WEBHOOK_SECRET?"Secret configured; test required":"Needs configuration"}</span></div>
          <div className="flex justify-between gap-2"><span>Dedicated reply address</span><span className="break-all text-muted">{e.EMAIL_REPLY_TO || "Not configured"}</span></div>
          <div className="flex justify-between"><span>Daily provider attempts</span><b>{e.EMAIL_DAILY_CAP}</b></div>
          <p className="text-xs text-muted">Configure a Resend webhook at <code className="break-all">/api/webhooks/resend</code> for sent, delivered, delayed, bounced, complained, failed and received events. Use a dedicated receiving address; keep the marketplace&apos;s business mailbox unchanged. The SMTP adapter supports Reply-To, but SMTP delivery/receipt sync needs a separate provider integration.</p>
          <Link className="text-sm font-semibold underline" href="/admin/acquisition/outreach?view=inbox">Open reply inbox</Link>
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
              <span className={emailReady ? "text-ok-700" : "text-muted"}>{emailReady ? e.EMAIL_PROVIDER : "Disabled"}</span>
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
              <a href="/admin/acquisition/whatsapp" className="font-medium underline">WhatsApp Business</a>
              <span className={process.env.WHATSAPP_ACCESS_TOKEN ? "text-ok-700" : "text-muted"}>
                {"View WhatsApp CRM setup"}
              </span>
            </div>
            {!process.env.WHATSAPP_ACCESS_TOKEN && (
              <p className="mt-1 text-xs text-muted">Meta business account ID, phone-number ID, app secret, verify token, Graph API version and access token required.</p>
            )}
          </li>
        </ul>
      </Card>
      </div></details>
    </div>
  );
}
