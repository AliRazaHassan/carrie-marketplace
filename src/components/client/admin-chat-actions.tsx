"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { useApi } from "./use-api";

export function AdminChatActions({ conversationId, status, notes }: { conversationId: string; status: string; notes: string | null }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [body, setBody] = useState("");
  const [note, setNote] = useState(notes ?? "");
  const [error, setError] = useState<string | null>(null);

  async function reply(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await call("POST", `/api/admin/support-chat/${conversationId}/reply`, { body });
    if (!res.ok) return setError(res.error.message);
    setBody("");
    router.refresh();
  }

  async function setStatus(next: string, assignToSelf = false) {
    setError(null);
    const res = await call("PATCH", `/api/admin/support-chat/${conversationId}`, { status: next, assignToSelf, note: note || undefined });
    if (!res.ok) return setError(res.error.message);
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-4 border-t border-line pt-4">
      {error && <Notice tone="danger">{error}</Notice>}
      <form onSubmit={reply} className="space-y-3">
        <Field label="Reply as agent" htmlFor="agent-reply">
          <textarea id="agent-reply" className="input min-h-24" value={body} onChange={(e) => setBody(e.target.value)} required />
        </Field>
        <button type="submit" className={buttonClass("primary", "md")} disabled={pending || !body.trim()}>
          {pending ? "Sending…" : "Send reply"}
        </button>
      </form>
      <Field label="Internal notes" htmlFor="internal-notes">
        <textarea id="internal-notes" className="input min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={() => setStatus("ASSIGNED", true)}>
          Assign to me
        </button>
        <button type="button" className={buttonClass("secondary", "sm")} disabled={pending} onClick={() => setStatus("WAITING_CUSTOMER")}>
          Waiting on customer
        </button>
        <button type="button" className={buttonClass("secondary", "sm")} disabled={pending || status === "RESOLVED"} onClick={() => setStatus("RESOLVED")}>
          Resolve
        </button>
        <button type="button" className={buttonClass("ghost", "sm")} disabled={pending} onClick={() => setStatus("CLOSED")}>
          Close
        </button>
      </div>
    </div>
  );
}
