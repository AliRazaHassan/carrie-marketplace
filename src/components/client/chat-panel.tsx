"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX, Send } from "lucide-react";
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

export function ChatPanel({
  currency,
  marketplaceName = "Abundance Exchange",
  embedded = false,
  onNavigate,
}: {
  currency: string;
  marketplaceName?: string;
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
  const white = { backgroundColor: "#ffffff" as const };

  return (
    <section
      aria-label={`${marketplaceName} shopping concierge`}
      className={clsx("flex flex-col overflow-hidden border border-line bg-[#ffffff]", embedded ? "min-h-[34rem] rounded-2xl" : "max-h-[85dvh] rounded-2xl")}
      style={white}
      data-testid="ai-panel"
    >
      <header className="border-b border-line bg-[#ffffff] px-4 py-3 sm:px-5" style={white}>
        <div className="min-w-0">
          {!embedded && (
            <motion.p
              className="text-lg font-semibold tracking-tight text-ink"
              style={{ fontFamily: "var(--font-display)" }}
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={reduce ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              Carrie
            </motion.p>
          )}
          <p className={clsx("text-xs text-muted", !embedded && "mt-0.5")}>
            {mode === "catalog-search"
              ? `Catalog search mode · ${marketplaceName} listings`
              : `${marketplaceName} shopping concierge`}
          </p>
        </div>
      </header>

      <div ref={scroller} className="min-h-48 flex-1 space-y-4 overflow-y-auto bg-[#ffffff] px-4 py-4 sm:px-5" style={white} aria-live="polite">
        {messages.length === 0 && (
          <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={reduce ? undefined : { opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <p className="max-w-md text-sm leading-relaxed text-ink-soft">
              I’m Carrie for {marketplaceName}. I’ll recommend a clear winner with pros and cons from live listings, then guide you to checkout.
            </p>
            <ul className="mt-4 space-y-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => send(s)} className="text-left text-sm text-ink underline-offset-2 hover:underline">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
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
                  ? "max-w-[85%] rounded-2xl rounded-br-md border border-line bg-[#ffffff] px-3.5 py-2.5 text-sm text-ink"
                  : `max-w-[95%] bg-[#ffffff] text-sm ${m.error ? "text-danger-600" : "text-ink"}`,
              )}
              style={white}
            >
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 whitespace-pre-wrap leading-relaxed">{m.text}</p>
                {m.role === "assistant" && !m.error && ttsAvailable && (
                  <button
                    type="button"
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-[#ffffff] text-muted hover:text-ink"
                    style={white}
                    aria-label={speakingId === i ? "Stop reading aloud" : "Listen to reply"}
                    onClick={() => void speak(i, m.text)}
                  >
                    {speakingId === i ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                )}
              </div>

              {!!m.products?.length && (
                <ul className="mt-3 space-y-3">
                  {m.products.map((p) => {
                    const isWinner = m.winnerProductId === p.id || (!m.winnerProductId && p.id === m.products?.[0]?.id);
                    return (
                      <li key={p.id}>
                        <Link href={p.url} onClick={onNavigate} className="group flex items-center gap-3">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded object-cover" />
                          ) : (
                            <div className="h-11 w-11 shrink-0 rounded border border-line bg-[#ffffff]" style={white} />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-ink group-hover:underline">
                              {p.title}
                              {isWinner ? <span className="ml-2 text-xs font-normal text-muted">Winner</span> : null}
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
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {m.links.map((l) => (
                    <Link key={l.url} href={l.url} onClick={onNavigate} className="text-xs font-medium text-ink underline-offset-2 hover:underline">
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ))}

        {pending && <p className="text-sm text-muted">Looking through the catalog…</p>}
      </div>

      <form
        className="flex gap-2 border-t border-line bg-[#ffffff] p-3"
        style={white}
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
          className="input !bg-[#ffffff]"
          style={white}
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
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-[#ffffff] text-ink transition disabled:opacity-40"
          style={white}
        >
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}
