"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "./use-api";
import { ImageUpload } from "./image-upload";
import { useToast } from "./toast";

/**
 * Field kinds convert user input into the API's typed values:
 * money → integer cents, percent → basis points, int → integer, list → string[], date → ISO datetime.
 */
export type FormField = {
  name: string;
  label: string;
  kind?: "text" | "email" | "url" | "textarea" | "money" | "percent" | "int" | "select" | "checkbox" | "list" | "date" | "password" | "image";
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
  /** Empty input is sent as null instead of being omitted. */
  nullable?: boolean;
  wide?: boolean;
  /** Sends the value as body[group][name] instead of body[name]. */
  group?: string;
};

type Props = {
  method?: "POST" | "PATCH" | "PUT";
  url: string;
  fields: FormField[];
  initial?: Record<string, string | boolean>;
  extra?: Record<string, unknown>;
  submitLabel: string;
  success: string;
  columns?: 1 | 2;
  resetOnSuccess?: boolean;
  redirectField?: string;
  redirectPrefix?: string;
  danger?: boolean;
  testId?: string;
};

export function JsonForm({ method = "POST", url, fields, initial = {}, extra, submitLabel, success, columns = 1, resetOnSuccess, redirectField, redirectPrefix, danger, testId }: Props) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.kind === "checkbox" ? false : f.kind === "select" ? f.options?.[0]?.value ?? "" : "")])) as Record<string, string | boolean>;
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  function build(): { body: Record<string, unknown>; local: Record<string, string> } {
    const body: Record<string, unknown> = { ...(extra ?? {}) };
    const local: Record<string, string> = {};
    for (const f of fields) {
      const raw = values[f.name];
      if (f.kind === "checkbox") {
        body[f.name] = !!raw;
        continue;
      }
      const s = String(raw ?? "").trim();
      if (!s) {
        if (f.required) local[f.name] = `${f.label} is required`;
        else if (f.nullable) body[f.name] = null;
        continue;
      }
      if (f.kind === "money") {
        if (!/^\d+(\.\d{1,2})?$/.test(s)) local[f.name] = "Enter an amount like 12.50";
        else body[f.name] = Math.round(Number(s) * 100);
      } else if (f.kind === "percent") {
        if (!/^\d+(\.\d{1,2})?$/.test(s) || Number(s) > 100) local[f.name] = "Enter a percentage between 0 and 100";
        else body[f.name] = Math.round(Number(s) * 100);
      } else if (f.kind === "int") {
        if (!/^-?\d+$/.test(s)) local[f.name] = "Enter a whole number";
        else body[f.name] = Number(s);
      } else if (f.kind === "list") {
        body[f.name] = s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
      } else if (f.kind === "date") {
        body[f.name] = new Date(`${s}T09:00:00`).toISOString();
      } else {
        body[f.name] = s;
      }
    }
    for (const f of fields) {
      if (!f.group || !(f.name in body)) continue;
      const group = (body[f.group] ??= {}) as Record<string, unknown>;
      group[f.name.slice(f.group.length + 1)] = body[f.name];
      delete body[f.name];
    }
    return { body, local };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const { body, local } = build();
    setErrors(local);
    if (Object.keys(local).length) return setError("Please fix the highlighted fields.");
    const res = await call<Record<string, unknown>>(method, url, body);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    push("success", success);
    if (resetOnSuccess) setValues(blank());
    if (redirectField && redirectPrefix) {
      const obj = res.data[redirectField] as { id?: string } | undefined;
      if (obj?.id) router.push(`${redirectPrefix}${obj.id}`);
    }
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate data-testid={testId}>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={clsx("grid gap-4", columns === 2 && "md:grid-cols-2")}>
        {fields.map((f) => {
          const id = `jf-${url.replace(/\W/g, "")}-${f.name}`;
          const common = { id, name: f.name, className: "input", placeholder: f.placeholder, "aria-invalid": !!errors[f.name] || undefined };
          const val = String(values[f.name] ?? "");
          const set = (v: string | boolean) => setValues((x) => ({ ...x, [f.name]: v }));
          if (f.kind === "checkbox") {
            return (
              <label key={f.name} className={clsx("flex items-center gap-2 text-sm", (f.wide || columns === 1) && "md:col-span-2")}>
                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={!!values[f.name]} onChange={(e) => set(e.target.checked)} />
                {f.label}
              </label>
            );
          }
          if (f.kind === "image") {
            return (
              <div key={f.name} className={clsx("md:col-span-2")}>
                <Field label={f.label} htmlFor={id} error={errors[f.name]} hint={f.hint ?? "Upload a JPEG/PNG/WebP (max 5 MB), or paste a /demo or https URL."} required={f.required}>
                  <div className="flex flex-wrap items-start gap-3">
                    {val ? (
                      <img src={val} alt="" className="h-24 w-36 rounded-xl border border-line object-cover bg-sand" />
                    ) : (
                      <div className="flex h-24 w-36 items-center justify-center rounded-xl border border-dashed border-line bg-sand text-xs text-muted">No photo</div>
                    )}
                    <div className="min-w-48 flex-1 space-y-2">
                      <ImageUpload label="Upload photo" onUploaded={(url) => set(url)} />
                      <input {...common} type="url" value={val} onChange={(e) => set(e.target.value)} placeholder={f.placeholder ?? "/demo/yoga.jpg or https://…"} />
                      {val && (
                        <button type="button" className="text-xs font-medium text-danger-600 hover:underline" onClick={() => set("")}>
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                </Field>
              </div>
            );
          }
          return (
            <div key={f.name} className={clsx(f.wide && "md:col-span-2")}>
              <Field label={f.label} htmlFor={id} error={errors[f.name]} hint={f.hint} required={f.required}>
                {f.kind === "textarea" ? (
                  <textarea {...common} className="input min-h-28" value={val} onChange={(e) => set(e.target.value)} />
                ) : f.kind === "select" ? (
                  <select {...common} value={val} onChange={(e) => set(e.target.value)}>
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input
                    {...common}
                    type={f.kind === "email" ? "email" : f.kind === "url" ? "url" : f.kind === "date" ? "date" : f.kind === "password" ? "password" : "text"}
                    inputMode={f.kind === "money" || f.kind === "percent" ? "decimal" : f.kind === "int" ? "numeric" : undefined}
                    value={val}
                    onChange={(e) => set(e.target.value)}
                  />
                )}
              </Field>
            </div>
          );
        })}
      </div>
      <button type="submit" className={buttonClass(danger ? "danger" : "primary")} disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
    </form>
  );
}
