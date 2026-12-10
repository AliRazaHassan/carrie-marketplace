"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Minus, Plus, ShieldCheck, X } from "lucide-react";
import type { CartView } from "@/features/cart/service";
import { MAX_LINE_QTY } from "@/lib/commerce";
import { buttonClass } from "@/components/ui";
import { apiCall } from "./use-api";
import { useToast } from "./toast";

/** Display-only estimates. Checkout always charges the store currency. */
const FROM_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  PKR: 278,
};
export const DISPLAY_CURRENCIES = ["USD", "EUR", "GBP", "PKR"] as const;
type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

type QuickProduct = {
  slug: string;
  title: string;
  description: string;
  vendor: { name: string; slug: string };
  category: { name: string } | null;
  images: { url: string; alt: string; variantId: string | null }[];
  variants: {
    id: string;
    name: string;
    sku: string;
    options: Record<string, string>;
    priceCents: number;
    salePriceCents: number | null;
    inStock: boolean;
    stock: number;
  }[];
};

type Storefront = {
  currency: DisplayCurrency;
  setCurrency: (c: DisplayCurrency) => void;
  baseCurrency: string;
  format: (cents: number) => string;
  approximate: boolean;
  wished: (slug: string) => boolean;
  toggleWish: (slug: string, title: string) => void;
  openCart: () => void;
  openQuickView: (slug: string) => void;
  prefetchQuickView: (slug: string) => void;
  cartCount: number;
  updateCart: (cart: CartView) => void;
};

const quickRequests = new Map<
  string,
  ReturnType<typeof apiCall<{ product: QuickProduct }>>
>();
function loadQuick(slug: string) {
  let request = quickRequests.get(slug);
  if (!request) {
    request = apiCall<{ product: QuickProduct }>(
      "GET",
      `/api/products/${encodeURIComponent(slug)}`,
    );
    quickRequests.set(slug, request);
    void request.finally(() => {
      setTimeout(() => quickRequests.delete(slug), 2000);
    });
  }
  return request;
}
const prefetchQuickView = (slug: string) => {
  void loadQuick(slug);
};

const Ctx = createContext<Storefront | null>(null);

export function useStorefront() {
  const ctx = useContext(Ctx);
  if (!ctx)
    throw new Error("useStorefront must be used inside StorefrontProvider");
  return ctx;
}

