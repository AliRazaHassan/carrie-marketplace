"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, inMemoryPersistence, setPersistence, signInWithPopup, signOut, type Auth } from "firebase/auth";
import type { FirebaseWebConfig } from "@/lib/firebase-config";
import { buttonClass, Notice } from "@/components/ui";
import { apiCall } from "./use-api";

function authError(err: unknown): string {
  const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Google sign-in was cancelled. You can try again.";
  if (code === "auth/popup-blocked") return "Allow the Google sign-in popup in your browser, then try again.";
  if (code === "auth/unauthorized-domain" || code === "auth/operation-not-allowed" || code === "auth/configuration-not-found") return "Google sign-in is not available yet. Please use email sign-in or try again later.";
  if (code === "auth/network-request-failed") return "Check your internet connection and try Google sign-in again.";
  return "Google sign-in could not be completed. Please try again or sign in with email.";
}

export function FirebaseGoogleButton({ config, next }: { config: FirebaseWebConfig; next?: string }) {
  const router = useRouter();
  const { apiKey, authDomain, projectId, appId } = config;
  const inFlight = useRef(false);
  const [auth, setAuth] = useState<Auth | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const name = `abundance-customer-${appId}`;
    const app = getApps().find((a) => a.name === name) ?? initializeApp({ apiKey, authDomain, projectId, appId }, name);
    const instance = getAuth(app);
    // Firebase tokens stay in memory; the marketplace uses its HttpOnly cookie.
    setPersistence(instance, inMemoryPersistence).then(() => {
      if (!cancelled) setAuth(instance);
    }).catch((err: unknown) => { if (!cancelled) setError(authError(err)); });
    return () => { cancelled = true; };
  }, [apiKey, authDomain, projectId, appId]);

  async function signIn() {
    if (!auth || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(auth, provider);
      const idToken = await credential.user.getIdToken(true);
      const res = await apiCall("POST", "/api/auth/firebase", { idToken });
      if (!res.ok) { setError(res.error.message); return; }
      // Resolve against the current origin as well as rejecting // and backslashes.
      const destination = next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/account";
      const target = new URL(destination, window.location.origin);
      router.replace(target.origin === window.location.origin ? target.pathname + target.search + target.hash : "/account");
      router.refresh();
    } catch (err) {
      setError(authError(err));
    } finally {
      await signOut(auth).catch(() => undefined);
      inFlight.current = false;
      setPending(false);
    }
  }

  return <div className="mb-6 space-y-3">
    <button type="button" className={buttonClass("secondary", "lg", "w-full")} onClick={signIn} disabled={!auth || pending} data-testid="firebase-google-sign-in">
      {pending ? "Connecting to Google…" : "Continue with Google"}
    </button>
    {error && <Notice tone="danger">{error}</Notice>}
    <p className="text-center text-xs text-muted">or continue with email</p>
  </div>;
}
