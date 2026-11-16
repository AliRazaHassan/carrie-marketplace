"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { useState } from "react";
import { ChatPanel } from "./chat-panel";

export function AiWidget({ currency }: { currency: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const productSlug = /^\/products\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname)?.[1];

  if (pathname.startsWith("/admin") || pathname.startsWith("/vendor/") || pathname === "/vendor" || pathname.startsWith("/checkout") || pathname.startsWith("/chat")) return null;

  return (
    <>
      {!open && (
        <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
          <Link href="/chat" className="hidden rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink-soft shadow-sm hover:bg-sand sm:inline-flex">
            Open full chat
          </Link>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-brand-700 text-sm font-medium text-white shadow-lg hover:bg-brand-800 sm:w-auto sm:px-4"
            data-testid="ai-open"
          >
            <MessageCircle className="h-5 w-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Ask the shopping assistant</span>
          </button>
        </div>
      )}
      {open && (
        <div className="fixed inset-0 z-50 sm:inset-auto sm:bottom-4 sm:right-4 sm:w-[27rem]">
          <div className="relative h-full sm:h-auto">
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 z-10 rounded-lg p-1.5 text-white hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            <ChatPanel currency={currency} productSlug={productSlug} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
