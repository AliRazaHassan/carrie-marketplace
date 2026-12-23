"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import type { CartView as Cart } from "@/features/cart/service";
import { MAX_LINE_QTY } from "@/lib/commerce";
import { ButtonLink, buttonClass, EmptyState, Notice } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";
import { useStorefront } from "./storefront-provider";

export function CartView({ cart, signedIn, checkoutAvailable }: { cart: Cart; signedIn: boolean; checkoutAvailable: boolean }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const { format, approximate, currency: displayCurrency, baseCurrency } = useStorefront();
  const fmt = (c: number) => format(c);

  async function setQty(id: string, quantity: number) {
    const res = await call("PATCH", `/api/cart/items/${id}`, { quantity });
    if (!res.ok) push("error", res.error.message);
    router.refresh();
  }
  async function remove(id: string) {
    const res = await call("DELETE", `/api/cart/items/${id}`);
    if (!res.ok) push("error", res.error.message);
    router.refresh();
  }

  if (cart.groups.length === 0) {
    return <div className="mt-6"><EmptyState title="Your cart is empty" description="Browse products from independent shops and add your favourites." action={<ButtonLink href="/products">Start shopping</ButtonLink>} /></div>;
  }

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        {cart.hasIssues && <Notice tone="warn" title="Some items need attention">Remove or adjust the highlighted items before checking out.</Notice>}
        {cart.groups.map((g) => (
          <section key={g.vendorId} className="card overflow-hidden" aria-label={`Items from ${g.vendorName}`} data-testid="cart-vendor-group">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sand/50 px-4 py-3 text-sm">
              <span>Shipped by <Link href={`/vendors/${g.vendorSlug}`} className="font-semibold hover:underline">{g.vendorName}</Link></span>
              <span className="text-muted">Shipping: {g.shippingCents === 0 && g.subtotalCents > 0 ? "Free" : fmt(g.shippingCents)}</span>
            </header>
            <ul className="divide-y divide-line">
              {g.lines.map((l) => (
                <li key={l.id} className="flex gap-4 p-4" data-testid="cart-line">
                  <Link href={`/products/${l.productSlug}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-sand">
                    {l.imageUrl && <img src={l.imageUrl} alt="" className="h-full w-full object-cover" />}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${l.productSlug}`} className="font-medium hover:underline">{l.title}</Link>
                    <div className="text-sm text-muted">{l.variantName}</div>
                    {l.issue && <div className="mt-1 text-sm font-medium text-danger-600" role="alert">{l.issue}</div>}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <label className="sr-only" htmlFor={`qty-${l.id}`}>Quantity for {l.title}</label>
                      <select id={`qty-${l.id}`} className="input h-9 w-20 py-1" value={l.quantity} disabled={pending || l.stock <= 0} onChange={(e) => setQty(l.id, Number(e.target.value))}>
                        {Array.from({ length: Math.max(l.quantity, Math.min(MAX_LINE_QTY, l.stock)) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      <button type="button" onClick={() => remove(l.id)} disabled={pending} className="inline-flex items-center gap-1 text-sm text-muted hover:text-danger-600" aria-label={`Remove ${l.title}`}>
                        <Trash2 className="h-4 w-4" aria-hidden /> Remove
                      </button>
                    </div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-semibold tabular-nums">{fmt(l.lineTotalCents)}</div>
                    {l.quantity > 1 && <div className="text-xs text-muted">{fmt(l.unitPriceCents)} each</div>}
                    {l.regularPriceCents > l.unitPriceCents && <div className="text-xs text-accent-600">Sale</div>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-24" aria-label="Order summary">
        <h2 className="text-lg font-semibold">Summary</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt>Items ({cart.itemCount})</dt><dd className="tabular-nums">{fmt(cart.subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt>Shipping ({cart.groups.length} {cart.groups.length === 1 ? "shop" : "shops"})</dt><dd className="tabular-nums">{fmt(cart.shippingCents)}</dd></div>
          {cart.taxCents > 0 && <div className="flex justify-between"><dt>Estimated tax</dt><dd className="tabular-nums">{fmt(cart.taxCents)}</dd></div>}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums" data-testid="cart-total">{fmt(cart.totalCents)}</dd></div>
        </dl>
        {!checkoutAvailable ? (
          <Notice tone="warn" title="Checkout is temporarily unavailable">Online payment isn&apos;t set up yet, so orders can&apos;t be placed. Your cart is saved — please check back soon.</Notice>
        ) : signedIn ? (
          cart.hasIssues ? (
            <button type="button" disabled className={buttonClass("primary", "lg", "w-full")}>Fix cart issues to continue</button>
          ) : (
            <Link href="/checkout" className={buttonClass("primary", "lg", "w-full")} data-testid="go-checkout">Checkout</Link>
          )
        ) : (
          <>
            <Link href="/login?next=/checkout" className={buttonClass("primary", "lg", "w-full")} data-testid="go-checkout">Sign in to check out</Link>
            <p className="text-center text-xs text-muted">Your cart is saved and will be kept when you sign in or <Link href="/register?next=/checkout" className="underline">create an account</Link>.</p>
          </>
        )}
        {approximate && (
          <p className="text-xs text-muted">
            Totals shown in {displayCurrency} are estimates. Checkout charges {baseCurrency} ({new Intl.NumberFormat("en-US", { style: "currency", currency: cart.currency }).format(cart.totalCents / 100)}).
          </p>
        )}
        <p className="text-xs text-muted">Each shop ships its items separately. Final prices and stock are confirmed at checkout in {baseCurrency}.</p>
      </aside>
    </div>
  );
}
