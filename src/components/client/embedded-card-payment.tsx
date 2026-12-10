"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui";

type EmbeddedCheckout = { mount: (element: HTMLElement) => void; destroy: () => void };
type StripeWindow = Window & { Stripe?: (key: string) => { initEmbeddedCheckout: (options: { clientSecret: string; onComplete: () => void }) => Promise<EmbeddedCheckout> } };

/** Card data stays inside Stripe's iframe and never passes through our API. */
export function EmbeddedCardPayment({ publishableKey, clientSecret, orderNumber }: { publishableKey: string; clientSecret: string; orderNumber: string }) {
  const target = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!ready || !target.current) return;
    let cancelled = false;
    let checkout: EmbeddedCheckout | undefined;
    const stripe = (window as StripeWindow).Stripe;
    setLoading(true);
    setError(false);
    if (!stripe) { setError(true); setLoading(false); return; }
    stripe(publishableKey).initEmbeddedCheckout({ clientSecret, onComplete: () => {
      window.location.assign(`/account/orders/${encodeURIComponent(orderNumber)}?paid=1`);
    } }).then(instance => {
      if (cancelled) { instance.destroy(); return; }
      checkout = instance;
      if (target.current) instance.mount(target.current);
      setLoading(false);
    }).catch(() => { if (!cancelled) { setError(true); setLoading(false); } });
    return () => { cancelled = true; checkout?.destroy(); };
  }, [ready, publishableKey, clientSecret, orderNumber, attempt]);
  return <div className="mt-5" data-testid="embedded-card-payment">
    <Script id="stripe-payment-library" src="https://js.stripe.com/v3/" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => { setError(true); setLoading(false); }} />
    {loading && <p role="status" className="py-5 text-sm text-muted">Loading secure card form…</p>}
    {error && <Notice tone="danger">The secure card form could not load. No payment has been confirmed. <button type="button" className="font-medium underline" onClick={() => ready ? setAttempt(a => a + 1) : window.location.reload()}>Try again</button></Notice>}
    <div ref={target} aria-label="Secure Stripe card payment" />
  </div>;
}
