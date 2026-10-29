"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Notice } from "@/components/ui";
import { useApi } from "./use-api";

export function SandboxPayButtons({ refId }: { refId: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [error, setError] = useState<string | null>(null);
  async function go(outcome: "success" | "decline" | "cancel") {
    setError(null);
    const res = await call<{ redirect: string }>("POST", `/api/sandbox/checkout/${refId}`, { outcome });
    if (!res.ok) return setError(res.error.message);
    router.push(res.data.redirect);
    router.refresh();
  }
  return (
    <div className="mt-6 space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      <button type="button" className={buttonClass("primary", "lg", "w-full")} disabled={pending} onClick={() => go("success")} data-testid="sandbox-pay-success">
        {pending ? "Processing…" : "Pay (simulate success)"}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={buttonClass("secondary", "md")} disabled={pending} onClick={() => go("decline")} data-testid="sandbox-pay-decline">Simulate decline</button>
        <button type="button" className={buttonClass("ghost", "md")} disabled={pending} onClick={() => go("cancel")}>Cancel</button>
      </div>
    </div>
  );
}
