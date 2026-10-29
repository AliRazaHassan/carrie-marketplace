"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Card, Field, Notice } from "@/components/ui";
import { ImageUpload } from "./image-upload";
import { fieldErrors, useApi } from "./use-api";
import { useToast } from "./toast";

type F = { name: string; tagline: string; description: string; supportEmail: string; websiteUrl: string; logoUrl: string; bannerUrl: string; instagram: string; facebook: string; tiktok: string; x: string };

export function StoreSettingsForm({ initial }: { initial: F }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const socialLinks = Object.fromEntries((["instagram", "facebook", "tiktok", "x"] as const).filter((k) => f[k].trim()).map((k) => [k, f[k].trim()]));
    const res = await call("PATCH", "/api/vendor/profile", {
      name: f.name, tagline: f.tagline || null, description: f.description || null, supportEmail: f.supportEmail, websiteUrl: f.websiteUrl, logoUrl: f.logoUrl || null, bannerUrl: f.bannerUrl || null, socialLinks,
    });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    push("success", "Store settings saved");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <Card title="Branding">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <div className="label">Logo</div>
            <div className="flex items-center gap-3">
              {f.logoUrl ? <img src={f.logoUrl} alt="Logo preview" className="h-16 w-16 rounded-xl object-cover" /> : <div className="h-16 w-16 rounded-xl bg-sand" />}
              <ImageUpload label="Upload logo" onUploaded={(url) => setF((x) => ({ ...x, logoUrl: url }))} />
              {f.logoUrl && <button type="button" className="text-sm text-muted hover:text-danger-600" onClick={() => setF({ ...f, logoUrl: "" })}>Remove</button>}
            </div>
          </div>
          <div>
            <div className="label">Banner</div>
            <div className="flex items-center gap-3">
              {f.bannerUrl ? <img src={f.bannerUrl} alt="Banner preview" className="h-16 w-32 rounded-xl object-cover" /> : <div className="h-16 w-32 rounded-xl bg-sand" />}
              <ImageUpload label="Upload banner" onUploaded={(url) => setF((x) => ({ ...x, bannerUrl: url }))} />
              {f.bannerUrl && <button type="button" className="text-sm text-muted hover:text-danger-600" onClick={() => setF({ ...f, bannerUrl: "" })}>Remove</button>}
            </div>
          </div>
        </div>
      </Card>
      <Card title="Store details">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Store name" htmlFor="ss-name" error={errors.name} required><input id="ss-name" className="input" value={f.name} onChange={set("name")} /></Field>
          <Field label="Tagline" htmlFor="ss-tag" error={errors.tagline}><input id="ss-tag" className="input" value={f.tagline} onChange={set("tagline")} /></Field>
          <div className="md:col-span-2"><Field label="About your store" htmlFor="ss-desc" error={errors.description}><textarea id="ss-desc" className="input min-h-32" value={f.description} onChange={set("description")} /></Field></div>
          <Field label="Customer support email" htmlFor="ss-email" error={errors.supportEmail} required><input id="ss-email" type="email" className="input" value={f.supportEmail} onChange={set("supportEmail")} /></Field>
          <Field label="Website" htmlFor="ss-web" error={errors.websiteUrl}><input id="ss-web" type="url" className="input" placeholder="https://" value={f.websiteUrl} onChange={set("websiteUrl")} /></Field>
        </div>
      </Card>
      <Card title="Social links">
        <div className="grid gap-4 md:grid-cols-2">
          {(["instagram", "facebook", "tiktok", "x"] as const).map((k) => (
            <Field key={k} label={k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} htmlFor={`ss-${k}`} error={errors[`socialLinks.${k}`]}><input id={`ss-${k}`} type="url" className="input" placeholder="https://" value={f[k]} onChange={set(k)} /></Field>
          ))}
        </div>
      </Card>
      <button type="submit" className={buttonClass("primary", "lg")} disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
