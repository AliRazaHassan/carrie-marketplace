"use client";

import { Share2 } from "lucide-react";
import { useToast } from "./toast";
import clsx from "clsx";

function toAbsoluteUrl(maybeRelative: string): string {
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  if (typeof window === "undefined") return maybeRelative;
  return maybeRelative.startsWith("/") ? `${window.location.origin}${maybeRelative}` : `${window.location.origin}/${maybeRelative}`;
}

/** Native share sheet with clipboard fallback (Fiore Dash pattern). */
export function ShareButton({
  name,
  url: urlProp,
  className,
  size = "md",
  label,
}: {
  name: string;
  url?: string;
  className?: string;
  size?: "sm" | "md";
  label?: string;
}) {
  const { push } = useToast();
  const dim = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  const icon = size === "sm" ? "h-4 w-4" : "h-5 w-5";

  async function share() {
    const url = toAbsoluteUrl(urlProp || window.location.href);
    const title = name;
    const text = `Check out ${name} on Abundance Exchange`;
    const textWithLink = `${text}\n${url}`;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: textWithLink, url });
        return;
      } catch (err) {
        if ((err as DOMException).name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      push("success", "Link copied");
    } catch {
      push("error", "Could not share this page");
    }
  }

  if (label) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void share();
        }}
        className={clsx("inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-ink-soft shadow-sm transition hover:border-brand-200 hover:text-brand-700", className)}
      >
        <Share2 className="h-4 w-4" aria-hidden />
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-label={`Share ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void share();
      }}
      className={clsx(`inline-flex ${dim} items-center justify-center rounded-full border border-white/80 bg-white/95 text-ink-soft shadow-sm transition hover:scale-105 hover:text-brand-700`, className)}
    >
      <Share2 className={icon} aria-hidden />
    </button>
  );
}
