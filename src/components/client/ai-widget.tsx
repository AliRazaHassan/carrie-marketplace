"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApi } from "./use-api";

type ProductRef = { id: string; slug: string; title: string; vendorName: string; priceCents: number; inStock: boolean; imageUrl: string | null; url: string };
type Reply = { conversationId: string; reply: string; products: ProductRef[]; mode: "llm" | "catalog-search"; links: { label: string; url: string }[] };
type Msg = { role: "user" | "assistant"; text: string; products?: ProductRef[]; links?: Reply["links"]; error?: boolean };

const SUGGESTIONS = ["Gifts under $50", "What's new this week?", "Something handmade for the kitchen", "Where is my order?"];

export function AiWidget({ currency }: { currency: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [mode, setMode] = useState<Reply["mode"] | null>(null);
  const { call, pending } = useApi();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  if (pathname.startsWith("/admin") || pathname.startsWith("/vendor/") || pathname === "/vendor" || pathname.startsWith("/checkout")) return null;

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: message }]);
    const res = await call<Reply>("POST", "/api/ai/shop-assistant", { message, conversationId });
    if (!res.ok) {
      setMessages((m) => [...m, { role: "assistant", text: res.error.message, error: true }]);
      return;
    }
    setConversationId(res.data.conversationId);
    setMode(res.data.mode);
    setMessages((m) => [...m, { role: "assistant", text: res.data.reply, products: res.data.products, links: res.data.links }]);
  }

  const fmt = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(c / 100);

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="fixed bottom-4 right-4 z-40 inline-flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-brand-700 text-sm font-medium text-white shadow-lg hover:bg-brand-800 sm:w-auto sm:px-4" data-testid="ai-open">
          <MessageCircle className="h-5 w-5" aria-hidden />
          <span className="sr-only sm:not-sr-only">Ask the shopping assistant</span>
        </button>
      )}
      {open && (
        <section aria-label="Shopping assistant" className="fixed inset-x-2 bottom-2 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[24rem]" data-testid="ai-panel">
          <header className="flex items-center justify-between border-b border-line bg-brand-800 px-4 py-3 text-white">
            <div>
              <div className="text-sm font-semibold">Shopping assistant</div>
              <div className="text-xs text-brand-100">
                {mode === "catalog-search" ? "Catalog search mode — answers come straight from our listings" : "Answers are based on live catalog data"}
              </div>
            </div>
            <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </header>
          <div ref={scroller} className="min-h-48 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 && (
              <div>
                <p className="text-sm text-muted">Ask me to find products, compare options, or check on your order. I only use real listings from this marketplace.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-line px-3 py-1 text-xs hover:bg-sand">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand-700 px-3 py-2 text-sm text-white" : `max-w-[95%] text-sm ${m.error ? "text-danger-600" : "text-ink"}`}>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {!!m.products?.length && (
                    <ul className="mt-2 space-y-2">
                      {m.products.map((p) => (
                        <li key={p.id}>
                          <Link href={p.url} className="flex items-center gap-3 rounded-xl border border-line p-2 hover:bg-sand" onClick={() => setOpen(false)}>
                            {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <div className="h-12 w-12 shrink-0 rounded-lg bg-sand" />}
                            <div className="min-w-0">
                              <div className="truncate font-medium">{p.title}</div>
                              <div className="text-xs text-muted">{p.vendorName} · {fmt(p.priceCents)} · {p.inStock ? "In stock" : "Out of stock"}</div>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!!m.links?.length && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.links.map((l) => (
                        <Link key={l.url} href={l.url} className="text-xs font-medium text-brand-700 underline" onClick={() => setOpen(false)}>
                          {l.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {pending && <div className="text-sm text-muted">Looking through the catalog…</div>}
          </div>
          <form
            className="flex gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <label htmlFor="ai-input" className="sr-only">Message</label>
            <input id="ai-input" className="input" maxLength={600} value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. a ceramic mug under $40" autoComplete="off" />
            <button type="submit" disabled={pending || !input.trim()} aria-label="Send" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white disabled:opacity-50">
              <Send className="h-4 w-4" aria-hidden />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
