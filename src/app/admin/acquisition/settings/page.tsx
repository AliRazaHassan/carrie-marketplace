import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { DEFAULT_WEIGHTS, FACTOR_LABELS } from "@/features/vendor-acquisition/scoring";
import { Card, Notice, PageHeader } from "@/components/ui";
import { getSettings } from "@/features/settings/service";

export const metadata: Metadata = { title: "Acquisition settings" };

export default async function AcquisitionSettingsPage() {
  await requirePageActor("/admin/acquisition/settings", "ADMIN");
  const settings = await getSettings();
  const sources = discoverySourceStatuses();
  const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Record<string, number>) };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition" className="hover:underline">← Command Center</Link>} title="Acquisition settings" description="Integration status and scoring weights. Secrets stay in environment variables." />
      <Notice tone="neutral">Edit recruitment categories, target location, and score weights under <Link href="/admin/settings" className="underline">Admin → Settings</Link>.</Notice>
      <Card title="Scoring weights (effective)">
        <ul className="space-y-1 text-sm">
          {Object.entries(FACTOR_LABELS).map(([k, label]) => (
            <li key={k} className="flex justify-between border-b border-line py-1"><span>{label}</span><span className="tabular-nums">{weights[k as keyof typeof DEFAULT_WEIGHTS] ?? 0}</span></li>
          ))}
        </ul>
      </Card>
      <Card title="Integration config UX">
        <ul className="space-y-2 text-sm">
          {sources.map((s) => (
            <li key={s.id} className="rounded-xl border border-line px-3 py-2">
              <div className="flex justify-between"><span className="font-medium">{s.label}</span><span>{s.available ? "Configured" : "Blocked"}</span></div>
              {s.reason && <p className="text-xs text-muted">{s.reason}</p>}
            </li>
          ))}
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between"><span className="font-medium">Email (Resend)</span><span>{process.env.EMAIL_PROVIDER === "resend" && process.env.RESEND_API_KEY ? "Configured" : "Blocked / log mode"}</span></div>
          </li>
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between"><span className="font-medium">OpenAI</span><span>{process.env.AI_PROVIDER === "openai" && process.env.OPENAI_API_KEY ? "Configured" : "Template / heuristic mode"}</span></div>
          </li>
          <li className="rounded-xl border border-line px-3 py-2">
            <div className="flex justify-between"><span className="font-medium">WhatsApp Business</span><span>{process.env.WHATSAPP_ACCESS_TOKEN ? "Configured" : "Blocked"}</span></div>
            {!process.env.WHATSAPP_ACCESS_TOKEN && <p className="text-xs text-muted">Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID; only approved templates with opt-in.</p>}
          </li>
        </ul>
      </Card>
    </div>
  );
}
