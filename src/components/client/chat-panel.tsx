"use client";

import Link from "next/link";
import { ChatText } from "./chat-text";
import { Paperclip, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiCall, useApi } from "./use-api";
import { EmojiPicker } from "./emoji-picker";
import { useStorefront } from "./storefront-provider";

type ProductRef = { id: string; slug: string; title: string; vendorName: string; priceCents: number; inStock: boolean; imageUrl: string | null; url: string };
type Reply = { conversationId: string; reply: string; products: ProductRef[]; mode: "llm" | "catalog-search" | "human"; links: { label: string; url: string }[]; status?: string };
type AttachmentRef = { id: string; originalName: string; mimeType: string; sizeBytes: number; downloadUrl: string; previewable: boolean };
type Msg = {
  id?: string;
  role: "user" | "assistant" | "agent";
  text: string;
  products?: ProductRef[];
  links?: Reply["links"];
  attachment?: AttachmentRef;
  error?: boolean;
};

const SUGGESTIONS = [
  "Yoga mats under $100",
  "Best plant protein?",
  "Recovery tools under $50",
  "Speak to a human agent",
  "Where is my order?",
];

const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt,image/jpeg,image/png,image/webp,application/pdf,text/plain";

export function ChatPanel({
  currency,
  productSlug,
  embedded = false,
  onNavigate,
  initialConversationId,
  initialStatus,
  initialMessages,
  onConversationChange,
}: {
  currency: string;
  productSlug?: string;
  embedded?: boolean;
  onNavigate?: () => void;
  initialConversationId?: string;
  initialStatus?: string;
  initialMessages?: Msg[];
  onConversationChange?: () => void;
}) {
  const { openQuickView } = useStorefront();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>(initialMessages ?? []);
  const [conversationId, setConversationId] = useState<string | undefined>(initialConversationId);
  const [mode, setMode] = useState<Reply["mode"] | null>(
    initialStatus && ["WAITING_AGENT", "ASSIGNED", "WAITING_CUSTOMER"].includes(initialStatus) ? "human" : null,
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { call, pending } = useApi();
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dropZone = useRef<HTMLElement>(null);
  const lastPolledId = useRef<string | undefined>(
    initialMessages?.filter((m) => m.role === "agent" && m.id).at(-1)?.id,
  );

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending, uploading]);

  useEffect(() => {
    if (!conversationId || mode !== "human") return;
    let cancelled = false;
    const tick = async () => {
      const res = await apiCall<{
        status: string;
        messages: { id: string; role: "assistant" | "agent"; text: string; attachments: AttachmentRef[] }[];
      }>("POST", "/api/ai/shop-assistant/poll", {
        conversationId,
        afterMessageId: lastPolledId.current,
      });
      if (cancelled || !res.ok || !res.data.messages.length) return;
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id).filter(Boolean));
        const next = [...prev];
        for (const m of res.data.messages) {
          lastPolledId.current = m.id;
          if (known.has(m.id)) continue;
          next.push({
            id: m.id,
            role: m.role,
            text: m.text,
            attachment: m.attachments[0]
              ? {
                  ...m.attachments[0],
                  downloadUrl: m.attachments[0].downloadUrl ?? `/api/chat/attachments/${m.attachments[0].id}`,
                  previewable: m.attachments[0].previewable ?? m.attachments[0].mimeType.startsWith("image/"),
                }
              : undefined,
          });
        }
        return next;
      });
    };
    const id = window.setInterval(() => void tick(), 4000);
    void tick();
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [conversationId, mode]);

  async function ensureConversation(): Promise<string | undefined> {
    if (conversationId) return conversationId;
    const res = await call<Reply>("POST", "/api/ai/shop-assistant", { message: "I'd like to share a file with support." });
    if (!res.ok) {
      setMessages((m) => [...m, { role: "assistant", text: res.error.message, error: true }]);
      return undefined;
    }
    setConversationId(res.data.conversationId);
    setMode(res.data.mode);
    setMessages((m) => [
      ...m,
      { role: "user", text: "I'd like to share a file with support." },
      { role: "assistant", text: res.data.reply, products: res.data.products, links: res.data.links },
    ]);
    return res.data.conversationId;
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending || uploading) return;
    setInput("");
    setUploadError(null);
    setMessages((m) => [...m, { role: "user", text: message }]);
    const res = await call<Reply>("POST", "/api/ai/shop-assistant", { message, conversationId, productSlug });
    if (!res.ok) {
      setMessages((m) => [...m, { role: "assistant", text: res.error.message, error: true }]);
      return;
    }
    setConversationId(res.data.conversationId);
    setMode(res.data.mode);
    setMessages((m) => [...m, { role: "assistant", text: res.data.reply, products: res.data.products, links: res.data.links }]);
    onConversationChange?.();
  }

  async function uploadFile(file: File) {
    if (pending || uploading) return;
    setUploadError(null);
    setUploading(true);
    try {
      let cid = conversationId;
      if (!cid) {
        cid = await ensureConversation();
        if (!cid) return;
      }
      const fd = new FormData();
      fd.set("conversationId", cid);
      fd.set("file", file);
      const res = await apiCall<{ attachment: AttachmentRef }>("POST", "/api/chat/attachments", fd);
      if (!res.ok) {
        setUploadError(res.error.message);
        return;
      }
      setMessages((m) => [
        ...m,
        {
          role: "user",
          text: `Shared a file: ${res.data.attachment.originalName}`,
          attachment: res.data.attachment,
        },
      ]);
      onConversationChange?.();
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  }

  const fmt = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(c / 100);
  const busy = pending || uploading;
  const recentOffer = messages.reduce((latest, message, index) => message.products?.length ? index : latest, -1);
  const starters = productSlug ? ["Show shipping & returns", "Compare with a cheaper option", ...SUGGESTIONS.slice(0, 2)] : SUGGESTIONS;

  return (
    <section
      ref={dropZone}
      aria-label="Shopping assistant"
      className={
        embedded
          ? "flex min-h-[32rem] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
          : "flex h-full min-h-0 flex-col overflow-hidden border border-line bg-white/95 shadow-2xl backdrop-blur-xl sm:h-auto sm:max-h-[85dvh] sm:rounded-2xl"
      }
      data-testid="ai-panel"
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <header className="flex items-center justify-between border-b border-line bg-brand-800 px-4 py-3 text-white">
        <div>
          <div className="text-sm font-semibold">Shopping assistant</div>
          <div className="text-xs text-brand-100">
            {mode === "human" ? "Human support queue — an agent will reply here" : mode === "catalog-search" ? "Catalog search — answers from live listings" : "Ask about fitness, wellness or your order"}
          </div>
        </div>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:min-h-48" aria-live="polite">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-muted">What are you shopping for? Tell me your goal and budget, and I’ll show options from our shops.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {starters.map((s) => (
                <button key={s} type="button" disabled={busy} onClick={() => void send(s)} className="min-h-9 rounded-full border border-line bg-white px-3 py-1 text-xs hover:bg-sand disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={m.id ?? i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand-700 px-3 py-2 text-sm text-white"
                  : m.role === "agent"
                    ? "max-w-[95%] rounded-2xl rounded-bl-sm border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-ink"
                    : `max-w-[95%] text-sm ${m.error ? "text-danger-600" : "text-ink"}`
              }
            >
              {m.role === "agent" && <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand-700">Support agent</div>}
              <ChatText text={m.text} />
              {m.attachment && (
                <div className="mt-2 overflow-hidden rounded-xl border border-white/30 bg-black/10 p-2">
                  {m.attachment.previewable ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.attachment.downloadUrl} alt={m.attachment.originalName} className="mb-2 max-h-40 w-full rounded-lg object-contain" />
                  ) : null}
                  <a href={m.attachment.downloadUrl} className="text-xs font-medium underline" target="_blank" rel="noreferrer">
                    {m.attachment.originalName} ({Math.round(m.attachment.sizeBytes / 1024)} KB)
                  </a>
                </div>
              )}
              {!!m.products?.length && (
                <ul className="mt-2 space-y-2">
                  {m.products.map((p) => (
                    <li key={p.id} className="rounded-xl border border-line bg-white p-2">
                      <Link href={p.url} className="flex items-center gap-3 rounded-lg p-1 hover:bg-sand" onClick={onNavigate}>
                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <div className="h-12 w-12 shrink-0 rounded-lg bg-sand" />}
                        <div className="min-w-0">
                          <div className="break-words font-medium">{p.title}</div>
                          <div className="text-xs text-muted">
                            {p.vendorName} · from {fmt(p.priceCents)} · {p.inStock ? "In stock" : "Out of stock"}
                          </div>
                        </div>
                      </Link>
                      {p.inStock && (
                        <button type="button" onClick={() => openQuickView(p.slug)} className="mt-1 min-h-9 rounded-lg bg-brand-50 px-3 text-xs font-semibold text-brand-800 hover:bg-brand-100" aria-label={`Choose options for ${p.title}`}>
                          Choose options
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {i === recentOffer && !busy && mode !== "human" && (m.products?.length ?? 0) >= 2 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {["Compare the first two", "Choose the cheaper one"].map((label, index) => (
                    <button key={label} type="button" onClick={() => void send(index === 0 ? label : "Add the cheaper one")} className="min-h-9 rounded-full border border-line px-3 text-xs font-semibold text-brand-800 hover:bg-sand">
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {!!m.links?.length && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.links.map((l) => (
                    <Link key={l.url} href={l.url} className="text-xs font-medium text-brand-700 underline" onClick={onNavigate}>
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {pending && <div className="text-sm text-muted">Looking through the catalog…</div>}
        {uploading && <div className="text-sm text-muted">Uploading attachment…</div>}
        {uploadError && <div className="text-sm text-danger-600">{uploadError}</div>}
      </div>
      <form
        className="flex items-end gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          aria-label="Choose a file to attach"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadFile(file);
          }}
        />
        <button
          type="button"
          disabled={busy}
          aria-label="Attach file"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-ink-soft hover:bg-sand disabled:opacity-50"
          onClick={() => fileInput.current?.click()}
        >
          <Paperclip className="h-4 w-4" aria-hidden />
        </button>
        <EmojiPicker disabled={busy} onPick={(emoji) => setInput((v) => `${v}${emoji}`.slice(0, 600))} />
        <label htmlFor={embedded ? "chat-input" : "ai-input"} className="sr-only">
          Message
        </label>
        <input
          id={embedded ? "chat-input" : "ai-input"}
          className="input"
          maxLength={600}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question, attach a file, or request a human agent"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white disabled:opacity-50">
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </section>
  );
}

