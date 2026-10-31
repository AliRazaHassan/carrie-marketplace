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
  "Where is my order?",
];

export function ChatPanel({ currency, embedded = false, onNavigate }: { currency: string; embedded?: boolean; onNavigate?: () => void }) {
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
      aria-label="Carrie shopping concierge"
      className={clsx(
        "relative flex flex-col overflow-hidden border border-emerald-900/10",
        embedded
          ? "min-h-[36rem] rounded-[1.75rem] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 shadow-[0_30px_80px_rgba(15,23,42,0.35)]"
          : "max-h-[85dvh] rounded-[1.5rem] bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 shadow-2xl",
      )}
      data-testid="ai-panel"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            "radial-gradient(700px 280px at 12% -10%, rgba(52,211,153,0.22), transparent 55%), radial-gradient(520px 260px at 100% 0%, rgba(148,163,184,0.18), transparent 50%)",
        }}
      />
      <header className="relative z-10 flex items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <motion.p
            className="text-[1.65rem] font-semibold leading-none tracking-tight text-white sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            Carrie
          </motion.p>
          <p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-emerald-300/90">Shopping concierge</p>
          <p className="mt-2 text-xs text-white/55">
            {mode === "catalog-search"
              ? "Catalog search mode — live listings, honest pros & cons, one clear winner"
              : "Ask for a recommendation, comparison, or your order status"}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-emerald-200">
          <Sparkles className="h-3 w-3" aria-hidden />
          Sales desk
        </span>
      </header>

      <div ref={scroller} className="relative z-10 min-h-48 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
        {messages.length === 0 && (
          <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={reduce ? undefined : { opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.05 }}>
            <p className="max-w-md text-sm leading-relaxed text-white/70">
              I recommend products like a skilled salesperson — pick a winner, explain pros and cons, and guide you to checkout. Grounded in this marketplace only.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 transition hover:border-emerald-400/40 hover:bg-emerald-400/10 hover:text-white"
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
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={reduce ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div
              className={clsx(
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-emerald-400 px-3.5 py-2.5 text-sm font-medium text-slate-950"
                  : `max-w-[95%] text-sm ${m.error ? "text-rose-300" : "text-white/90"}`,
              )}
            >
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 whitespace-pre-wrap leading-relaxed">{m.text}</p>
                {m.role === "assistant" && !m.error && ttsAvailable && (
                  <button
                    type="button"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-emerald-200 hover:bg-white/10"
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
                            "flex items-center gap-3 rounded-2xl border p-2.5 transition",
                            isWinner
                              ? "border-emerald-400/50 bg-emerald-400/10 shadow-[0_0_0_1px_rgba(52,211,153,0.15)] hover:bg-emerald-400/15"
                              : "border-white/10 bg-white/5 hover:bg-white/8",
                          )}
                        >
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <div className="h-14 w-14 shrink-0 rounded-xl bg-white/10" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="truncate font-semibold text-white">{p.title}</div>
                              {isWinner && (
                                <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-slate-950">
                                  Winner
                                </span>
                              )}
                              {p.onSale && <span className="text-[0.65rem] font-semibold uppercase tracking-wide text-amber-200">Sale</span>}
                            </div>
                            <div className="mt-0.5 text-xs text-white/55">
                              {p.vendorName} · {fmt(p.priceCents)}
                              {p.rating != null ? ` · ${p.rating.toFixed(1)}/5` : ""} · {p.inStock ? "In stock" : "Out of stock"}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!!m.links?.length && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {m.links.map((l) => (
                    <Link
                      key={l.url}
                      href={l.url}
                      onClick={onNavigate}
                      className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/20"
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ))}
        {pending && (
          <div className="flex items-center gap-2 text-sm text-white/50">
            <span className="inline-flex gap-1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300 [animation-delay:120ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300 [animation-delay:240ms]" />
            </span>
            Finding your best match…
          </div>
        )}
      </div>

      <form
        className="relative z-10 flex gap-2 border-t border-white/10 bg-black/20 p-3 backdrop-blur-md"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label htmlFor={embedded ? "chat-input" : "ai-input"} className="sr-only">
          Message
        </label>
        <input
          id={embedded ? "chat-input" : "ai-input"}
          className="block w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white placeholder:text-white/35 shadow-none outline-none ring-0 transition focus:border-emerald-400/50 focus:ring-2 focus:ring-emerald-400/20"
          maxLength={600}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. recommend recovery gear under $80"
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          aria-label="Send"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-slate-950 transition hover:bg-emerald-300 disabled:opacity-40"
        >
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}
