"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass, Notice } from "@/components/ui";
import { useApi } from "./use-api";

export function VerifyEmailForm() {
  const { call, pending } = useApi();
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(false);

  async function verify() {
    const token = window.location.hash.slice(1);
    if (!token) {
      setMessage("This link is incomplete. Request a new link from your account.");
      return;
    }
    const result = await call("POST", "/api/auth/verify-email", { token });
    if (!result.ok) {
      setMessage(result.error.message);
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    setMessage("");
    setVerified(true);
  }

  return (
    <>
      {verified ? (
        <Notice tone="ok">Your email address is verified.</Notice>
      ) : (
        <>
          {message && <Notice tone="danger">{message}</Notice>}
          <button type="button" className={buttonClass("primary")} disabled={pending} onClick={verify}>
            {pending ? "Verifying…" : "Verify email"}
          </button>
        </>
      )}
      <p><Link href="/account" className="text-sm font-medium text-brand-700 hover:underline">Go to your account</Link></p>
    </>
  );
}
