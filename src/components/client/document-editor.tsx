"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApi } from "./use-api";
import { ImageUpload } from "./image-upload";
import { buttonClass, Notice, Field } from "@/components/ui";
export type EditorField = {
  name: string;
  label: string;
  kind?: "textarea" | "checkbox" | "color" | "image";
  hint?: string;
};
export function DocumentEditor({
  docKey,
  initial,
  revision: initialRevision,
  fields,
  variables = [],
  canRestore = false,
}: {
  docKey: string;
  initial: Record<string, unknown>;
  revision: number;
  fields: EditorField[];
  variables?: string[];
  canRestore?: boolean;
}) {
  const [data, setData] = useState(initial);
  const [revision, setRevision] = useState(initialRevision);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { call, pending } = useApi();
  const router = useRouter();
  async function save(action: "save" | "publish" | "restore") {
    setError("");
    setMessage("");
    const res = await call<{ revision: number }>(
      "PUT",
      `/api/admin/customize/${docKey}`,
      { data, revision, action },
    );
    if (!res.ok) return setError(res.error.message);
    setRevision(res.data.revision);
    setMessage(
      action === "save"
        ? "Draft saved. Customers still see the published version."
        : "Published successfully.",
    );
    router.refresh();
  }
  const set = (name: string, value: unknown) =>
    setData({ ...data, [name]: value });
  return (
    <div className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}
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
                type={f.kind === "color" ? "color" : "text"}
                value={String(data[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
              />
              {f.kind === "image" && (
                <ImageUpload onUploaded={(url) => set(f.name, url)} />
              )}
            </div>
          )}
        </Field>
      ))}
      <details className="rounded-xl border border-line p-4">
        <summary>Preview current edits</summary>
        {docKey === "appearance" ? (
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
