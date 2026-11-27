"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/ui";

export function ConnectButton({ action, children }: { action: "onboard" | "refresh" | "dashboard"; children: React.ReactNode }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  const router = useRouter();
  async function run() {
    if (active.current) return;
    active.current = true; setPending(true); setError("");
    try {
      const res = await fetch("/api/vendor/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Could not connect to Stripe");
      if (data.url) {
        const url = new URL(data.url);
        if (url.protocol !== "https:" || !["connect.stripe.com", "dashboard.stripe.com"].includes(url.hostname)) throw new Error("Unexpected Stripe link");
        window.location.assign(url.href);
      } else router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Please try again"); }
    finally { active.current = false; setPending(false); }
  }
  return <div><button type="button" className={buttonClass("secondary", "sm")} onClick={run} disabled={pending}>{pending ? "Connecting…" : children}</button>{error && <p role="alert" className="mt-2 text-sm text-danger-600">{error}</p>}</div>;
}
