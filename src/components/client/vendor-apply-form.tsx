"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "./use-api";

export function VendorApplyForm({ signedIn, categories, inviteToken, inviteEmail }: { signedIn: boolean; categories: string[]; inviteToken?: string; inviteEmail?: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [f, setF] = useState({
    name: "", email: inviteEmail ?? "", password: "", storeName: "", businessName: "", businessType: "individual", country: "US", region: "",
    supportEmail: inviteEmail ?? "", websiteUrl: "", productCategories: [] as string[], productSummary: "", estimatedSkuCount: "", fulfillmentMethod: "self_ship", agreeToTerms: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const sku = f.estimatedSkuCount.trim() ? Number(f.estimatedSkuCount) : undefined;
    const body = {
      ...(signedIn ? {} : { name: f.name, email: f.email, password: f.password }),
      storeName: f.storeName, businessName: f.businessName, businessType: f.businessType, country: f.country, region: f.region || undefined,
      supportEmail: f.supportEmail, websiteUrl: f.websiteUrl, productCategories: f.productCategories, productSummary: f.productSummary,
      estimatedSkuCount: Number.isFinite(sku) ? sku : undefined, fulfillmentMethod: f.fulfillmentMethod, agreeToTerms: f.agreeToTerms, inviteToken,
    };
    const res = await call("POST", "/api/vendors/apply", body);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    router.push("/vendor?applied=1");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      {!signedIn && (
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Your account</legend>
          <Field label="Your name" htmlFor="va-name" error={errors.name} required><input id="va-name" className="input" value={f.name} onChange={set("name")} autoComplete="name" /></Field>
          <Field label="Email" htmlFor="va-email" error={errors.email} required><input id="va-email" type="email" className="input" value={f.email} onChange={set("email")} autoComplete="email" /></Field>
          <div className="sm:col-span-2"><Field label="Password" htmlFor="va-password" error={errors.password} hint="At least 10 characters, with letters and numbers." required><input id="va-password" type="password" className="input" value={f.password} onChange={set("password")} autoComplete="new-password" /></Field></div>
        </fieldset>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Your shop</legend>
        <Field label="Store name" htmlFor="va-store" error={errors.storeName} required><input id="va-store" className="input" value={f.storeName} onChange={set("storeName")} /></Field>
        <Field label="Business name" htmlFor="va-biz" error={errors.businessName} required><input id="va-biz" className="input" value={f.businessName} onChange={set("businessName")} /></Field>
        <Field label="Business type" htmlFor="va-type" error={errors.businessType}>
          <select id="va-type" className="input" value={f.businessType} onChange={set("businessType")}>
            <option value="individual">Individual maker</option><option value="sole_proprietor">Sole proprietor</option><option value="partnership">Partnership</option><option value="company">Company</option><option value="nonprofit">Non-profit</option>
          </select>
        </Field>
        <Field label="Shop support email" htmlFor="va-support" error={errors.supportEmail} required><input id="va-support" type="email" className="input" value={f.supportEmail} onChange={set("supportEmail")} /></Field>
        <Field label="Country (2-letter)" htmlFor="va-country" error={errors.country} required><input id="va-country" className="input" maxLength={2} value={f.country} onChange={set("country")} /></Field>
        <Field label="State / region" htmlFor="va-region" error={errors.region}><input id="va-region" className="input" value={f.region} onChange={set("region")} /></Field>
        <div className="sm:col-span-2"><Field label="Website (optional)" htmlFor="va-web" error={errors.websiteUrl}><input id="va-web" type="url" className="input" placeholder="https://" value={f.websiteUrl} onChange={set("websiteUrl")} /></Field></div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">What you sell <span className="text-danger-600">*</span></legend>
        <div className="flex flex-wrap gap-2">
          {[...categories, "Other"].map((c) => {
            const on = f.productCategories.includes(c);
            return (
              <button key={c} type="button" aria-pressed={on} onClick={() => setF({ ...f, productCategories: on ? f.productCategories.filter((x) => x !== c) : [...f.productCategories, c] })} className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-brand-700 bg-brand-50 text-brand-800" : "border-line bg-white"}`}>
                {c}
              </button>
            );
          })}
        </div>
        {errors.productCategories && <p className="mt-1 text-xs text-danger-600" role="alert">{errors.productCategories}</p>}
      </fieldset>
      <Field label="Describe your products" htmlFor="va-summary" error={errors.productSummary} required><textarea id="va-summary" className="input min-h-28" value={f.productSummary} onChange={set("productSummary")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Approx. number of products" htmlFor="va-sku" error={errors.estimatedSkuCount}><input id="va-sku" inputMode="numeric" className="input" value={f.estimatedSkuCount} onChange={set("estimatedSkuCount")} /></Field>
        <Field label="How you fulfil orders" htmlFor="va-ful" error={errors.fulfillmentMethod}>
          <select id="va-ful" className="input" value={f.fulfillmentMethod} onChange={set("fulfillmentMethod")}>
            <option value="self_ship">I ship orders myself</option><option value="third_party">A fulfilment partner ships for me</option><option value="local_pickup">Local pickup / delivery</option>
          </select>
        </Field>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={f.agreeToTerms} onChange={(e) => setF({ ...f, agreeToTerms: e.target.checked })} />
        <span>
          I agree to the{" "}
          <a href="/policies/vendor-terms" target="_blank" rel="noreferrer" className="underline">vendor terms</a>
          {" "}and{" "}
          <a href="/policies/vendor-returns" target="_blank" rel="noreferrer" className="underline">vendor return policy</a>
          , and confirm the information above is accurate.
        </span>
      </label>
      {errors.agreeToTerms && <p className="text-xs text-danger-600" role="alert">{errors.agreeToTerms}</p>}
      <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending} data-testid="vendor-apply-submit">{pending ? "Submitting…" : "Submit application"}</button>
    </form>
  );
}
