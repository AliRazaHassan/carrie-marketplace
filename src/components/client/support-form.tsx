"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "./use-api";

export function SupportForm({ defaults, signedIn }: { defaults: { name: string; email: string; orderNumber: string; vendorSlug: string }; signedIn: boolean }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [f, setF] = useState({ ...defaults, subject: "", message: "" });
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const res = await call<{ ticket: { id: string } }>("POST", "/api/support", f);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    if (signedIn) {
      router.push(`/account/support/${res.data.ticket.id}`);
      return;
    }
    setDone("Thanks — your message was received. We'll reply to " + f.email + ".");
  }

  if (done) return <Notice tone="ok" title="Message sent">{done}</Notice>;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="s-name" error={errors.name} required><input id="s-name" className="input" value={f.name} onChange={set("name")} /></Field>
        <Field label="Email" htmlFor="s-email" error={errors.email} required><input id="s-email" type="email" className="input" value={f.email} onChange={set("email")} disabled={signedIn} /></Field>
        <Field label="Order number (optional)" htmlFor="s-order" error={errors.orderNumber}><input id="s-order" className="input" placeholder="MP-XXXXXXXX" value={f.orderNumber} onChange={set("orderNumber")} /></Field>
        <Field label="Shop (optional)" htmlFor="s-vendor" error={errors.vendorSlug} hint="Include to also notify the shop."><input id="s-vendor" className="input" value={f.vendorSlug} onChange={set("vendorSlug")} /></Field>
      </div>
      <Field label="Subject" htmlFor="s-subject" error={errors.subject} required><input id="s-subject" className="input" value={f.subject} onChange={set("subject")} /></Field>
      <Field label="Message" htmlFor="s-message" error={errors.message} required><textarea id="s-message" className="input min-h-36" value={f.message} onChange={set("message")} /></Field>
      <button type="submit" className={buttonClass("primary", "lg")} disabled={pending}>{pending ? "Sending…" : "Send message"}</button>
    </form>
  );
}
