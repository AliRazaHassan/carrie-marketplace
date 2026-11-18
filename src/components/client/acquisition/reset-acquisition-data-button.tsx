"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";

const CONFIRMATION = "CLEAR ALL ACQUISITION DATA";

export function ResetAcquisitionDataButton() {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [confirmText, setConfirmText] = useState("");

  async function clearData() {
    if (confirmText !== CONFIRMATION) return;
    const result = await call<{ deleted: Record<string, number> }>(
      "POST",
      "/api/admin/acquisition/reset",
      { confirmation: CONFIRMATION },
    );
    if (!result.ok) {
      push("error", result.error.message);
      return;
    }
    setConfirmText("");
    push("success", "Acquisition records cleared. Admin account and settings were kept.");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-slate-600">
        Permanently remove vendor leads, seller applications, searches, catalog imports, referrals,
        outreach records, invites, and agent run data. Admin users, campaign setup, acquisition
        settings, suppression records, and audit history are preserved.
      </p>
      <label className="block max-w-xl text-sm font-medium text-slate-700">
        Type <code className="rounded bg-slate-100 px-1.5 py-1">{CONFIRMATION}</code> to continue
        <input
          className="input mt-2"
          value={confirmText}
          onChange={(event) => setConfirmText(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <button
        type="button"
        className="rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        disabled={pending || confirmText !== CONFIRMATION}
        onClick={clearData}
      >
        {pending ? "Clearing records…" : "Clear acquisition records"}
      </button>
    </div>
  );
}
