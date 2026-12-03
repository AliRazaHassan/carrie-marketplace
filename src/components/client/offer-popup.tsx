"use client";
import { useEffect, useId, useRef } from "react";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/components/ui";
import { popupEligible, popupSeen, type PopupConfig } from "@/features/promotions/popup";

export function PopupContent({ config: p }: { config: PopupConfig }) {
  return <>
    {p.imageUrl && <img src={p.imageUrl} alt={p.imageAlt} className="max-h-64 w-full object-cover" />}
    <div className="space-y-4 p-6 sm:p-8">
      <h2 className="pr-10 font-display text-2xl font-semibold text-ink sm:text-3xl">{p.title}</h2>
      {p.body && <p className="whitespace-pre-line text-base leading-relaxed text-ink-soft">{p.body}</p>}
      {p.couponCode && <p className="rounded-xl border border-dashed border-brand-300 bg-brand-50 px-4 py-3 text-sm text-ink">Use code <strong className="break-all select-all">{p.couponCode}</strong> at checkout</p>}
      {p.buttonLabel && p.buttonUrl && <a href={p.buttonUrl} className={buttonClass("primary", "lg", "w-full")}>{p.buttonLabel}</a>}
    </div>
  </>;
}

export function OfferPopup({ config, version, signedIn }: { config: PopupConfig; version: string; signedIn: boolean }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const memorySeen = useRef(new Map<string, string>());
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    let cancelled = false;
    let opening: ReturnType<typeof setTimeout> | undefined;
    let boundary: ReturnType<typeof setTimeout> | undefined;
    const media = window.matchMedia("(max-width: 639px)");
    const key = `ae-offer:${version}`;
    function storage() { return config.frequency === "session" ? sessionStorage : localStorage; }
    function seen() {
      let value = memorySeen.current.get(key) ?? null;
      try { value = storage().getItem(key) ?? value; } catch { /* Browser storage may be disabled. */ }
      return popupSeen(config.frequency, value);
    }
    function markSeen() {
      const value = String(Date.now());
      memorySeen.current.set(key, value);
      try { storage().setItem(key, value); } catch { /* In-memory cap still applies. */ }
    }
    function evaluate() {
      clearTimeout(opening); clearTimeout(boundary);
      if (cancelled) return;
      const now = Date.now();
      const eligible = popupEligible(config, path, signedIn, media.matches, now);
      if (!eligible) d?.close();
      if (eligible && !d?.open && !seen()) {
        opening = setTimeout(() => {
          if (cancelled || seen() || !popupEligible(config, path, signedIn, media.matches)) return;
          // Avoid interrupting a cart, quick view or another modal.
          if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
          d?.showModal(); markSeen();
        }, config.delaySeconds * 1000);
      }
      const next = [config.startsAt, config.endsAt].filter(Boolean).map(Date.parse).filter(t => t > now).sort((a,b) => a-b)[0];
      if (next) boundary = setTimeout(evaluate, Math.min(next-now, 2_147_000_000));
    }
    evaluate();
    media.addEventListener("change", evaluate);
    return () => { cancelled = true; clearTimeout(opening); clearTimeout(boundary); media.removeEventListener("change", evaluate); d.close(); };
  }, [config, path, signedIn, version]);
  return <dialog ref={dialog} aria-labelledby={titleId} className="m-auto max-h-[90dvh] w-[min(92vw,32rem)] overflow-y-auto rounded-2xl border border-line bg-white p-0 shadow-2xl backdrop:bg-slate-900/50" onClick={e => { if (e.target === e.currentTarget) { const r=e.currentTarget.getBoundingClientRect(); if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) e.currentTarget.close(); } }}>
    <div className="relative">
      <button autoFocus type="button" aria-label="Close offer" className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-2xl text-ink shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" onClick={() => dialog.current?.close()}>×</button>
      <div id={titleId} className="sr-only">{config.title}</div>
      <PopupContent config={config} />
    </div>
  </dialog>;
}
