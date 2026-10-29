"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Star } from "lucide-react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { ActionButton } from "./action-button";
import { fieldErrors, useApi } from "./use-api";
import { useToast } from "./toast";

export function OrderPaymentActions({ number, canRetry }: { number: string; canRetry: boolean }) {
  const { call, pending } = useApi();
  const { push } = useToast();
  async function retry() {
    const res = await call<{ checkoutUrl: string }>("POST", `/api/orders/${number}`, { action: "retry_payment" });
    if (!res.ok) return push("error", res.error.message);
    window.location.assign(res.data.checkoutUrl);
  }
  return (
    <div className="flex flex-wrap gap-2">
      {canRetry && <button type="button" className={buttonClass("primary")} disabled={pending} onClick={retry} data-testid="retry-payment">{pending ? "Opening payment…" : "Complete payment"}</button>}
      <ActionButton url={`/api/orders/${number}`} body={{ action: "cancel_unpaid" }} variant="ghost" size="md" success="Order cancelled. Reserved items were released." confirm={{ title: "Cancel this unpaid order?", message: "Reserved items will be released. You have not been charged.", confirmLabel: "Cancel order" }}>
        Cancel order
      </ActionButton>
    </div>
  );
}

export function RefundRequestForm({ number, vendorOrderId, items, label }: { number: string; vendorOrderId: string; items: { id: string; title: string; max: number }[]; label: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((i) => [i.id, i.max])));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const selected = Object.entries(qty).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    const res = await call<{ refund: { amountCents: number } }>("POST", `/api/orders/${number}`, { action: "request_refund", vendorOrderId, items: selected, reason });
    if (!res.ok) {
      const fe = fieldErrors(res.error);
      return setError(fe.reason ?? res.error.message);
    }
    push("success", "Request sent. The marketplace team will review it.");
    setOpen(false);
    router.refresh();
  }

  if (!open) return <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-line p-4">
      <div className="font-semibold">{label}</div>
      {items.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-3">
          <label htmlFor={`rq-${i.id}`} className="min-w-0 flex-1 truncate">{i.title}</label>
          <select id={`rq-${i.id}`} className="input h-9 w-20 py-1" value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}>
            {Array.from({ length: i.max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      ))}
      <Field label="Reason" htmlFor={`rq-reason-${vendorOrderId}`}><textarea id={`rq-reason-${vendorOrderId}`} className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <p className="text-xs text-muted">The refund amount is calculated by the marketplace from what you paid. Requests are reviewed before money is returned.</p>
      <div className="flex gap-2">
        <button type="submit" className={buttonClass("primary", "sm")} disabled={pending}>{pending ? "Sending…" : "Submit request"}</button>
        <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function ReviewForm({ orderItemId }: { orderItemId: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ rating: 5, title: "", body: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const res = await call("POST", "/api/reviews", { orderItemId, ...f });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return push("error", res.error.message);
    }
    push("success", "Thanks for your review!");
    router.refresh();
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-1 text-xs font-medium text-brand-700 hover:underline">Write a review</button>;
  return (
    <form onSubmit={submit} className="mt-2 space-y-2 rounded-xl border border-line p-3">
      <fieldset className="flex gap-1">
        <legend className="sr-only">Rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={f.rating === n} onClick={() => setF({ ...f, rating: n })}>
            <Star className={`h-5 w-5 ${n <= f.rating ? "fill-accent-500 text-accent-500" : "text-line"}`} aria-hidden />
          </button>
        ))}
      </fieldset>
      <Field label="Title" htmlFor={`rv-t-${orderItemId}`} error={errors.title}><input id={`rv-t-${orderItemId}`} className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Review" htmlFor={`rv-b-${orderItemId}`} error={errors.body}><textarea id={`rv-b-${orderItemId}`} className="input min-h-20" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <div className="flex gap-2">
        <button type="submit" className={buttonClass("primary", "sm")} disabled={pending}>{pending ? "Posting…" : "Post review"}</button>
        <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
