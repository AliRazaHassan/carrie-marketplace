"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function PayoutRequestForm({ maxCents, minCents, currency }: { maxCents: number; minCents: number; currency: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [amount, setAmount] = useState((maxCents / 100).toFixed(2));
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim())) return setError("Enter an amount like 120.00");
    const cents = Math.round(Number(amount) * 100);
    if (cents > maxCents || cents < minCents) return setError(`Enter between ${(minCents / 100).toFixed(2)} and ${(maxCents / 100).toFixed(2)}`);
    const res = await call("POST", "/api/vendor/payouts", { amountCents: cents });
    if (!res.ok) return setError(res.error.message);
    push("success", "Payout requested. The marketplace team will review it.");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="w-48"><Field label={`Amount (${currency})`} htmlFor="po-amt" error={error}><input id="po-amt" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field></div>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Requesting…" : "Request payout"}</button>
    </form>
  );
}
