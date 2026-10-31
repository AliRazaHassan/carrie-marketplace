"use client";

import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ChatPanel } from "./chat-panel";

const WHITE = { backgroundColor: "#ffffff" as const };

export function AiWidget({ currency, marketplaceName = "Abundance Exchange" }: { currency: string; marketplaceName?: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  if (pathname.startsWith("/admin") || pathname.startsWith("/vendor/") || pathname === "/vendor" || pathname.startsWith("/checkout") || pathname.startsWith("/chat")) return null;

  return (
    <>
      {!open && (
        <div className="fixed bottom-4 right-4 z-40">
          <motion.button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 border border-line bg-[#ffffff] px-4 text-sm font-medium text-ink"
            style={WHITE}
            data-testid="ai-open"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">Ask Carrie</span>
          </motion.button>
        </div>
      )}
      {open && (
        <div className="fixed inset-x-2 bottom-2 z-50 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[24rem]">
          <div className="relative bg-[#ffffff]" style={WHITE}>
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 z-10 rounded-md bg-[#ffffff] p-1.5 text-muted hover:text-ink"
              style={WHITE}
            >
              <X className="h-4 w-4" />
            </button>
            <ChatPanel currency={currency} marketplaceName={marketplaceName} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
