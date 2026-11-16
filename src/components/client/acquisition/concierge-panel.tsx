"use client";

import { useState } from "react";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";
import { buttonClass } from "@/components/ui";

export function AcquisitionConcierge() {
  const { call, pending } = useApi();
  const { push } = useToast();
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState<string | null>(null);

  async function ask(preset?: string) {
    const text = preset ?? message;
    if (!text.trim()) return;
    const res = await call<{ reply?: string; answer?: string }>("POST", "/api/admin/acquisition/concierge", { message: text });
    if (!res.ok) {
      if (res.error.code !== "IN_FLIGHT") push("error", res.error.message);
      return;
    }
    setReply(res.data?.reply ?? res.data?.answer ?? "Done.");
    if (!preset) setMessage("");
  }

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">Acquisition concierge</h3>
      <p className="mt-1 text-xs text-muted">Answers from live lead data. Write actions stay approval-gated.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          "Vendors awaiting approval",
          "Approved sellers missing catalogs",
          "Compare vendor source activation",
          "Draft outreach for qualified suppliers",
        ].map((q) => (
          <button key={q} type="button" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100" disabled={pending} onClick={() => ask(q)}>
            {q}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ask about vendors or request a search" />
        <button type="button" className={buttonClass("primary", "md") + " shrink-0"} disabled={pending} onClick={() => ask()}>
          Ask
        </button>
      </div>
      {reply && <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-[13px] leading-6 text-slate-700 shadow-sm">{reply}</p>}
    </div>
  );
}
