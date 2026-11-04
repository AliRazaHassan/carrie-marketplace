"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useApi } from "./use-api";

type ProductRef = {
  id: string;
  slug: string;
  title: string;
  vendorName: string;
  priceCents: number;
  inStock: boolean;
  imageUrl: string | null;
  url: string;
  rating?: number | null;
  onSale?: boolean;
};
type Reply = {
  conversationId: string;
  reply: string;
  products: ProductRef[];
  mode: "llm" | "catalog-search";
  links: { label: string; url: string }[];
  ttsAvailable?: boolean;
  winnerProductId?: string | null;
};
type Msg = {
  role: "user" | "assistant";
  text: string;
  products?: ProductRef[];
  links?: Reply["links"];
  winnerProductId?: string | null;
  error?: boolean;
};

const SUGGESTIONS = [
  "Recommend a yoga mat under $100",
  "Best plant protein for recovery?",
  "Pros and cons of foam rollers",
  "Best recovery tools under $50",
];

export function ChatPanel({
  currency,
  marketplaceName = "Abundance Exchange",
  onNavigate,
}: {
  currency: string;
  marketplaceName?: string;
  /** @deprecated full-page mode removed — widget is primary */
  embedded?: boolean;
  onNavigate?: () => void;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [mode, setMode] = useState<Reply["mode"] | null>(null);
  const [ttsAvailable, setTtsAvailable] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { call, pending } = useApi();
  const scroller = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  useEffect(() => {
    void fetch("/api/ai/tts")
      .then((r) => r.json())
      .then((d: { available?: boolean }) => setTtsAvailable(Boolean(d.available)))
      .catch(() => setTtsAvailable(false));
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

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
    if (typeof res.data.ttsAvailable === "boolean") setTtsAvailable(res.data.ttsAvailable);
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        text: res.data.reply,
        products: res.data.products,
        links: res.data.links,
        winnerProductId: res.data.winnerProductId,
      },
    ]);
  }

  async function speak(index: number, text: string) {
    if (!ttsAvailable) return;
    if (speakingId === index) {
      audioRef.current?.pause();
      setSpeakingId(null);
      return;
    }
    audioRef.current?.pause();
    setSpeakingId(index);
    const res = await fetch("/api/ai/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      setSpeakingId(null);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      setSpeakingId(null);
      URL.revokeObjectURL(url);
    };
    audio.onerror = () => {
      setSpeakingId(null);
      URL.revokeObjectURL(url);
    };
    await audio.play().catch(() => setSpeakingId(null));
  }

  const fmt = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(c / 100);

  return (
    <section
      aria-label={`${marketplaceName} shopping concierge`}
      className="carrie-glass relative flex max-h-[min(85dvh,36rem)] min-h-[28rem] flex-col overflow-hidden rounded-3xl"
      data-testid="ai-panel"
    >
      {/* Soft underlay — stronger on mobile so storefront hero type cannot bleed through */}
      <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] bg-white/50 max-sm:bg-white/88" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-90"
        style={{
          background:
            "radial-gradient(420px 180px at 0% 0%, rgba(52,211,153,0.22), transparent 55%), radial-gradient(380px 160px at 100% 0%, rgba(251,191,36,0.14), transparent 50%)",
        }}
      />

      <header className="relative z-10 flex items-start justify-between gap-3 border-b border-white/50 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <motion.div
            className="flex items-center gap-2"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-400/90 text-slate-950 shadow-sm shadow-emerald-700/20">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
            </span>
            <p className="text-lg font-semibold tracking-tight text-ink" style={{ fontFamily: "var(--font-display)" }}>
              Carrie
            </p>
          </motion.div>
          <p className="mt-1 text-xs text-ink-soft">
            {mode === "catalog-search" ? `Catalog search mode · ${marketplaceName}` : `${marketplaceName} shopping concierge`}
          </p>
        </div>
      </header>

      <div ref={scroller} className="relative z-10 min-h-40 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
        {messages.length === 0 && (
          <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={reduce ? undefined : { opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <p className="max-w-sm text-sm leading-relaxed text-ink">
              I’m Carrie for {marketplaceName}. Shop while we chat — I’ll pick a clear winner with honest pros and cons from live listings.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-emerald-700/15 bg-white/55 px-3 py-1.5 text-left text-xs text-ink-soft backdrop-blur-sm transition hover:border-emerald-500/40 hover:bg-emerald-50/80 hover:text-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {messages.map((m, i) => (
          <motion.div
            key={i}
            className={m.role === "user" ? "flex justify-end" : ""}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div
              className={clsx(
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md border border-emerald-400/30 bg-emerald-400/85 px-3.5 py-2.5 text-sm font-medium text-slate-950 shadow-sm shadow-emerald-900/10"
                  : `max-w-[95%] text-sm ${m.error ? "text-danger-600" : "text-ink"}`,
              )}
            >
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 whitespace-pre-wrap leading-relaxed">{m.text}</p>
                {m.role === "assistant" && !m.error && ttsAvailable && (
                  <button
                    type="button"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/60 bg-white/50 text-emerald-800 backdrop-blur-sm hover:bg-white/80"
                    aria-label={speakingId === i ? "Stop reading aloud" : "Listen to reply"}
                    onClick={() => void speak(i, m.text)}
                  >
                    {speakingId === i ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>

              {!!m.products?.length && (
                <ul className="mt-3 space-y-2">
                  {m.products.map((p) => {
                    const isWinner = m.winnerProductId === p.id || (!m.winnerProductId && p.id === m.products?.[0]?.id);
                    return (
                      <li key={p.id}>
                        <Link
                          href={p.url}
                          onClick={onNavigate}
                          className={clsx(
                            "flex items-center gap-3 rounded-2xl border p-2 transition backdrop-blur-sm",
                            isWinner
                              ? "border-emerald-400/50 bg-emerald-50/70 hover:bg-emerald-50/90"
                              : "border-white/55 bg-white/45 hover:bg-white/70",
                          )}
                        >
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <div className="h-12 w-12 shrink-0 rounded-xl bg-emerald-100/80" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-ink">
                              {p.title}
                              {isWinner ? <span className="ml-2 text-[0.65rem] font-semibold uppercase tracking-wide text-emerald-700">Winner</span> : null}
                            </div>
                            <div className="mt-0.5 text-xs text-muted">
                              {p.vendorName} · {fmt(p.priceCents)}
                              {p.rating != null ? ` · ${p.rating.toFixed(1)}/5` : ""}
                              {p.onSale ? " · Sale" : ""} · {p.inStock ? "In stock" : "Out of stock"}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!!m.links?.length && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {m.links.map((l) => (
                    <Link key={l.url} href={l.url} onClick={onNavigate} className="text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline">
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ))}

        {pending && <p className="text-sm text-emerald-900/60">Finding your best match…</p>}
      </div>

      <form
        className="relative z-10 flex gap-2 border-t border-white/50 bg-white/35 p-3 backdrop-blur-md"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label htmlFor="carrie-chat-input" className="sr-only">
          Message
        </label>
        <input
          id="carrie-chat-input"
          className="block w-full rounded-xl border border-emerald-900/10 bg-emerald-50/35 px-3 py-2.5 text-sm text-ink placeholder:text-muted/80 shadow-none outline-none ring-0 backdrop-blur-md transition focus:border-emerald-400/55 focus:bg-emerald-50/55 focus:ring-2 focus:ring-emerald-400/25"
          maxLength={600}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask Carrie on ${marketplaceName}…`}
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          aria-label="Send"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-md shadow-emerald-900/15 transition hover:bg-emerald-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}
