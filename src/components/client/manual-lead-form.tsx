"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";

function normalizeUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Dedicated lead form — explicit labels, URL normalization, visible validation. */
export function ManualLeadForm() {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const uid = useId();
  const [businessName, setBusinessName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  function validate(): { ok: true; body: Record<string, string> } | { ok: false } {
    const local: Record<string, string> = {};
    const name = businessName.trim();
    if (name.length < 2) local.businessName = "Business name is required (at least 2 characters).";
    const source = normalizeUrl(sourceUrl);
    if (!source) local.sourceUrl = "Where you found them (URL) is required.";
    else if (!isHttpUrl(source)) local.sourceUrl = "Enter a valid http(s) URL.";
    let website = websiteUrl.trim() ? normalizeUrl(websiteUrl) : "";
    if (!website && source && isHttpUrl(source)) website = source;
    if (website && !isHttpUrl(website)) local.websiteUrl = "Enter a valid http(s) URL or leave blank.";
    const email = contactEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) local.contactEmail = "Enter a valid email or leave blank.";
    setErrors(local);
    if (Object.keys(local).length) {
      setError("Please fix the highlighted fields.");
      return { ok: false };
    }
    const body: Record<string, string> = { businessName: name, sourceUrl: source };
    if (website) body.websiteUrl = website;
    if (email) body.contactEmail = email;
    if (category.trim()) body.category = category.trim();
    if (location.trim()) body.location = location.trim();
    if (description.trim()) body.description = description.trim();
    return { ok: true, body };
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const v = validate();
    if (!v.ok) return;
    const res = await call<{ lead?: { id?: string }; leadId?: string }>("POST", "/api/admin/leads", v.body);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      setError(res.error.message);
      return;
    }
    push("success", "Lead added");
    const id = res.data.leadId ?? res.data.lead?.id;
    if (id) router.push(`/admin/leads/${id}`);
    else router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate data-testid="manual-lead-form">
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Business name" htmlFor={`${uid}-businessName`} error={errors.businessName} required>
          <input
            id={`${uid}-businessName`}
            name="businessName"
            className="input"
            autoComplete="organization"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            aria-invalid={!!errors.businessName || undefined}
          />
        </Field>
        <Field
          label="Where you found them (URL)"
          htmlFor={`${uid}-sourceUrl`}
          error={errors.sourceUrl}
          required
          hint="Paste any page URL. https:// is added if missing."
        >
          <input
            id={`${uid}-sourceUrl`}
            name="sourceUrl"
            className="input"
            inputMode="url"
            placeholder="https://example.com"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            onBlur={() => setSourceUrl((s) => (s.trim() ? normalizeUrl(s) : s))}
            aria-invalid={!!errors.sourceUrl || undefined}
          />
        </Field>
        <Field label="Website" htmlFor={`${uid}-websiteUrl`} error={errors.websiteUrl} hint="Defaults to the source URL when blank.">
          <input
            id={`${uid}-websiteUrl`}
            name="websiteUrl"
            className="input"
            inputMode="url"
            placeholder="https://"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            onBlur={() => setWebsiteUrl((s) => (s.trim() ? normalizeUrl(s) : s))}
            aria-invalid={!!errors.websiteUrl || undefined}
          />
        </Field>
        <Field label="Public contact email" htmlFor={`${uid}-contactEmail`} error={errors.contactEmail} hint="Only use an address published by the business.">
          <input
            id={`${uid}-contactEmail`}
            name="contactEmail"
            type="email"
            className="input"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            aria-invalid={!!errors.contactEmail || undefined}
          />
        </Field>
        <Field label="Category" htmlFor={`${uid}-category`} error={errors.category}>
          <input id={`${uid}-category`} name="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
        </Field>
        <Field label="Location" htmlFor={`${uid}-location`} error={errors.location}>
          <input id={`${uid}-location`} name="location" className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Description" htmlFor={`${uid}-description`} error={errors.description}>
            <textarea
              id={`${uid}-description`}
              name="description"
              className="input min-h-28"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
      </div>
      <button type="submit" className={buttonClass("primary")} disabled={pending} data-testid="manual-lead-submit">
        {pending ? "Saving…" : "Add lead"}
      </button>
    </form>
  );
}
