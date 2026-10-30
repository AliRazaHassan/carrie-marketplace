"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useApi } from "./use-api";
import { buttonClass } from "@/components/ui";

type Msg = { id: string; body: string; authorSide: string; createdAt: string; author: { id: string; name: string } };

export function ShopChatThread({
  conversationId,
  asVendor = false,
  compose,
}: {
  conversationId?: string;
  asVendor?: boolean;
  /** First-send compose (no conversation yet). */
  compose?: { vendorId: string; productId?: string; peerName: string };
}) {
  const router = useRouter();
  const { call, pending } = useApi();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!compose);
  const scroller = useRef<HTMLDivElement>(null);
  const base = asVendor ? `/api/shop-chat/vendor/conversations` : `/api/shop-chat/conversations`;

  async function load(id: string) {
    setLoading(true);
    const res = await call<{ messages: Msg[] }>("GET", `${base}/${id}/messages`);
    setLoading(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setMessages(
      res.data.messages.map((m) => ({
        ...m,
        createdAt: typeof m.createdAt === "string" ? m.createdAt : new Date(m.createdAt as unknown as string).toISOString(),
      })),
    );
  }

  useEffect(() => {
    if (conversationId) void load(conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, asVendor]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = input.trim();
    if (!body || pending) return;
    setError(null);
    setInput("");

    if (compose && !conversationId) {
      const res = await call<{ conversationId: string }>("POST", "/api/shop-chat/conversations", {
        vendorId: compose.vendorId,
        productId: compose.productId,
        body,
      });
      if (!res.ok) {
        setError(res.error.message);
        setInput(body);
        return;
      }
      router.replace(asVendor ? `/vendor/messages/${res.data.conversationId}` : `/messages/${res.data.conversationId}`);
      router.refresh();
      return;
    }

    if (!conversationId) return;
    const res = await call("POST", `${base}/${conversationId}/messages`, { body });
    if (!res.ok) {
      setError(res.error.message);
      setInput(body);
      return;
    }
    setMessages((m) => [
      ...m,
      {
        id: `local-${Date.now()}`,
        body,
        authorSide: asVendor ? "VENDOR" : "BUYER",
        createdAt: new Date().toISOString(),
        author: { id: "me", name: "You" },
      },
    ]);
    router.refresh();
  }

  const mine = asVendor ? "VENDOR" : "BUYER";

  return (
    <div className="flex min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      {compose && !conversationId && (
        <div className="border-b border-line bg-sand/40 px-4 py-3 text-sm text-muted">
          Message <span className="font-semibold text-ink">{compose.peerName}</span> — the chat starts when you send.
        </div>
      )}
      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {loading && <p className="text-sm text-muted">Loading…</p>}
        {!loading && messages.length === 0 && !compose && <p className="text-sm text-muted">No messages yet.</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.authorSide === mine ? "flex justify-end" : ""}>
            <div
              className={
                m.authorSide === mine
                  ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand-700 px-3 py-2 text-sm text-white"
                  : "max-w-[85%] rounded-2xl rounded-bl-sm border border-line bg-sand/50 px-3 py-2 text-sm text-ink"
              }
            >
              <p className="whitespace-pre-wrap">{m.body}</p>
              <div className={`mt-1 text-[10px] ${m.authorSide === mine ? "text-brand-100" : "text-muted"}`}>
                {m.author.name} · {new Date(m.createdAt).toLocaleString()}
              </div>
            </div>
          </div>
        ))}
        {error && <p className="text-sm text-danger-600">{error}</p>}
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
        <label htmlFor="shop-chat-input" className="sr-only">
          Message
        </label>
        <input
          id="shop-chat-input"
          className="input"
          maxLength={2000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Write a message…"
          autoComplete="off"
        />
        <button type="submit" disabled={pending || !input.trim()} aria-label="Send" className={buttonClass("primary", "md", "h-10 w-10 shrink-0 !px-0")}>
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </div>
  );
}
