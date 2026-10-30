"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Minus, Plus, Star } from "lucide-react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";
import { plural } from "@/lib/text";
import { useStorefront } from "./storefront-provider";

type Variant = { id: string; name: string; sku: string; options: Record<string, string>; priceCents: number; salePriceCents: number | null; stock: number };
type Img = { id: string; url: string; alt: string; variantId: string | null };
type Props = {
  currency: string;
  lowStockThreshold: number;
  product: { id: string; title: string; description: string; vendor: { name: string; slug: string }; images: Img[]; variants: Variant[]; rating: number | null; reviewCount: number; shippingInfo?: string; returnInfo?: string };
};

export function ProductPurchase({ product, currency, lowStockThreshold }: Props) {
  const router = useRouter();
  const { push } = useToast();
  const { call, pending } = useApi();
  const { format: fmt, approximate, currency: displayCurrency } = useStorefront();
  const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstInStock?.id);
  const [qty, setQty] = useState(1);
  const variant = product.variants.find((v) => v.id === variantId);
  const gallery = useMemo(() => {
    const own = product.images.filter((i) => i.variantId === variantId);
    const rest = product.images.filter((i) => i.variantId !== variantId);
    return [...own, ...rest];
  }, [product.images, variantId]);
  const [imgIdx, setImgIdx] = useState(0);
  const active = gallery[Math.min(imgIdx, gallery.length - 1)];

  const optionKeys = useMemo(() => [...new Set(product.variants.flatMap((v) => Object.keys(v.options)))], [product.variants]);
  const useOptionPickers = optionKeys.length > 0 && product.variants.every((v) => optionKeys.every((k) => v.options[k]));

  function pickOption(key: string, value: string) {
    const want = { ...(variant?.options ?? {}), [key]: value };
    const match = product.variants.find((v) => optionKeys.every((k) => v.options[k] === want[k])) ?? product.variants.find((v) => v.options[key] === value);
    if (match) {
      setVariantId(match.id);
      setQty(1);
      setImgIdx(0);
    }
  }

  async function add(buyNow: boolean) {
    if (!variant) return;
    const res = await call("POST", "/api/cart/items", { variantId: variant.id, quantity: qty });
    if (!res.ok) return push("error", res.error.message);
    router.refresh();
    if (buyNow) router.push("/checkout");
    else push("success", `Added ${qty} × ${product.title} to your cart`);
  }

  const price = variant ? variant.salePriceCents ?? variant.priceCents : null;
  const out = !variant || variant.stock <= 0;

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <div className="aspect-square overflow-hidden rounded-3xl border border-line bg-sand">
          {active ? <img src={active.url} alt={active.alt} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-muted">No image</div>}
        </div>
        {gallery.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Product images">
            {gallery.map((g, i) => (
              <button key={g.id} type="button" role="listitem" aria-label={`Show image ${i + 1}: ${g.alt}`} aria-current={i === imgIdx} onClick={() => setImgIdx(i)} className={clsx("h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2", i === imgIdx ? "border-brand-600" : "border-transparent")}>
                <img src={g.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <Link href={`/vendors/${product.vendor.slug}`} className="text-sm font-medium text-brand-700 hover:underline">{product.vendor.name}</Link>
        <h1 className="mt-1 text-3xl font-semibold leading-tight sm:text-4xl">{product.title}</h1>
        {product.rating !== null && (
          <a href="#reviews-h" className="mt-2 inline-flex items-center gap-1 text-sm text-muted">
            <Star className="h-4 w-4 fill-accent-500 text-accent-500" aria-hidden /> {product.rating.toFixed(1)} · {plural(product.reviewCount, "review")}
          </a>
        )}
        <div className="mt-4 flex items-baseline gap-3" data-testid="price">
          {price !== null && <span className="text-2xl font-semibold tabular-nums">{fmt(price)}</span>}
          {variant?.salePriceCents != null && <span className="text-muted line-through">{fmt(variant.priceCents)}</span>}
        </div>

        {approximate && <p className="mt-1 text-xs text-muted">Approximate {displayCurrency}. Checkout charges {currency}.</p>}

        {product.variants.length > 1 && (
          <div className="mt-6 space-y-4">
            {useOptionPickers ? (
              optionKeys.map((key) => {
                const values = [...new Set(product.variants.map((v) => v.options[key]))];
                return (
                  <fieldset key={key}>
                    <legend className="label capitalize">{key}: <span className="font-normal text-muted">{variant?.options[key]}</span></legend>
                    <div className="flex flex-wrap gap-2">
                      {values.map((val) => {
                        const selected = variant?.options[key] === val;
                        const anyStock = product.variants.some((v) => v.options[key] === val && v.stock > 0);
                        return (
                          <button key={val} type="button" aria-pressed={selected} onClick={() => pickOption(key, val)} className={clsx("min-h-10 rounded-lg border px-3 text-sm transition", selected ? "border-brand-700 bg-brand-50 font-medium text-brand-800" : "border-line bg-white hover:border-ink-soft", !anyStock && "text-muted line-through")}>
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })
            ) : (
              <div>
                <label htmlFor="variant" className="label">Option</label>
                <select id="variant" className="input" value={variantId} onChange={(e) => { setVariantId(e.target.value); setQty(1); setImgIdx(0); }}>
                  {product.variants.map((v) => <option key={v.id} value={v.id}>{v.name}{v.stock <= 0 ? " — sold out" : ""}</option>)}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 text-sm" aria-live="polite" data-testid="stock">
          {out ? <span className="font-medium text-danger-600">Out of stock</span> : variant!.stock <= lowStockThreshold ? <span className="font-medium text-accent-600">Only {variant!.stock} left</span> : <span className="text-ok-700">In stock</span>}
          {variant && <span className="ml-2 text-xs text-muted">SKU {variant.sku}</span>}
        </div>

        <dl className="mt-5 grid gap-3 border-y border-line py-4 text-sm">
          {variant && Object.entries(variant.options).map(([key, value]) => <div key={key} className="flex justify-between gap-4"><dt className="capitalize text-muted">{key}</dt><dd className="font-medium">{value}</dd></div>)}
          {product.shippingInfo && <div><dt className="font-medium">Delivery</dt><dd className="mt-1 text-xs leading-relaxed text-muted">{product.shippingInfo}</dd></div>}
          {product.returnInfo && <div><dt className="font-medium">Returns</dt><dd className="mt-1 text-xs leading-relaxed text-muted">{product.returnInfo}</dd></div>}
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="flex h-12 items-center rounded-lg border border-line bg-white">
            <button type="button" aria-label="Decrease quantity" className="h-full px-3 disabled:opacity-40" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="h-4 w-4" aria-hidden /></button>
            <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`Quantity ${qty}`}>{qty}</span>
            <button type="button" aria-label="Increase quantity" className="h-full px-3 disabled:opacity-40" disabled={!variant || qty >= Math.min(99, variant.stock)} onClick={() => setQty((q) => q + 1)}><Plus className="h-4 w-4" aria-hidden /></button>
          </div>
          <button type="button" className={buttonClass("primary", "lg", "flex-1 min-w-40")} disabled={out || pending} onClick={() => add(false)} data-testid="add-to-cart">
            {pending ? "Adding…" : out ? "Sold out" : "Add to cart"}
          </button>
          <button type="button" className={buttonClass("accent", "lg", "w-full sm:w-auto")} disabled={out || pending} onClick={() => add(true)}>
            Buy now
          </button>
        </div>
        <p className="mt-4 text-xs text-muted">Prices, stock and shipping are confirmed again at checkout.</p>
      </div>
    </div>
  );
}

