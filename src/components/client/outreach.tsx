"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice, StatusBadge } from "@/components/ui";
import { ActionButton } from "./action-button";
import { useApi } from "./use-api";
import { useToast } from "./toast";

type Draft = { id: string; subject: string; body: string; status: string; generatedBy: string; deliveryPending?: boolean; deliveryStatus?: string; providerMessageId?: string | null };

export function DraftEditor({ draft, hasEmail, emailReady, permitted }: { draft: Draft; hasEmail: boolean; emailReady: boolean; permitted: boolean }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const editable = draft.status === "DRAFT";
  const url = `/api/admin/drafts/${draft.id}`;

  async function save() {
    const res = await call("PATCH", url, { subject, body });
    if (!res.ok) return push("error", res.error.message);
    push("success", "Draft saved");
    router.refresh();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      push("success", "Copied to clipboard");
    } catch {
      push("error", "Couldn't access the clipboard — select and copy the text manually");
    }
  }

  return (
    <div className="rounded-xl border border-line p-4" data-testid="outreach-draft">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs"><StatusBadge status={draft.status} />{draft.deliveryStatus && draft.deliveryStatus !== "UNKNOWN" && <StatusBadge status={draft.deliveryStatus} label={draft.deliveryStatus.toLowerCase().replace(/_/g," ")} />}<span className="text-muted">{draft.generatedBy === "AI" ? "AI-generated — check every fact" : "From template"}</span></div>
      <div className="space-y-2">
        <Field label="Subject" htmlFor={`ds-${draft.id}`}><input id={`ds-${draft.id}`} className="input" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!editable} /></Field>
        <Field label="Body" htmlFor={`db-${draft.id}`}><textarea id={`db-${draft.id}`} className="input min-h-48 text-sm" value={body} onChange={(e) => setBody(e.target.value)} disabled={!editable} /></Field>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {editable && (
          <>
            <button type="button" className={buttonClass("secondary", "sm")} disabled={pending || (subject === draft.subject && body === draft.body)} onClick={save}>{pending ? "Saving…" : "Save edits"}</button>
            <ActionButton url={url} body={{ action: "approve" }} variant="primary" success="Draft approved" disabled={subject !== draft.subject || body !== draft.body} disabledReason="Save your edits first">Approve</ActionButton>
            <ActionButton url={url} body={{ action: "reject" }} variant="ghost" success="Draft rejected">Discard</ActionButton>
          </>
        )}
        {draft.status === "APPROVED" && draft.deliveryPending && <Notice tone="neutral">Delivery unconfirmed. Do not retry or record as sent until the provider confirms the outcome.</Notice>}
        {draft.status === "APPROVED" && !draft.deliveryPending && (
          <>
            {emailReady && hasEmail && permitted && <ActionButton url={url} body={{ action: "send" }} variant="primary" success="Provider accepted email; delivery not yet verified" confirm={{ title: "Send this email now?", message: "One email will be sent to the approved recipient with recorded permission.", confirmLabel: "Send" }}>Send email</ActionButton>}
            <button type="button" className={buttonClass("secondary", "sm")} disabled={!permitted} onClick={copy}>Copy text</button>
            <ActionButton disabled={!permitted} url={url} body={{ action: "mark_sent_manually" }} success="Recorded as sent" confirm={{ title: "Mark as sent manually?", message: "Use this only after you've sent the message yourself." }}>Mark as sent manually</ActionButton>
          </>
        )}
      </div>
      {draft.status === "APPROVED" && emailReady && !hasEmail && <div className="mt-2"><Notice tone="neutral">Add a contact email found on their website to send from here.</Notice></div>}
    </div>
  );
}

export function InviteLinkButton({ leadId }: { leadId: string }) {
  const { call, pending } = useApi();
  const { push } = useToast();
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  async function create() {
    const res = await call<{ url: string }>("POST", `/api/admin/leads/${leadId}`, { action: "invite" });
    if (!res.ok) return push("error", res.error.message);
    setLink(res.data.url);
    router.refresh();
  }
  return (
    <div className="w-full sm:w-auto">
      <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={create}>{pending ? "Creating…" : "Create invite link"}</button>
      {link && (
        <div className="mt-2 rounded-lg bg-sand p-2 text-xs">
          <div className="mb-1 font-medium">Marketplace seller registration link (attribution not connected):</div>
          <input readOnly className="input font-mono text-xs" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
        </div>
      )}
    </div>
  );
}