export function StorefrontProvider({
  children,
  initialCart,
  signedIn,
  baseCurrency,
  freeShippingCents,
}: {
  children: ReactNode;
  initialCart: CartView;
  signedIn: boolean;
  baseCurrency: string;
  freeShippingCents: number | null;
}) {
  const router = useRouter();
  const { push } = useToast();
  const reduce = useReducedMotion();
  const [currency, setCurrencyState] = useState<DisplayCurrency>("USD");
  const [wishes, setWishes] = useState<string[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartView>(initialCart);
  const [quickSlug, setQuickSlug] = useState<string | null>(null);
  const [quick, setQuick] = useState<QuickProduct | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [pending, setPending] = useState(false);

  useEffect(() => setCart(initialCart), [initialCart]);
  useEffect(() => {
    const saved = localStorage.getItem("mp_display_currency");
    if (saved && (DISPLAY_CURRENCIES as readonly string[]).includes(saved))
      setCurrencyState(saved as DisplayCurrency);
    try {
      const w = JSON.parse(localStorage.getItem("mp_wishlist") ?? "[]");
      if (Array.isArray(w)) setWishes(w.filter((x) => typeof x === "string"));
    } catch {
      /* ignore a corrupt wishlist */
    }
  }, []);

  useEffect(() => {
    if (!cartOpen && !quickSlug) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuickSlug(null);
        setCartOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [cartOpen, quickSlug]);

  const setCurrency = useCallback((c: DisplayCurrency) => {
    setCurrencyState(c);
    localStorage.setItem("mp_display_currency", c);
  }, []);

  const approximate = baseCurrency === "USD" && currency !== "USD";
  const format = useCallback(
    (cents: number) => {
      const code = baseCurrency === "USD" ? currency : baseCurrency;
      const rate = baseCurrency === "USD" ? (FROM_USD[currency] ?? 1) : 1;
      const amount = (cents / 100) * rate;
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: code,
      }).format(amount);
    },
    [baseCurrency, currency],
  );

  const toggleWish = useCallback(
    (slug: string, title: string) => {
      setWishes((prev) => {
        const next = prev.includes(slug)
          ? prev.filter((s) => s !== slug)
          : [...prev, slug];
        localStorage.setItem("mp_wishlist", JSON.stringify(next));
        push(
          "success",
          prev.includes(slug)
            ? `Removed ${title} from your wishlist`
            : `Saved ${title}`,
        );
        return next;
      });
    },
    [push],
  );

  const openQuickView = useCallback((slug: string) => {
    setQuickSlug(slug);
    setQuick(null);
    setQuickError(null);
    setImgIdx(0);
    setQty(1);
  }, []);

  useEffect(() => {
    if (!quickSlug) return;
    let cancel = false;
    loadQuick(quickSlug).then((res) => {
      if (cancel) return;
      if (!res.ok) {
        setQuickError(res.error.message);
        return;
      }
      setQuick(res.data.product);
      const first =
        res.data.product.variants.find((v) => v.inStock) ??
        res.data.product.variants[0];
      setVariantId(first?.id ?? null);
    });
    return () => {
      cancel = true;
    };
  }, [quickSlug]);

  async function addVariant(id: string, quantity: number, title: string) {
    if (pending) return;
    setPending(true);
    const res = await apiCall<{ cart: CartView }>("POST", "/api/cart/items", {
      variantId: id,
      quantity,
    });
    setPending(false);
    if (!res.ok) return push("error", res.error.message);
    setCart(res.data.cart);
    push("success", `Added ${quantity} × ${title} to your bag`);
    setQuickSlug(null);
    setCartOpen(true);
    router.refresh();
  }

  async function setLineQty(id: string, quantity: number) {
    const res = await apiCall<{ cart: CartView }>(
      "PATCH",
      `/api/cart/items/${id}`,
      { quantity },
    );
    if (!res.ok) return push("error", res.error.message);
    setCart(res.data.cart);
    router.refresh();
  }

  async function removeLine(id: string) {
    const res = await apiCall<{ cart: CartView }>(
      "DELETE",
      `/api/cart/items/${id}`,
    );
    if (!res.ok) return push("error", res.error.message);
    setCart(res.data.cart);
    router.refresh();
  }

  const value = useMemo<Storefront>(
    () => ({
      currency,
      setCurrency,
      baseCurrency,
      format,
      approximate,
      wished: (slug) => wishes.includes(slug),
      toggleWish,
      openCart: () => setCartOpen(true),
      openQuickView,
      prefetchQuickView,
      cartCount: cart.itemCount,
      updateCart: setCart,
    }),
    [
      currency,
      setCurrency,
      baseCurrency,
      format,
      approximate,
      wishes,
      toggleWish,
      openQuickView,
      cart.itemCount,
    ],
  );

  const variant = quick?.variants.find((v) => v.id === variantId) ?? null;
  const gallery = quick
    ? [
        ...quick.images.filter((i) => i.variantId === variantId),
        ...quick.images.filter((i) => i.variantId !== variantId),
      ]
    : [];
  const activeImg = gallery[Math.min(imgIdx, Math.max(0, gallery.length - 1))];
  const shipGap = freeShippingCents
    ? cart.groups
        .map((g) => ({
          name: g.vendorName,
          gap: Math.max(0, freeShippingCents - g.subtotalCents),
        }))
        .filter((g) => g.gap > 0)
        .sort((a, b) => a.gap - b.gap)[0]
    : undefined;
  const progress =
    freeShippingCents && cart.subtotalCents > 0
      ? Math.min(
          100,
          Math.round(
            (cart.subtotalCents /
              (freeShippingCents * Math.max(1, cart.groups.length))) *
              100,
          ),
        )
      : 0;

  return (
    <Ctx.Provider value={value}>
      {children}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close bag"
              className="fixed inset-0 z-[60] bg-slate-950/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Your bag"
              className="glass fixed inset-y-0 right-0 z-[70] flex w-full max-w-md flex-col"
              initial={reduce ? false : { x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={reduce ? undefined : { x: 40, opacity: 0 }}
            >
              <header className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="text-lg font-semibold">Your bag</h2>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="rounded-full p-2 hover:bg-sand"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {freeShippingCents != null && cart.groups.length > 0 && (
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted">
                      <span>
                        {shipGap
                          ? `${format(shipGap.gap)} more from ${shipGap.name} for free shipping`
                          : "Free shipping unlocked"}
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-sand">
                      <div
                        className="h-full rounded-full bg-slate-900"
                        style={{ width: `${shipGap ? progress : 100}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      Free shipping is calculated per shop. Checkout charges{" "}
                      {baseCurrency}.
                    </p>
                  </div>
                )}
                {cart.groups.length === 0 && (
                  <p className="text-sm text-muted">
                    Your bag is empty. Add something you love.
                  </p>
                )}
                {cart.groups.map((g) => (
                  <section key={g.vendorId}>
                    <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                      {g.vendorName}
                    </div>
                    <ul className="space-y-3">
                      {g.lines.map((l) => (
                        <li key={l.id} className="flex gap-3">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sand">
                            {l.imageUrl && (
                              <img
                                src={l.imageUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">
                              {l.title}
                            </div>
                            <div className="text-xs text-muted">
                              {l.variantName}
                            </div>
                            {l.issue && (
                              <div className="text-xs text-danger-600">
                                {l.issue}
                              </div>
                            )}
                            <div className="mt-1 flex items-center gap-2">
                              <button
                                type="button"
                                aria-label={`Decrease ${l.title}`}
                                className="rounded-md border border-line p-1"
                                disabled={l.quantity <= 1}
                                onClick={() => setLineQty(l.id, l.quantity - 1)}
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center text-sm tabular-nums">
                                {l.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase ${l.title}`}
                                className="rounded-md border border-line p-1"
                                disabled={
                                  l.quantity >= Math.min(MAX_LINE_QTY, l.stock)
                                }
                                onClick={() => setLineQty(l.id, l.quantity + 1)}
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                className="text-xs text-muted hover:text-danger-600"
                                onClick={() => removeLine(l.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                          <div className="text-sm font-semibold tabular-nums">
                            {format(l.lineTotalCents)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <footer className="space-y-3 border-t border-line px-5 py-4">
                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span className="tabular-nums">
                    {format(cart.subtotalCents)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Shipping</span>
                  <span className="tabular-nums">
                    {format(cart.shippingCents)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">
                    {format(cart.totalCents)}
                    {approximate ? " approx." : ""}
                  </span>
                </div>
                {approximate && (
                  <p className="text-[11px] text-muted">
                    Shown in {currency} as an estimate. You will be charged{" "}
                    {formatUsd(cart.totalCents)}.
                  </p>
                )}
                <Link
                  href={signedIn ? "/checkout" : "/login?next=/checkout"}
                  className={buttonClass("primary", "lg", "w-full")}
                  onClick={() => setCartOpen(false)}
                >
                  {signedIn ? "Checkout" : "Sign in to check out"}
                </Link>
                <button
                  type="button"
                  className="w-full text-center text-sm text-muted hover:text-ink"
                  onClick={() => {
                    setCartOpen(false);
                    router.push("/cart");
                  }}
                >
                  View full cart
                </button>
              </footer>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {quickSlug && (
          <>
            <motion.button
              type="button"
              aria-label="Close quick view"
              className="fixed inset-0 z-[60] bg-slate-950/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setQuickSlug(null)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={quick?.title ?? "Quick view"}
              className="glass fixed inset-x-3 top-[8vh] z-[70] mx-auto max-h-[84vh] max-w-3xl overflow-y-auto rounded-3xl p-4 sm:p-6"
              initial={reduce ? false : { y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? undefined : { y: 16, opacity: 0 }}
            >
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setQuickSlug(null)}
                  className="rounded-full p-2 hover:bg-sand"
                  aria-label="Close quick view"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {quickError && (
                <p className="text-sm text-danger-600">{quickError}</p>
              )}
              {!quick && !quickError && (
                <p className="text-sm text-muted">Loading…</p>
              )}
              {quick && (
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <div className="aspect-square overflow-hidden rounded-2xl bg-sand">
                      {activeImg && (
                        <img
                          src={activeImg.url}
                          alt={activeImg.alt}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    {gallery.length > 1 && (
                      <div
                        className="mt-2 flex gap-2"
                        role="list"
                        aria-label="Product images"
                      >
                        {gallery.map((g, i) => (
                          <button
                            key={g.url + i}
                            type="button"
                            aria-label={`Show image ${i + 1}`}
                            aria-current={i === imgIdx}
                            onClick={() => setImgIdx(i)}
                            className={`h-14 w-14 overflow-hidden rounded-lg border ${i === imgIdx ? "border-slate-900" : "border-transparent"}`}
                          >
                            <img
                              src={g.url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <Link
                      href={`/vendors/${quick.vendor.slug}`}
                      className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />{" "}
                      {quick.vendor.name}
                    </Link>
                    <h2 className="mt-1 text-2xl font-semibold">
                      {quick.title}
                    </h2>
                    <p className="mt-2 line-clamp-4 text-sm text-ink-soft">
                      {quick.description}
                    </p>
                    {variant && (
                      <p className="mt-3 text-xl font-semibold tabular-nums">
                        {format(variant.salePriceCents ?? variant.priceCents)}
                        {variant.salePriceCents != null && (
                          <span className="ml-2 text-sm font-normal text-muted line-through">
                            {format(variant.priceCents)}
                          </span>
                        )}
                      </p>
                    )}
                    {approximate && (
                      <p className="text-[11px] text-muted">
                        Approximate {currency}. Charged in {baseCurrency}.
                      </p>
                    )}
                    {quick.variants.length > 1 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {quick.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            aria-pressed={v.id === variantId}
                            disabled={!v.inStock}
                            onClick={() => {
                              setVariantId(v.id);
                              setQty(1);
                              setImgIdx(0);
                            }}
                            className={`min-h-10 rounded-full border px-3 text-sm ${v.id === variantId ? "border-slate-900 bg-slate-900 text-white" : "border-line bg-white"} disabled:line-through disabled:opacity-50`}
                          >
                            {v.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-3 text-sm">
                      {variant?.inStock ? (
                        <span className="text-ok-700">
                          In stock · {variant.stock} available
                        </span>
                      ) : (
                        <span className="text-danger-600">Out of stock</span>
                      )}
                    </p>
                    <dl className="mt-3 space-y-1 text-xs text-muted">
                      {quick.category && (
                        <div className="flex justify-between">
                          <dt>Category</dt>
                          <dd>{quick.category.name}</dd>
                        </div>
                      )}
                      {variant && (
                        <div className="flex justify-between">
                          <dt>SKU</dt>
                          <dd>{variant.sku}</dd>
                        </div>
                      )}
                      {variant &&
                        Object.entries(variant.options).map(([k, val]) => (
                          <div key={k} className="flex justify-between">
                            <dt className="capitalize">{k}</dt>
                            <dd>{val}</dd>
                          </div>
                        ))}
                    </dl>
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        className="rounded-lg border border-line p-2"
                        disabled={qty <= 1}
                        onClick={() => setQty((q) => q - 1)}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-6 text-center tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        className="rounded-lg border border-line p-2"
                        disabled={
                          !variant ||
                          qty >= Math.min(MAX_LINE_QTY, variant.stock)
                        }
                        onClick={() => setQty((q) => q + 1)}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      className={buttonClass("primary", "lg", "mt-4 w-full")}
                      disabled={!variant?.inStock || pending}
                      onClick={() =>
                        variant && addVariant(variant.id, qty, quick.title)
                      }
                    >
                      {variant?.inStock ? "Add to bag" : "Sold out"}
                    </button>
                    <Link
                      href={`/products/${quick.slug}`}
                      className="mt-2 block text-center text-sm text-muted hover:text-ink"
                      onClick={() => setQuickSlug(null)}
                    >
                      View full details
                    </Link>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}

function formatUsd(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
