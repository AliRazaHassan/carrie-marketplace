"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function AdminRefundForm({ vendorOrderId, items }: { vendorOrderId: string; items: { id: string; title: string; max: number }[] }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((i) => [i.id, 0])));
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (items.length === 0) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const selected = Object.entries(qty).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    if (!selected.length) return setError("Select at least one item");
    const res = await call<{ refund: { status: string } }>("POST", "/api/admin/refunds", { vendorOrderId, items: selected, reason, restock });
    if (!res.ok) return setError(res.error.message);
    push(res.data.refund.status === "PROCESSED" ? "success" : "error", res.data.refund.status === "PROCESSED" ? "Refund processed with the payment provider" : `Refund status: ${res.data.refund.status}. Check the Refunds page.`);
    setOpen(false);
    router.refresh();
  }

  if (!open) return <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setOpen(true)}>Issue refund</button>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="font-semibold">Issue a refund</div>
      {items.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-3 text-sm">
          <label htmlFor={`ar-${i.id}`} className="min-w-0 flex-1 truncate">{i.title}</label>
          <select id={`ar-${i.id}`} className="input h-9 w-20 py-1" value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}>
            {Array.from({ length: i.max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      ))}
      <Field label="Reason (shared with customer and vendor)" htmlFor={`ar-reason-${vendorOrderId}`}><textarea id={`ar-reason-${vendorOrderId}`} className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={restock} onChange={(e) => setRestock(e.target.checked)} />Return items to stock</label>
      {error && <Notice tone="danger">{error}</Notice>}
      <p className="text-xs text-muted">The amount (items, proportional tax, and shipping when the whole shipment is refunded) is calculated by the server. The refund is sent to the payment provider immediately.</p>
      <div className="flex gap-2">
        <button type="submit" className={buttonClass("danger", "sm")} disabled={pending}>{pending ? "Refunding…" : "Refund now"}</button>
        <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
