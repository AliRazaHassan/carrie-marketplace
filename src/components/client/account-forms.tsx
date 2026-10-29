"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { AddressFields, cleanAddress, emptyAddress, type AddressInput } from "./address-fields";
import { fieldErrors, useApi } from "./use-api";
import { useToast } from "./toast";

export function ProfileForm({ initial }: { initial: { name: string; phone: string } }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const res = await call("PATCH", "/api/account", { action: "profile", name: f.name, phone: f.phone.trim() || null });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return push("error", res.error.message);
    }
    push("success", "Profile saved");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Name" htmlFor="p-name" error={errors.name}><input id="p-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Phone" htmlFor="p-phone" error={errors.phone}><input id="p-phone" type="tel" className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
    </form>
  );
}

export function PasswordForm() {
  const { call, pending } = useApi();
  const { push } = useToast();
  const [f, setF] = useState({ currentPassword: "", newPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const res = await call("PATCH", "/api/account", { action: "password", ...f });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return push("error", res.error.message);
    }
    setF({ currentPassword: "", newPassword: "" });
    push("success", "Password changed. Other devices were signed out.");
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Current password" htmlFor="pw-cur" error={errors.currentPassword}><input id="pw-cur" type="password" autoComplete="current-password" className="input" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field>
      <Field label="New password" htmlFor="pw-new" error={errors.newPassword} hint="At least 10 characters, with letters and numbers."><input id="pw-new" type="password" autoComplete="new-password" className="input" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Updating…" : "Update password"}</button>
    </form>
  );
}

export function AddressEditor({ id, initial, isDefault, onDone }: { id?: string; initial?: AddressInput; isDefault?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [a, setA] = useState<AddressInput>(initial ?? emptyAddress());
  const [def, setDef] = useState(!!isDefault);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setError(null);
    const res = await call(id ? "PATCH" : "POST", id ? `/api/account/addresses/${id}` : "/api/account/addresses", { ...cleanAddress(a), isDefault: def });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    push("success", id ? "Address updated" : "Address added");
    if (!id) setA(emptyAddress());
    onDone?.();
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <AddressFields value={a} onChange={setA} errors={errors} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={def} onChange={(e) => setDef(e.target.checked)} />Make this my default address</label>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>{pending ? "Saving…" : id ? "Save address" : "Add address"}</button>
    </form>
  );
}
