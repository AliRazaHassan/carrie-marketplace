"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "./use-api";
import { useToast } from "./toast";

export function FulfillmentForm({ vendorOrderId, status }: { vendorOrderId: string; status: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [f, setF] = useState({ carrier: "", trackingNumber: "", trackingUrl: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function send(target: "PROCESSING" | "SHIPPED" | "DELIVERED") {
    setError(null);
    setErrors({});
    const body = target === "SHIPPED" ? { status: target, ...f } : { status: target };
    const res = await call("PATCH", `/api/vendor/orders/${vendorOrderId}/fulfillment`, body);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    push("success", target === "SHIPPED" ? "Marked as shipped. Tracking is visible to the customer." : `Marked as ${target.toLowerCase()}`);
    router.refresh();
  }

  const canShip = ["AWAITING_FULFILLMENT", "PROCESSING", "PARTIALLY_REFUNDED"].includes(status);
  return (
    <div className="space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      {status === "AWAITING_FULFILLMENT" && <button type="button" className={buttonClass("secondary", "sm", "w-full")} disabled={pending} onClick={() => send("PROCESSING")}>Mark as processing</button>}
      {canShip && (
        <form onSubmit={(e) => { e.preventDefault(); void send("SHIPPED"); }} className="space-y-3">
          <Field label="Carrier" htmlFor="ff-carrier" error={errors.carrier} required><input id="ff-carrier" className="input" value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })} placeholder="e.g. USPS" /></Field>
          <Field label="Tracking number" htmlFor="ff-track" error={errors.trackingNumber} required><input id="ff-track" className="input" value={f.trackingNumber} onChange={(e) => setF({ ...f, trackingNumber: e.target.value })} /></Field>
          <Field label="Tracking URL (optional)" htmlFor="ff-url" error={errors.trackingUrl}><input id="ff-url" type="url" className="input" value={f.trackingUrl} onChange={(e) => setF({ ...f, trackingUrl: e.target.value })} placeholder="https://" /></Field>
          <button type="submit" className={buttonClass("primary", "md", "w-full")} disabled={pending} data-testid="mark-shipped">{pending ? "Saving…" : "Mark as shipped"}</button>
        </form>
      )}
      {status === "SHIPPED" && <button type="button" className={buttonClass("primary", "md", "w-full")} disabled={pending} onClick={() => send("DELIVERED")} data-testid="mark-delivered">Mark as delivered</button>}
    </div>
  );
}

