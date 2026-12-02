"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass, Field, Notice } from "@/components/ui";
import { fieldErrors, useApi } from "./use-api";

function safeNext(next: string | undefined, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

type DemoAccount = { role: string; email: string; password: string; note?: string };

export function LoginForm({ next, demoAccounts, googleEnabled }: { next?: string; demoAccounts?: DemoAccount[]; googleEnabled?: boolean }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await call<{ user: { role: string } }>("POST", "/api/auth/login", { email, password });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    const role = res.data.user.role;
    router.push(safeNext(next, role === "ADMIN" ? "/admin" : role === "VENDOR" ? "/vendor" : "/account"));
    router.refresh();
  }

  function fill(account: DemoAccount) {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
    setErrors({});
  }

  return (
    <div className="space-y-6">
      {googleEnabled && (
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth requires a full authorization navigation. */}
          <a href="/api/auth/google" className={buttonClass("secondary", "lg", "w-full")}>
            Continue with Google
          </a>
          <p className="text-center text-xs text-muted">or sign in with email</p>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Email" htmlFor="email" error={errors.email}><input id="email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Password" htmlFor="password" error={errors.password}><input id="password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">Forgot password?</Link>
        </div>
        <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        <p className="text-center text-sm text-muted">New here? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-brand-700 hover:underline">Create an account</Link></p>
      </form>

      {demoAccounts && demoAccounts.length > 0 && (
        <div className="rounded-xl border border-line bg-sand/50 p-4">
          <div className="text-sm font-semibold text-ink">Demo logins</div>
          <p className="mt-1 text-xs text-muted">Click a row to fill email and password, then sign in.</p>
          <ul className="mt-3 divide-y divide-line">
            {demoAccounts.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => fill(a)}
                  className="flex w-full flex-col gap-0.5 py-2.5 text-left transition hover:bg-white/70 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <span className="min-w-0">
                    <span className="text-xs font-semibold uppercase tracking-wide text-brand-600">{a.role}</span>
                    <span className="mt-0.5 block truncate text-sm font-medium text-ink">{a.email}</span>
                    {a.note && <span className="block text-xs text-muted">{a.note}</span>}
                  </span>
                  <code className="shrink-0 rounded bg-white px-2 py-1 text-xs text-ink-soft">{a.password}</code>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ForgotPasswordForm() {
  const { call, pending } = useApi();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    setDone(null);
    const res = await call<{ message: string }>("POST", "/api/auth/forgot-password", { email });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    setDone(res.data.message);
  }

  if (done) return <Notice tone="ok">{done}</Notice>;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Email" htmlFor="forgot-email" error={errors.email}>
        <input id="forgot-email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    if (password !== confirm) return setError("Passwords do not match");
    const res = await call<{ message: string }>("POST", "/api/auth/reset-password", { token, password });
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="New password" htmlFor="new-password" error={errors.password} hint="At least 10 characters, with letters and numbers.">
        <input id="new-password" type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Field label="Confirm password" htmlFor="confirm-password">
        <input id="confirm-password" type="password" className="input" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </Field>
      <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending}>
        {pending ? "Updating…" : "Update password"}
      </button>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const res = await call("POST", "/api/auth/register", f);
    if (!res.ok) {
      setErrors(fieldErrors(res.error));
      return setError(res.error.message);
    }
    router.push(safeNext(next, "/account"));
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Full name" htmlFor="name" error={errors.name}><input id="name" className="input" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
      <Field label="Email" htmlFor="email" error={errors.email}><input id="email" type="email" className="input" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
      <Field label="Password" htmlFor="password" error={errors.password} hint="At least 10 characters, with letters and numbers."><input id="password" type="password" className="input" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></Field>
      <button type="submit" className={buttonClass("primary", "lg", "w-full")} disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
      <p className="text-center text-sm text-muted">Already have an account? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-brand-700 hover:underline">Sign in</Link></p>
    </form>
  );
}
