"use client";
import { EMAIL_BRANDING, renderEmailDesign, type EmailDesign } from "@/features/notifications/email-design";
import { EMAIL_DEFAULTS, renderEditableEmail } from "@/features/notifications/editable-templates";
import type { TemplateName } from "@/features/notifications/templates";
import { PopupContent } from "./offer-popup";
import { popupSchema } from "@/features/promotions/popup";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./toast";
import { useApi } from "./use-api";
import { ImageUpload } from "./image-upload";
import { buttonClass, Notice, Field } from "@/components/ui";
export type EditorField = {
  name: string;
  label: string;
  kind?: "textarea" | "checkbox" | "color" | "image" | "number" | "select" | "datetime-utc";
  options?: { value: string; label: string }[];
  hint?: string;
};
export function DocumentEditor({
  docKey,
  initial,
  revision: initialRevision,
  fields,
  variables = [],
  canRestore = false,
  defaultTestEmail = "",
  emailDesign,
}: {
  docKey: string;
  initial: Record<string, unknown>;
  revision: number;
  fields: EditorField[];
  variables?: string[];
  canRestore?: boolean;
  defaultTestEmail?: string;
  emailDesign?: EmailDesign;
}) {
  const [data, setData] = useState(initial);
  const [testEmail, setTestEmail] = useState(defaultTestEmail);
  const [revision, setRevision] = useState(initialRevision);
  const { push } = useToast();
  const [error, setError] = useState("");
  const { call, pending } = useApi();
  const router = useRouter();
  const previewValues = { name: "Test shopper", marketplace: emailDesign?.marketplace || "Abundance Exchange", store: "Example shop", url: `${emailDesign?.website || "https://carrie-marketplace.onrender.com"}/account`, number: "TEST-ORDER", total: 3899, amount: 1000, currency: "USD", status: "SAMPLE", items: 2, carrier: "Example carrier", tracking: "SAMPLE-TRACKING", reference: "SAMPLE-REFERENCE", expiresMinutes: 60 };
  const emailPreview = emailDesign && (docKey.startsWith("mail.") || docKey === "email-branding") ? (() => {
    const template = docKey.startsWith("mail.") ? docKey.slice(5) as TemplateName : "user.registered";
    const message = renderEditableEmail(docKey.startsWith("mail.") ? { subject: String(data.subject || ""), body: String(data.body || "") } : EMAIL_DEFAULTS[template], previewValues);
    return renderEmailDesign({ subject: message.subject, text: message.body, template, data: previewValues }, {
      ...emailDesign,
      branding: docKey === "email-branding" ? { closing: String(data.closing ?? EMAIL_BRANDING.closing), signatureName: String(data.signatureName ?? ""), signatureRole: String(data.signatureRole ?? ""), footerNote: String(data.footerNote ?? "") } : emailDesign.branding,
    }).html;
  })() : null;
  async function save(action: "save" | "publish" | "restore") {
    setError("");
    const res = await call<{ revision: number }>(
      "PUT",
      `/api/admin/customize/${docKey}`,
      { data, revision, action },
    );
    if (!res.ok) return setError(res.error.message);
    setRevision(res.data.revision);
    push(
      "success",
      action === "save"
        ? "Draft saved. Customers still see the published version."
        : "Published successfully.",
    );
    router.refresh();
  }
  async function sendTest() {
    setError("");
    const res = await call<{ message: string }>(
      "POST",
      `/api/admin/customize/${docKey}/test`,
      { data, toEmail: testEmail },
    );
    if (!res.ok) return setError(res.error.message);
    push("success", res.data.message);
  }
  const set = (name: string, value: unknown) =>
    setData({ ...data, [name]: value });
  const popupPreview = docKey === "popup" ? popupSchema.safeParse(data) : null;
  return (
    <div className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {variables.length > 0 && (
        <p className="text-sm text-muted">
          Available variables: {variables.map((v) => `{{${v}}}`).join(", ")}.
          Preview uses example values and sends no email.
        </p>
      )}
      {fields.map((f) => (
        <Field
          key={f.name}
          label={f.label}
          htmlFor={`doc-${docKey}-${f.name}`}
          hint={f.hint}
        >
          {f.kind === "checkbox" ? (
            <input
              id={`doc-${docKey}-${f.name}`}
              type="checkbox"
              checked={!!data[f.name]}
              onChange={(e) => set(f.name, e.target.checked)}
            />
          ) : f.kind === "select" ? (
            <select id={`doc-${docKey}-${f.name}`} className="input" value={String(data[f.name] ?? "")} onChange={e => set(f.name,e.target.value)}>{f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          ) : f.kind === "textarea" ? (
            <textarea
              id={`doc-${docKey}-${f.name}`}
              className="input min-h-48"
              value={String(data[f.name] ?? "")}
              onChange={(e) => set(f.name, e.target.value)}
            />
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id={`doc-${docKey}-${f.name}`}
                className="input"
                type={f.kind === "color" ? "color" : f.kind === "number" ? "number" : f.kind === "datetime-utc" ? "datetime-local" : "text"}
                value={f.kind === "datetime-utc" ? String(data[f.name] || "").slice(0,16) : String(data[f.name] ?? "")}
                onChange={(e) => set(f.name, f.kind === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : f.kind === "datetime-utc" ? (e.target.value ? `${e.target.value}:00.000Z` : "") : e.target.value)}
              />
              {f.kind === "image" && (
                <ImageUpload onUploaded={(url) => set(f.name, url)} />
              )}
            </div>
          )}
        </Field>
      ))}
      {docKey.startsWith("mail.") && (
        <div className="rounded-xl border border-line p-4">
          <Field label="Test recipient" htmlFor="template-test-recipient">
            <input
              id="template-test-recipient"
              type="email"
              className="input"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
          </Field>
          <button
            type="button"
            disabled={pending || !testEmail}
            className={buttonClass("secondary", "sm", "mt-3")}
            onClick={() => void sendTest()}
          >
            Send test email with current edits
          </button>
          <p className="mt-2 text-sm text-muted">
            Sends one clearly labelled sample email. Saving or publishing a
            template does not send mail.
          </p>
        </div>
      )}
      <details className="rounded-xl border border-line p-4">
        <summary>Preview current edits</summary>
        {popupPreview?.success ? (
          <div className="mt-4 rounded-2xl border border-line bg-sand p-4"><div className="mx-auto max-w-lg overflow-hidden rounded-2xl bg-white shadow-lg"><PopupContent config={popupPreview.data} /></div><p className="mt-3 text-sm text-muted">Visual preview only. Publishing resets the display frequency for this campaign. Coupon codes must also be configured separately.</p></div>
        ) : emailPreview ? (
          <iframe title="Branded email preview" sandbox="" srcDoc={emailPreview} className="mt-4 h-[720px] w-full rounded-xl border border-line bg-white" />
        ) : docKey === "appearance" ? (
          <div
            className="mt-3 rounded-xl p-6"
            style={{ background: String(data.background) }}
          >
            <div
              className="rounded-xl border bg-white p-4"
              style={{ borderColor: String(data.border) }}
            >
              Product card
            </div>
            <div className="mt-3 p-4" style={{ background: String(data.band) }}>
              Section background
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-3 whitespace-pre-wrap text-sm">
            {fields
              .filter((f) => f.kind !== "checkbox")
              .map((f) => (
                <p key={f.name}>
                  <strong>{f.label}: </strong>
                  {String(data[f.name] ?? "").replace(
                    /{{(\w+)}}/g,
                    (_, v) => `[Example ${v}]`,
                  )}
                </p>
              ))}
          </div>
        )}
      </details>
      <div className="flex flex-wrap gap-3">
        <button
          disabled={pending}
          className={buttonClass("secondary")}
          onClick={() => void save("save")}
        >
          Save draft
        </button>
        <button
          disabled={pending}
          className={buttonClass("primary")}
          onClick={() => void save("publish")}
        >
          Publish these edits
        </button>
        {canRestore && (
          <button
            disabled={pending}
            className={buttonClass("ghost")}
            onClick={() => void save("restore")}
          >
            Restore previous published version
          </button>
        )}
      </div>
    </div>
  );
}
