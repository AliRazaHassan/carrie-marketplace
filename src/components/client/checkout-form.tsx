"use client";

import Link from "next/link";
import { EmbeddedCardPayment } from "./embedded-card-payment";
import { useState } from "react";
import { Lock } from "lucide-react";
import type { CartView } from "@/features/cart/service";
import { buttonClass, Notice } from "@/components/ui";
import { AddressFields, cleanAddress, emptyAddress } from "./address-fields";
import { apiCall, fieldErrors, useApi } from "./use-api";
import { useStorefront } from "./storefront-provider";

type Props = { cart: CartView; addresses: { id: string; label: string; isDefault: boolean }[]; defaultName: string; providerLabel: string; returnPolicy: string; stripePublishableKey?: string };

export function CheckoutForm({ cart, addresses, defaultName, providerLabel, returnPolicy, stripePublishableKey }: Props) {
  const { call, pending } = useApi();
  const { updateCart } = useStorefront();
  const [idempotencyKey] = useState(() => crypto.randomUUID() + "-" + Date.now().toString(36));
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "new");
  const [address, setAddress] = useState(emptyAddress(defaultName));
  const [saveAddress, setSaveAddress] = useState(addresses.length === 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [payment, setPayment] = useState<{ orderNumber: string; clientSecret: string } | null>(null);
  const fmt = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: cart.currency }).format(c / 100);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const body = addressId === "new" ? { idempotencyKey, address: cleanAddress(address), saveAddress } : { idempotencyKey, addressId };
    const res = await call<{ orderNumber: string; checkoutUrl: string; clientSecret?: string }>("POST", "/api/checkout/session", body);
    if (!res.ok) {
      setErrors(Object.fromEntries(Object.entries(fieldErrors(res.error)).map(([k, v]) => [k.replace(/^address\./, ""), v])));
      setError(res.error.message);
      return;
    }
    if (res.data.clientSecret && stripePublishableKey) {
      setPayment({ orderNumber: res.data.orderNumber, clientSecret: res.data.clientSecret });
      void apiCall<{ cart: CartView }>("GET", "/api/cart").then(result => { if (result.ok) updateCart(result.data.cart); });
      window.history.replaceState(null, "", res.data.checkoutUrl);
      return;
    }
    setRedirecting(true);
    window.location.assign(res.data.checkoutUrl);
  }

  return (
    <form onSubmit={submit} className="mt-6 grid gap-8 lg:grid-cols-[1fr_24rem]" noValidate>
      <div className="space-y-6">
        <section className="card p-5 sm:p-6">
          <fieldset disabled={!!payment}>
          <h2 className="mb-4 text-lg font-semibold">Shipping address</h2>
          {addresses.length > 0 && (
            <fieldset className="mb-4 space-y-2">
              <legend className="sr-only">Choose an address</legend>
              {addresses.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="radio" name="address" className="mt-0.5 accent-brand-700" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                  <span>{a.label}{a.isDefault && <span className="ml-2 text-xs text-muted">(default)</span>}</span>
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="address" className="accent-brand-700" checked={addressId === "new"} onChange={() => setAddressId("new")} />
                Use a new address
              </label>
            </fieldset>
          )}
          {addressId === "new" && (
            <>
              <AddressFields value={address} onChange={setAddress} errors={errors} />
              <label className="mt-4 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                Save this address to my account
              </label>
            </>
          )}
          </fieldset>
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-2 text-lg font-semibold">Payment</h2>
          <p className="flex items-center gap-2 text-sm text-muted"><Lock className="h-4 w-4" aria-hidden /> {providerLabel}. {stripePublishableKey ? "Enter your card securely below after confirming your shipping address." : "Continue to the secure payment step."} Your order is only confirmed once payment is verified.</p>
          {payment && stripePublishableKey && <EmbeddedCardPayment publishableKey={stripePublishableKey} clientSecret={payment.clientSecret} orderNumber={payment.orderNumber} />}
        </section>
      </div>

      <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-lg font-semibold">Order summary</h2>
        {cart.groups.map((g) => (
          <div key={g.vendorId} className="text-sm">
            <div className="font-medium">{g.vendorName}</div>
            <ul className="mt-1 space-y-1 text-muted">
              {g.lines.map((l) => (
                <li key={l.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{l.quantity} × {l.title} ({l.variantName})</span><span className="tabular-nums">{fmt(l.lineTotalCents)}</span></li>
              ))}
              <li className="flex justify-between"><span>Shipping</span><span className="tabular-nums">{g.shippingCents === 0 ? "Free" : fmt(g.shippingCents)}</span></li>
            </ul>
          </div>
        ))}
        <dl className="space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{fmt(cart.subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt>Shipping</dt><dd className="tabular-nums">{fmt(cart.shippingCents)}</dd></div>
          {cart.taxCents > 0 && <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{fmt(cart.taxCents)}</dd></div>}
          <div className="flex justify-between pt-1 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums" data-testid="checkout-total">{fmt(cart.totalCents)}</dd></div>
        </dl>
        {error && <Notice tone="danger">{error}</Notice>}
        <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending || redirecting || cart.hasIssues || !!payment} data-testid="place-order">
          {payment ? "Complete card payment above" : pending ? "Reserving your items…" : redirecting ? "Opening payment…" : `${stripePublishableKey ? "Continue to card payment" : "Continue to payment"} · ${fmt(cart.totalCents)}`}
        </button>
        {payment && <Link className="block text-sm font-medium underline" href={`/account/orders/${payment.orderNumber}`}>View pending order</Link>}
        <p className="text-xs text-muted">Items are reserved for a limited time while you pay. {returnPolicy.slice(0, 140)}{returnPolicy.length > 140 ? "…" : ""}</p>
      </aside>
    </form>
  );
}
