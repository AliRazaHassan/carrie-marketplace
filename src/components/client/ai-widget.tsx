"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Suspense, useEffect, useState } from "react";
import { ChatPanel } from "./chat-panel";

function AiWidgetInner({ currency, marketplaceName = "Abundance Exchange" }: { currency: string; marketplaceName?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduce = useReducedMotion();
  const wantOpen = searchParams.get("carrie") === "1" || searchParams.get("chat") === "1";
  const [open, setOpen] = useState(wantOpen);

  useEffect(() => {
    if (wantOpen) setOpen(true);
  }, [wantOpen]);

  if (pathname.startsWith("/admin") || pathname.startsWith("/vendor/") || pathname === "/vendor" || pathname.startsWith("/checkout")) return null;

  function close() {
    setOpen(false);
    if (wantOpen) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("carrie");
      params.delete("chat");
      const q = params.toString();
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
    }
  }

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.div
            className="fixed bottom-4 right-4 z-40"
            initial={reduce ? false : { opacity: 0, y: 10, scale: 0.96 }}
            animate={reduce ? undefined : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.28 }}
          >
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="carrie-glass inline-flex h-12 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-ink"
              data-testid="ai-open"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400 text-slate-950">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="pr-1">Ask Carrie</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Dismiss Carrie"
              onClick={close}
              className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[4px] sm:hidden"
              initial={reduce ? false : { opacity: 0 }}
              animate={reduce ? undefined : { opacity: 1 }}
              exit={reduce ? undefined : { opacity: 0 }}
              transition={{ duration: 0.22 }}
            />
            <motion.div
              className="fixed inset-x-2 bottom-2 z-50 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[26rem]"
              initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }}
              animate={reduce ? undefined : { opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="relative">
                <button
                  type="button"
                  aria-label="Close assistant"
                  onClick={close}
                  className="absolute right-3 top-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/60 bg-white/55 text-ink-soft backdrop-blur-sm hover:bg-white/80 hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
                <ChatPanel currency={currency} marketplaceName={marketplaceName} onNavigate={close} />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

export function AiWidget(props: { currency: string; marketplaceName?: string }) {
  return (
    <Suspense fallback={null}>
      <AiWidgetInner {...props} />
    </Suspense>
  );
}
