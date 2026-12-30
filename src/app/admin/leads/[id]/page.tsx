import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/page-data";
import { emailOutreachReady } from "@/lib/email";
import type { Evidence } from "@/features/vendor-recruitment/extract";
import type { FactorScore } from "@/features/vendor-recruitment/scoring";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm } from "@/components/client/json-form";
import { ONBOARDING_STEPS } from "@/features/vendor-acquisition/onboarding";
import { getRequiredOnboardingProgress } from "@/features/vendor-acquisition/onboarding-progress";
import { DraftEditor, InviteLinkButton } from "@/components/client/outreach";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await db.vendorLead.findUnique({
    where: { id },
    include: {
      onboarding: true,
      permissions: true,
      drafts: { orderBy: { createdAt: "desc" } },
      activities: { orderBy: { createdAt: "desc" }, take: 40 },
    },
  });
  if (!lead) notFound();
  const evidence = (lead.evidence ?? []) as Evidence[];
  const factors = (lead.scoreBreakdown ?? []) as FactorScore[];
  const emailReady = emailOutreachReady();
  const url = `/api/admin/leads/${lead.id}`;
  const checklist = (lead.onboarding?.checklistJson ?? []) as { key: string; done: boolean; note?: string }[];
  const progress = getRequiredOnboardingProgress(ONBOARDING_STEPS, checklist);
  const emailPerm = lead.permissions.find(p => p.channel === "EMAIL");
  const suppressed = lead.contactEmail ? await db.suppressionRecord.findUnique({ where: { channel_value: { channel: "EMAIL", value: lead.contactEmail.toLowerCase().trim() } } }) : null;
  const consentRecorded = !suppressed && !!emailPerm?.granted && !!emailPerm.evidenceNote && emailPerm.recipient === lead.contactEmail?.toLowerCase().trim();

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/leads" className="hover:underline">← Recruitment</Link>} title={lead.businessName} description={<>{lead.websiteUrl ? <a href={lead.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">{lead.websiteUrl}</a> : "No website"} · added {dateFmt(lead.createdAt)} via {lead.sourceType.toLowerCase().replace("_", " ")}</>} actions={<StatusBadge status={lead.status} />} />
      {lead.convertedVendorRef && (
        <Notice tone="ok" title="Linked marketplace vendor">
          Carrie vendor ref: <code>{lead.convertedVendorRef}</code>
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={`Fit score ${lead.score}/100`}>
          <p className="mb-3 text-xs text-muted">Heuristic score from publicly visible signals. Weights are configurable in Settings. It is guidance, not a verdict.</p>
          <ul className="space-y-2 text-sm">
            {factors.map((f) => (
              <li key={f.key}>
                <div className="flex justify-between"><span className="font-medium">{f.label}</span><span className="tabular-nums">{f.score}/100 × {f.weight}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-sand"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${f.score}%` }} /></div>
                <div className="text-xs text-muted">{f.explanation}</div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Evidence (found on the source page)">
          {evidence.length === 0 ? <p className="text-sm text-muted">No evidence recorded.</p> : (
            <ul className="space-y-2 text-sm">
              {evidence.map((e, i) => (
                <li key={i} className="rounded-lg bg-sand/60 p-2">
                  <span className="font-medium">{e.field.replace(/_/g, " ")}:</span> <span className="break-words">{e.value}</span>
                  <div className="break-all text-xs text-muted">source: <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">{e.sourceUrl}</a>{e.snippet ? ` · “${e.snippet}”` : ""}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Lead details">
          <dl className="mb-4 grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-muted">Category</dt><dd>{lead.category ?? "—"}</dd></div>
            <div><dt className="text-muted">Location</dt><dd>{lead.location ?? "—"}</dd></div>
            <div><dt className="text-muted">Phone (from site)</dt><dd>{lead.phone ?? "—"}</dd></div>
            <div><dt className="text-muted">Contact page</dt><dd>{lead.contactPageUrl ? <a href={lead.contactPageUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline">open</a> : "—"}</dd></div>
            {lead.description && <div className="col-span-2"><dt className="text-muted">Description</dt><dd>{lead.description}</dd></div>}
          </dl>
          <JsonForm url={url} extra={{ action: "update" }} columns={2} fields={[
            { name: "status", label: "Status", kind: "select", options: ["DISCOVERED","RESEARCHING","QUALIFIED","OUTREACH_ELIGIBLE","CONTACTED","REPLIED","INTERESTED","NEGOTIATING","CATALOG_REQUESTED","CATALOG_RECEIVED","VERIFICATION","AGREEMENT_PENDING","APPROVED","ONBOARDING","ACTIVE","REJECTED","DO_NOT_CONTACT"].map((s) => ({ value: s, label: s.toLowerCase().replace(/_/g, " ") })) },
            { name: "followUpAt", label: "Follow-up date", kind: "date", nullable: true },
            { name: "contactEmail", label: "Contact email", kind: "email", nullable: true, hint: "Only addresses the business published" },
            { name: "notes", label: "Notes", kind: "textarea", nullable: true, wide: true },
          ]} initial={{ status: lead.status, followUpAt: lead.followUpAt ? lead.followUpAt.toISOString().slice(0, 10) : "", contactEmail: lead.contactEmail ?? "", notes: lead.notes ?? "" }} submitLabel="Save lead" success="Lead updated" />
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <ActionButton url={`/api/admin/acquisition/leads/${lead.id}/intelligence`} success="Intelligence refreshed">Run AI intelligence</ActionButton>
            <ActionButton url={`/api/admin/acquisition/leads/${lead.id}`} body={{ action: "start_onboarding" }} success="Onboarding started">Start onboarding</ActionButton>
            {lead.websiteUrl && <ActionButton url="/api/admin/ai/vendor-research" body={{ urls: [lead.websiteUrl] }} success="Research completed; check evidence">Research website</ActionButton>}
            {lead.contactEmail && (
              <ActionButton url={`/api/admin/acquisition/leads/${lead.id}`} body={{ action: "suppress", channel: "EMAIL", value: lead.contactEmail, reason: "admin_opt_out" }} variant="danger" success="Suppressed">Suppress email</ActionButton>
            )}
          </div>
          {lead.contactEmail && <div className="mt-4 border-t border-line pt-4">
            <div className="mb-3 flex flex-wrap items-center gap-2"><StatusBadge status={suppressed ? "REJECTED" : consentRecorded ? "APPROVED" : "PENDING"} label={suppressed ? "Suppressed" : consentRecorded ? "Permission recorded" : "Permission missing"} />{emailPerm?.grantedAt && <span className="text-xs text-muted">Recorded {dateFmt(emailPerm.grantedAt)}</span>}</div>
            <p className="mb-3 text-sm text-muted">Only record permission after verifying the recipient and real permission evidence. Public addresses do not count.</p>
            <JsonForm url={`/api/admin/acquisition/leads/${lead.id}`} extra={{ action: "permission", channel: "EMAIL" }} fields={[
              { name: "recipient", label: "Confirmed recipient email", kind: "email", required: true },
              { name: "source", label: "Permission source", required: true },
              { name: "evidenceNote", label: "Who opted in, when, and how?", kind: "textarea", required: true },
              { name: "granted", label: "I verified the recipient and permission evidence", kind: "checkbox" },
            ]} initial={{ recipient: lead.contactEmail }} submitLabel="Record permission" success="Permission updated" />
          </div>}
        </Card>
        <Card title="Outreach">
          {!emailReady && <div className="mb-3"><Notice tone="neutral">Live sending is not enabled. Confirm mailbox delivery and activate the transport before using this system to send.</Notice></div>}
          <div className="mb-3"><Notice tone="neutral">Automated email send requires recorded consent. Public contact details alone are not permission.</Notice></div>
          <div className="flex flex-wrap gap-2">
            <ActionButton url="/api/admin/ai/outreach-draft" body={{ leadId: lead.id }} variant="primary" success="Draft created — review it below">Generate draft</ActionButton>
            <InviteLinkButton leadId={lead.id} />
          </div>
          <div className="mt-4 space-y-4">
            {lead.drafts.map((d) => <DraftEditor key={d.id} draft={{ id: d.id, subject: d.subject, body: d.body, status: d.status, generatedBy: d.generatedBy, deliveryPending: d.status === "APPROVED" && !!d.sentAt, deliveryStatus: d.deliveryStatus, providerMessageId: d.providerMessageId }} hasEmail={!!lead.contactEmail} emailReady={emailReady} permitted={consentRecorded && !["DO_NOT_CONTACT", "REJECTED"].includes(lead.status)} />)}
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <JsonForm url={url} extra={{ action: "log_reply" }} fields={[{ name: "body", label: "Log a reply you received", kind: "textarea", required: true }]} submitLabel="Log reply" success="Reply logged" resetOnSuccess />
          </div>
        </Card>
      </div>

      {lead.onboarding && <Card title="Marketplace seller onboarding">
        <div className="mb-4 flex flex-wrap items-center gap-3"><StatusBadge status={lead.onboarding.marketplaceVerifiedAt ? "APPROVED" : "PENDING"} label={lead.onboarding.marketplaceVerifiedAt ? "Account reconciled by admin" : "Marketplace account not reconciled"} /><span className="text-sm font-semibold">{progress.done}/{progress.total} required checks</span></div>
        <div className="mb-6 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-[#27456b]" style={{width: `${progress.percent}%`}} /></div>
        {!lead.onboarding.marketplaceVerifiedAt && lead.status === "ONBOARDING" && <div className="mb-6 rounded-xl border border-line p-4">
          <p className="mb-3 text-sm text-muted">Open the real marketplace admin, check that the vendor account matches this business, and enter its exact ID. This does not activate an account or verify it via API.</p>
          <JsonForm url={`/api/admin/acquisition/leads/${lead.id}/marketplace-link`} fields={[
            {name:"reference",label:"Marketplace vendor ID",required:true},
            {name:"evidence",label:"Verification evidence",kind:"textarea",required:true},
            {name:"confirmed",label:"I checked the account in the actual marketplace",kind:"checkbox"}
          ]} submitLabel="Reconcile account" success="Marketplace account linked by admin" />
        </div>}
        {lead.onboarding.marketplaceVerifiedAt && <p className="mb-4 text-sm text-muted">Reference: {lead.onboarding.vendorRef} · {dateFmt(lead.onboarding.marketplaceVerifiedAt)} · manually verified</p>}
        <div className="grid gap-3 md:grid-cols-2">{ONBOARDING_STEPS.map(step => {
          const item = checklist.find(c=>c.key===step.key);
          return <div key={step.key} className="rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">{step.label}</b><StatusBadge status={item?.done ? "APPROVED" : "PENDING"} label={item?.done ? "Complete" : step.requiredForActivation ? "Required" : "Optional"} /></div>
            {item?.note && <p className="mt-2 text-xs text-muted break-words">{item.note}</p>}
            <div className="mt-3"><ActionButton url={`/api/admin/acquisition/leads/${lead.id}/onboarding`} body={{key:step.key,done:!item?.done}} disabled={!["ONBOARDING","ACTIVE"].includes(lead.status) || (!item?.done && step.key==="ACCOUNT_CREATED" && !lead.onboarding?.marketplaceVerifiedAt)} variant={item?.done ? "ghost" : "secondary"} success="Checklist updated" confirm={{title:item?.done ? "Reopen this check?" : "Confirm completed check",message:"Record the actual evidence from the marketplace. This does not change the external vendor account.",requireReason:true,reasonKey:"note",reasonLabel:"Verification note"}}>{item?.done ? "Reopen" : "Confirm check"}</ActionButton></div>
          </div>;
        })}</div>
      </Card>}

      <Card title="Activity">
        <ul className="space-y-1 text-sm">
          {lead.activities.map((a) => <li key={a.id}><span className="text-muted">{dateFmt(a.createdAt, true)}</span> · <span className="font-medium">{a.type.replace(/_/g, " ").toLowerCase()}</span> · {a.body}</li>)}
        </ul>
      </Card>
    </div>
  );
}
