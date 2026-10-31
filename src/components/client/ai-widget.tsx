"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ChatPanel } from "./chat-panel";

export function AiWidget({ currency }: { currency: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  if (pathname.startsWith("/admin") || pathname.startsWith("/vendor/") || pathname === "/vendor" || pathname.startsWith("/checkout") || pathname.startsWith("/chat")) return null;

  return (
    <>
      {!open && (
        <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
          <Link
            href="/chat"
            className="rounded-full border border-emerald-900/10 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur hover:bg-emerald-50"
          >
            Open Carrie
          </Link>
          <motion.button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white shadow-[0_12px_40px_rgba(15,23,42,0.35)] ring-1 ring-emerald-400/40 hover:bg-slate-900"
            data-testid="ai-open"
            initial={reduce ? false : { scale: 0.92, opacity: 0 }}
            animate={reduce ? undefined : { scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 22 }}
            whileHover={reduce ? undefined : { scale: 1.03 }}
            whileTap={reduce ? undefined : { scale: 0.98 }}
          >
            <MessageCircle className="h-5 w-5 text-emerald-300" aria-hidden />
            <span className="sr-only sm:not-sr-only">Ask Carrie</span>
          </motion.button>
        </div>
      )}
      {open && (
        <div className="fixed inset-x-2 bottom-2 z-50 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[26rem]">
          <div className="relative">
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 z-10 rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <ChatPanel currency={currency} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
