"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { buttonClass, Card, Field, Notice } from "@/components/ui";
import { ImageUpload } from "./image-upload";
import { useApi } from "./use-api";
import { useToast } from "./toast";

type VariantRow = { id?: string; name: string; sku: string; options: string; price: string; salePrice: string; stock: string; isActive: boolean };
type ImageRow = { url: string; alt: string; variantSku: string };
type Initial = { seoTitle?: string; seoDescription?: string; seoNoIndex?: boolean; id: string; title: string; description: string; categoryId: string; tags: string; shippingInfo: string; returnInfo: string; variants: VariantRow[]; images: ImageRow[] };

const blankVariant = (): VariantRow => ({ name: "Default", sku: "", options: "", price: "", salePrice: "", stock: "0", isActive: true });
const toCents = (s: string) => (s.trim() === "" ? null : /^\d+(\.\d{1,2})?$/.test(s.trim()) ? Math.round(Number(s.trim()) * 100) : NaN);

export function ProductEditor({ categories, initial, currency }: { categories: { id: string; name: string }[]; initial?: Initial; currency: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [f, setF] = useState({
    seoTitle: initial?.seoTitle ?? "",
    seoDescription: initial?.seoDescription ?? "",
    seoNoIndex: initial?.seoNoIndex ?? false,
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    categoryId: initial?.categoryId ?? "",
    tags: initial?.tags ?? "",
    shippingInfo: initial?.shippingInfo ?? "",
    returnInfo: initial?.returnInfo ?? "",
  });
  const [variants, setVariants] = useState<VariantRow[]>(initial?.variants ?? [blankVariant()]);
  const [images, setImages] = useState<ImageRow[]>(initial?.images ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const setV = (i: number, patch: Partial<VariantRow>) => setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const setI = (i: number, patch: Partial<ImageRow>) => setImages((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setImages((xs) => {
    const next = [...xs];
    const [x] = next.splice(i, 1);
    next.splice(Math.max(0, Math.min(next.length, i + d)), 0, x);
    return next;
  });

  function build() {
    const local: Record<string, string> = {};
    const vs = variants.map((v, i) => {
      const price = toCents(v.price);
      const sale = toCents(v.salePrice);
      const stock = Number(v.stock);
      if (price === null || Number.isNaN(price)) local[`variants.${i}.priceCents`] = "Enter a price like 24.00";
      if (Number.isNaN(sale)) local[`variants.${i}.salePriceCents`] = "Enter a sale price like 19.99 or leave blank";
      if (!Number.isInteger(stock) || stock < 0) local[`variants.${i}.stock`] = "Stock must be a whole number ≥ 0";
      const options: Record<string, string> = {};
      for (const pair of v.options.split(",").map((s) => s.trim()).filter(Boolean)) {
        const [k, ...rest] = pair.split(":");
        if (!k?.trim() || !rest.join(":").trim()) local[`variants.${i}.options`] = "Use the format size:M, color:Blue";
        else options[k.trim()] = rest.join(":").trim();
      }
      return { id: v.id, name: v.name, sku: v.sku, options, priceCents: price ?? 0, salePriceCents: sale ?? null, stock, isActive: v.isActive };
    });
    return {
      local,
      body: {
        seoTitle: f.seoTitle.trim() || null, seoDescription: f.seoDescription.trim() || null, seoNoIndex: f.seoNoIndex,
        title: f.title,
        description: f.description,
        categoryId: f.categoryId,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
        shippingInfo: f.shippingInfo.trim() || null,
        returnInfo: f.returnInfo.trim() || null,
        variants: vs,
        images: images.map((im) => ({ url: im.url, alt: im.alt, variantSku: im.variantSku || null })),
      },
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { local, body } = build();
    if (Object.keys(local).length) {
      setErrors(local);
      return setError("Please fix the highlighted fields.");
    }
    setErrors({});
    const res = await call<{ product: { id: string } }>(initial ? "PATCH" : "POST", initial ? `/api/vendor/products/${initial.id}` : "/api/vendor/products", body);
    if (!res.ok) {
      const fe: Record<string, string> = {};
      if (Array.isArray(res.error.details)) for (const d of res.error.details as { path: string; message: string }[]) fe[d.path] = d.message;
      setErrors(fe);
      return setError(res.error.message);
    }
    push("success", initial ? "Product saved" : "Draft created");
    if (!initial) router.push(`/vendor/products/${res.data.product.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <Card title="Search appearance">
        <div className="space-y-3"><Field label="SEO title (optional)" htmlFor="pe-seo-title" hint="Leave blank for an automatic title."><input id="pe-seo-title" className="input" maxLength={100} value={f.seoTitle} onChange={e => setF({ ...f, seoTitle: e.target.value })} /></Field>
        <Field label="SEO description (optional)" htmlFor="pe-seo-description" hint="Leave blank to use the product description."><textarea id="pe-seo-description" className="input" maxLength={180} value={f.seoDescription} onChange={e => setF({ ...f, seoDescription: e.target.value })} /></Field>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.seoNoIndex} onChange={e => setF({ ...f, seoNoIndex: e.target.checked })} />Hide this product from search engines</label></div>
      </Card>
      <Card title="Details">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><Field label="Title" htmlFor="pe-title" error={errors.title} required><input id="pe-title" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field></div>
          <Field label="Category" htmlFor="pe-cat" error={errors.categoryId} required>
            <select id="pe-cat" className="input" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              <option value="">Choose a category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Tags" htmlFor="pe-tags" error={errors.tags} hint="Comma separated, e.g. handmade, gift"><input id="pe-tags" className="input" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></Field>
          <div className="md:col-span-2"><Field label="Description" htmlFor="pe-desc" error={errors.description} required><textarea id="pe-desc" className="input min-h-36" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
          <Field label="Shipping details (optional)" htmlFor="pe-ship" error={errors.shippingInfo} hint="Shown on the product page; defaults to the marketplace shipping policy.">
            <textarea id="pe-ship" className="input min-h-20" value={f.shippingInfo} onChange={(e) => setF({ ...f, shippingInfo: e.target.value })} />
          </Field>
          <Field
            label="Your return policy for this product"
            htmlFor="pe-ret"
            error={errors.returnInfo}
            hint="Required for clear buyer expectations. Follow the marketplace Vendor Return Policy. Leave blank to use the marketplace default window."
          >
            <textarea id="pe-ret" className="input min-h-24" placeholder="e.g. 30-day returns for unused items; custom orders are final sale." value={f.returnInfo} onChange={(e) => setF({ ...f, returnInfo: e.target.value })} />
          </Field>
          <p className="text-xs text-muted">
            Read the{" "}
            <a href="/policies/vendor-returns" target="_blank" rel="noreferrer" className="underline">vendor return policy</a>
            {" "}before publishing.
          </p>
        </div>
      </Card>

      <Card title="Variants" action={<button type="button" className={buttonClass("secondary", "sm")} onClick={() => setVariants((v) => [...v, { ...blankVariant(), name: "" }])}><Plus className="h-4 w-4" aria-hidden /> Add variant</button>}>
        {errors.variants && <p className="mb-3 text-sm text-danger-600">{errors.variants}</p>}
        <div className="space-y-4">
          {variants.map((v, i) => (
            <fieldset key={v.id ?? `new-${i}`} className="rounded-xl border border-line p-4" data-testid="variant-row">
              <legend className="px-1 text-sm font-medium">Variant {i + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Name" htmlFor={`v-name-${i}`} error={errors[`variants.${i}.name`]} required><input id={`v-name-${i}`} className="input" value={v.name} onChange={(e) => setV(i, { name: e.target.value })} placeholder="e.g. Medium / Blue" /></Field>
                <Field label="SKU" htmlFor={`v-sku-${i}`} error={errors[`variants.${i}.sku`]} required><input id={`v-sku-${i}`} className="input uppercase" value={v.sku} onChange={(e) => setV(i, { sku: e.target.value })} /></Field>
                <Field label={`Price (${currency})`} htmlFor={`v-price-${i}`} error={errors[`variants.${i}.priceCents`]} required><input id={`v-price-${i}`} className="input" inputMode="decimal" value={v.price} onChange={(e) => setV(i, { price: e.target.value })} /></Field>
                <Field label="Sale price" htmlFor={`v-sale-${i}`} error={errors[`variants.${i}.salePriceCents`]}><input id={`v-sale-${i}`} className="input" inputMode="decimal" value={v.salePrice} onChange={(e) => setV(i, { salePrice: e.target.value })} /></Field>
                <Field label="Stock" htmlFor={`v-stock-${i}`} error={errors[`variants.${i}.stock`]} hint={v.id ? "Use Inventory below for tracked adjustments" : undefined}><input id={`v-stock-${i}`} className="input" inputMode="numeric" value={v.stock} onChange={(e) => setV(i, { stock: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Field label="Options" htmlFor={`v-opt-${i}`} error={errors[`variants.${i}.options`]} hint="e.g. size:M, color:Blue — lets customers pick by option"><input id={`v-opt-${i}`} className="input" value={v.options} onChange={(e) => setV(i, { options: e.target.value })} /></Field></div>
                <div className="flex items-end justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={v.isActive} onChange={(e) => setV(i, { isActive: e.target.checked })} />Active</label>
                  {variants.length > 1 && <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} aria-label={`Remove variant ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden /></button>}
                </div>
              </div>
            </fieldset>
          ))}
        </div>
      </Card>

      <Card title="Images" action={<ImageUpload onUploaded={(url) => setImages((xs) => [...xs, { url, alt: f.title || "", variantSku: "" }])} />}>
        {images.length === 0 ? <p className="text-sm text-muted">Add at least one image (JPEG, PNG, WebP or GIF, up to 5 MB). The first image is the main photo.</p> : (
          <ul className="space-y-3">
            {images.map((im, i) => (
              <li key={im.url + i} className="flex flex-wrap items-start gap-3 rounded-xl border border-line p-3">
                <img src={im.url} alt="" className="h-20 w-20 rounded-lg object-cover" />
                <div className="grid min-w-48 flex-1 gap-2 sm:grid-cols-2">
                  <Field label="Alt text" htmlFor={`im-alt-${i}`} error={errors[`images.${i}.alt`]}><input id={`im-alt-${i}`} className="input" value={im.alt} onChange={(e) => setI(i, { alt: e.target.value })} placeholder="Describe the photo" /></Field>
                  <Field label="Show for variant" htmlFor={`im-v-${i}`} error={errors[`images.${i}.variantSku`]}>
                    <select id={`im-v-${i}`} className="input" value={im.variantSku} onChange={(e) => setI(i, { variantSku: e.target.value })}>
                      <option value="">All variants</option>
                      {variants.filter((v) => v.sku.trim()).map((v) => <option key={v.sku} value={v.sku.trim().toUpperCase()}>{v.name || v.sku}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="flex gap-1">
                  <button type="button" className={buttonClass("ghost", "sm")} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={buttonClass("ghost", "sm")} disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setImages((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove image"><Trash2 className="h-4 w-4" aria-hidden /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <button type="submit" className={buttonClass("primary", "lg")} disabled={pending} data-testid="save-product">{pending ? "Saving…" : initial ? "Save changes" : "Save draft"}</button>
      </div>
    </form>
  );
}

