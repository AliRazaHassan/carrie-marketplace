"use client";

import { safeNext } from "@/lib/safe-next";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const { call, pending } = useApi();
  const { push } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await call("POST", "/api/auth/login", { email, password });
    if (!res.ok) {
      push("error", res.error.message);
      return;
    }
    router.push(safeNext(sp.get("next") ?? undefined, "/admin/acquisition"));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block text-sm">
        Email
        <input className="input mt-1" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block text-sm">
        Password
        <input className="input mt-1" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <button type="submit" className={buttonClass("primary")} disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
