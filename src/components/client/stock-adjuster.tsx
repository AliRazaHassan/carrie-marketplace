"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function StockAdjuster({ variantId }: { variantId: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(delta);
    if (!Number.isInteger(n) || n === 0) return push("error", "Enter a whole number like 10 or -2");
    const res = await call<{ stock: number }>("POST", `/api/vendor/variants/${variantId}/stock`, { delta: n, note: note.trim() || undefined });
    if (!res.ok) return push("error", res.error.message);
    setDelta("");
    setNote("");
    push("success", `Stock is now ${res.data.stock}`);
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`d-${variantId}`}>Adjust by</label>
      <input id={`d-${variantId}`} className="input h-9 w-24" inputMode="numeric" placeholder="+10 / -2" value={delta} onChange={(e) => setDelta(e.target.value)} />
      <label className="sr-only" htmlFor={`n-${variantId}`}>Note</label>
      <input id={`n-${variantId}`} className="input h-9 w-36" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="submit" className={buttonClass("secondary", "sm")} disabled={pending || !delta}>{pending ? "Saving…" : "Adjust"}</button>
    </form>
  );
}
