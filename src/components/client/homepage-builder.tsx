"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { useApi } from "./use-api";

type Section = { id: string; key: string; title: string; subtitle: string | null; enabled: boolean; sortOrder: number };
type Slide = {
  id: string;
  headline: string;
  subheadline: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  desktopImageUrl: string | null;
  enabled: boolean;
  sortOrder: number;
  overlayIntensity: number;
  createdAt: string;
  updatedAt: string;
};

export function HomepageBuilderClient({
  mode,
  sections,
  slides,
}: {
  mode: "sections" | "hero";
  sections: Section[];
  slides: Slide[];
}) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [rows, setRows] = useState(sections);
  const [heroForm, setHeroForm] = useState({ headline: "", subheadline: "", ctaLabel: "Shop bestsellers", ctaUrl: "/products", desktopImageUrl: "" });

  async function toggleSection(id: string, enabled: boolean) {
    setError(null);
    const res = await call("PATCH", `/api/admin/homepage/sections/${id}`, { enabled });
    if (!res.ok) return setError(res.error.message);
    setRows((r) => r.map((x) => (x.id === id ? { ...x, enabled } : x)));
    router.refresh();
  }

  async function renameSection(id: string, title: string) {
    setError(null);
    const res = await call("PATCH", `/api/admin/homepage/sections/${id}`, { title });
    if (!res.ok) return setError(res.error.message);
    setRows((r) => r.map((x) => (x.id === id ? { ...x, title } : x)));
  }

  async function move(id: string, dir: -1 | 1) {
    const idx = rows.findIndex((r) => r.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= rows.length) return;
    const next = [...rows];
    const [item] = next.splice(idx, 1);
    next.splice(j, 0, item);
    setRows(next);
    const res = await call("PUT", "/api/admin/homepage/sections", { orderedIds: next.map((r) => r.id) });
    if (!res.ok) {
      setError(res.error.message);
      setRows(rows);
      return;
    }
    router.refresh();
  }

  async function publish() {
    setError(null);
    setOk(null);
    const res = await call("POST", "/api/admin/homepage/sections", {});
    if (!res.ok) return setError(res.error.message);
    setOk("Homepage section snapshot published.");
  }

  async function addSlide(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await call("POST", "/api/admin/homepage/hero", {
      headline: heroForm.headline,
      subheadline: heroForm.subheadline || null,
      ctaLabel: heroForm.ctaLabel || null,
      ctaUrl: heroForm.ctaUrl || null,
      desktopImageUrl: heroForm.desktopImageUrl || null,
      enabled: true,
    });
    if (!res.ok) return setError(res.error.message);
    setHeroForm({ headline: "", subheadline: "", ctaLabel: "Shop bestsellers", ctaUrl: "/products", desktopImageUrl: "" });
    router.refresh();
  }

  async function removeSlide(id: string) {
    setError(null);
    const res = await call("DELETE", `/api/admin/homepage/hero/${id}`, {});
    if (!res.ok) return setError(res.error.message);
    router.refresh();
  }

  if (mode === "hero") {
    return (
      <div className="space-y-4">
        {error && <Notice tone="danger">{error}</Notice>}
        <ul className="divide-y divide-line">
          {slides.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="font-medium">{s.headline}</div>
                <div className="text-xs text-muted">{s.enabled ? "Enabled" : "Hidden"} · overlay {s.overlayIntensity}%</div>
              </div>
              <button type="button" className={buttonClass("ghost", "sm")} disabled={pending} onClick={() => void removeSlide(s.id)}>
                Delete
              </button>
            </li>
          ))}
          {slides.length === 0 && <li className="py-2 text-sm text-muted">No custom slides yet — the storefront uses marketplace hero settings until you add slides.</li>}
        </ul>
        <form onSubmit={addSlide} className="grid gap-3 sm:grid-cols-2">
          <Field label="Headline" htmlFor="hero-h"><input id="hero-h" className="input" required value={heroForm.headline} onChange={(e) => setHeroForm({ ...heroForm, headline: e.target.value })} /></Field>
          <Field label="Subheadline" htmlFor="hero-s"><input id="hero-s" className="input" value={heroForm.subheadline} onChange={(e) => setHeroForm({ ...heroForm, subheadline: e.target.value })} /></Field>
          <Field label="CTA label" htmlFor="hero-cta"><input id="hero-cta" className="input" value={heroForm.ctaLabel} onChange={(e) => setHeroForm({ ...heroForm, ctaLabel: e.target.value })} /></Field>
          <Field label="CTA URL" htmlFor="hero-url"><input id="hero-url" className="input" value={heroForm.ctaUrl} onChange={(e) => setHeroForm({ ...heroForm, ctaUrl: e.target.value })} /></Field>
          <Field label="Desktop image URL" htmlFor="hero-img" hint="Upload via vendor/admin image upload, then paste /uploads/... path.">
            <input id="hero-img" className="input" value={heroForm.desktopImageUrl} onChange={(e) => setHeroForm({ ...heroForm, desktopImageUrl: e.target.value })} />
          </Field>
          <div className="flex items-end"><button type="submit" className={buttonClass("primary", "md")} disabled={pending}>Add slide</button></div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {ok && <Notice tone="ok">{ok}</Notice>}
      <ul className="divide-y divide-line">
        {rows.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={s.enabled} onChange={(e) => void toggleSection(s.id, e.target.checked)} />
              On
            </label>
            <input className="input h-9 min-w-48 flex-1" value={s.title} onChange={(e) => setRows((r) => r.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} onBlur={(e) => void renameSection(s.id, e.target.value)} />
            <code className="text-xs text-muted">{s.key}</code>
            <button type="button" className={buttonClass("ghost", "sm")} disabled={pending} onClick={() => void move(s.id, -1)}>Up</button>
            <button type="button" className={buttonClass("ghost", "sm")} disabled={pending} onClick={() => void move(s.id, 1)}>Down</button>
          </li>
        ))}
      </ul>
      <button type="button" className={buttonClass("primary", "md")} disabled={pending} onClick={() => void publish()}>
        Publish section layout
      </button>
    </div>
  );
}
