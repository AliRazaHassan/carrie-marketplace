"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function TicketReply({ ticketId, canSetStatus, currentStatus }: { ticketId: string; canSetStatus: boolean; currentStatus: string; viewerRole: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [body, setBody] = useState("");
  const [status, setStatus] = useState(currentStatus === "OPEN" ? "IN_PROGRESS" : currentStatus);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await call("POST", `/api/support/${ticketId}`, canSetStatus ? { body, status } : { body });
    if (!res.ok) return push("error", res.error.message);
    setBody("");
    push("success", "Reply sent");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <label htmlFor="reply" className="label">Reply</label>
      <textarea id="reply" className="input min-h-28" value={body} onChange={(e) => setBody(e.target.value)} required />
      <div className="flex flex-wrap items-center gap-3">
        {canSetStatus && (
          <select aria-label="Ticket status" className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option>
          </select>
        )}
        <button type="submit" className={buttonClass("primary")} disabled={pending || !body.trim()}>{pending ? "Sending…" : "Send reply"}</button>
      </div>
    </form>
  );
}
