"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui";
import { useApi } from "./use-api";
import { useToast } from "./toast";

type Props = {
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  url: string;
  body?: unknown;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
  size?: "sm" | "md" | "lg";
  success?: string;
  confirm?: { title: string; message: string; confirmLabel?: string; requireReason?: boolean; reasonLabel?: string; reasonKey?: string };
  onDone?: (data: unknown) => void;
  redirectTo?: string;
  className?: string;
  disabled?: boolean;
  disabledReason?: string;
};

/** A button that performs one API mutation, with optional confirmation dialog, loading state and honest toasts. */
export function ActionButton({ method = "POST", url, body, children, variant = "secondary", size = "sm", success, confirm, onDone, redirectTo, className, disabled, disabledReason }: Props) {
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");

  async function run() {
    const payload = confirm?.requireReason ? { ...(body as object), [confirm.reasonKey ?? "reason"]: reason } : body;
    const res = await call(method, url, payload);
    if (!res.ok) {
      if (res.error.code !== "IN_FLIGHT") push("error", res.error.message);
      return;
    }
    dialog.current?.close();
    setReason("");
    if (success) push("success", success);
    onDone?.(res.data);
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        className={buttonClass(variant, size, className)}
        disabled={disabled || pending}
        title={disabled ? disabledReason : undefined}
        aria-busy={pending}
        onClick={() => (confirm ? dialog.current?.showModal() : run())}
      >
        {pending && !confirm ? "Working…" : children}
      </button>
      {confirm && (
        <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-line p-0 shadow-xl backdrop:bg-ink/40">
          <form
            method="dialog"
            className="p-6"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            <h2 className="text-lg font-semibold">{confirm.title}</h2>
            <p className="mt-2 text-sm text-muted">{confirm.message}</p>
            {confirm.requireReason && (
              <div className="mt-4">
                <label className="label" htmlFor={`reason-${url}`}>{confirm.reasonLabel ?? "Reason"}</label>
                <textarea id={`reason-${url}`} className="input min-h-24" required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className={buttonClass("ghost", "md")} onClick={() => dialog.current?.close()}>Cancel</button>
              <button type="submit" className={buttonClass(variant === "danger" ? "danger" : "primary", "md")} disabled={pending}>
                {pending ? "Working…" : confirm.confirmLabel ?? "Confirm"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
