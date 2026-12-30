"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice, StatusBadge } from "@/components/ui";
import { useApi } from "./use-api";

type Result = { url: string; status: "created" | "enriched" | "duplicate" | "failed"; leadId?: string; error?: string };

export function ResearchForm() {
  const router = useRouter();
  const { call, pending } = useApi();
  const [urls, setUrls] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResults(null);
    const list = urls.split(/\s+/).map((u) => u.trim()).filter(Boolean).map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`));
    if (!list.length) return setError("Paste at least one website URL");
    const res = await call<{ results: Result[] }>("POST", "/api/admin/ai/vendor-research", { urls: list, category: category || undefined, location: location || undefined });
    if (!res.ok) return setError(res.error.message);
    setResults(res.data.results);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Shop websites (one per line, up to 10)" htmlFor="rs-urls" hint="Researches a public site and its same-domain contact page when available. Private and internal addresses are blocked."><textarea id="rs-urls" className="input min-h-28 font-mono text-xs" value={urls} onChange={(e) => setUrls(e.target.value)} placeholder={"https://example-pottery.com\nhttps://another-maker.shop"} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Category (optional)" htmlFor="rs-cat"><input id="rs-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
        <Field label="Location (optional)" htmlFor="rs-loc"><input id="rs-loc" className="input" value={location} onChange={(e) => setLocation(e.target.value)} /></Field>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Researching…" : "Research & score"}</button>
      {results && (
        <ul className="space-y-1 text-sm" aria-live="polite">
          {results.map((r) => (
            <li key={r.url} className="flex flex-wrap items-center gap-2">
              <StatusBadge status={["created", "enriched"].includes(r.status) ? "APPROVED" : r.status === "duplicate" ? "PENDING" : "FAILED"} label={r.status} />
              <span className="break-all">{r.url}</span>
              {r.leadId && <Link href={`/admin/leads/${r.leadId}`} className="text-brand-700 underline">open lead</Link>}
              {r.error && <span className="text-danger-600">{r.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
