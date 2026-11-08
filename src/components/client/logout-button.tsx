"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";

/** Client logout avoids flaky nested form submit / overlay click issues. */
export function LogoutButton() {
  const [pending, setPending] = useState(false);

  async function onClick() {
    if (pending) return;
    setPending(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      /* still leave the session page */
    }
    window.location.assign("/login");
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className={buttonClass("ghost", "sm", "shrink-0 border border-line bg-white text-ink hover:bg-sand")}
      data-testid="sign-out"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
