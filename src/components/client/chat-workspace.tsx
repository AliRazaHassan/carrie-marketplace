"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { apiCall } from "./use-api";
import { ChatPanel } from "./chat-panel";

type ConversationSummary = {
  id: string;
  subject: string;
  status: string;
  lastMessageText: string;
  customerUnreadCount: number;
  updatedAt: string;
};

type LoadedMsg = {
  id: string;
  role: string;
  text: string;
  attachments: { id: string; originalName: string; mimeType: string; sizeBytes: number; downloadUrl: string; previewable: boolean }[];
};

/**
 * Full-page shopping chat with previous conversations.
 * History is scoped to the signed-in user and/or the guest mp_ai cookie.
 */
export function ChatWorkspace({ currency }: { currency: string }) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState<string | undefined>();
  const [seed, setSeed] = useState<{ conversationId: string; status: string; messages: LoadedMsg[] } | null>(null);
  const [panelKey, setPanelKey] = useState(0);

  const loadList = useCallback(async () => {
    const res = await apiCall<{ conversations: ConversationSummary[] }>("GET", "/api/ai/shop-assistant/conversations");
    if (res.ok) setConversations(res.data.conversations);
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function openConversation(id: string) {
    const res = await apiCall<{ conversation: { id: string; status: string; messages: LoadedMsg[] } }>(
      "POST",
      "/api/ai/shop-assistant/conversations",
      { conversationId: id },
    );
    if (!res.ok) return;
    setActiveId(id);
    setSeed({
      conversationId: res.data.conversation.id,
      status: res.data.conversation.status,
      messages: res.data.conversation.messages,
    });
    setPanelKey((k) => k + 1);
  }

  function startNew() {
    setActiveId(undefined);
    setSeed(null);
    setPanelKey((k) => k + 1);
    void loadList();
  }

  const filtered = conversations.filter((c) => {
    if (!q.trim()) return true;
    const hay = `${c.subject} ${c.lastMessageText}`.toLowerCase();
    return hay.includes(q.trim().toLowerCase());
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <aside className="rounded-2xl border border-line bg-white p-3 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Conversations</h2>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2 text-xs font-medium hover:bg-sand"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New
          </button>
        </div>
        <label className="relative mb-3 block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            className="input pl-8 text-sm"
            placeholder="Search history"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search conversation history"
          />
        </label>
        <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
          {filtered.length === 0 && <li className="px-2 py-4 text-xs text-muted">No previous chats yet.</li>}
          {filtered.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => void openConversation(c.id)}
                className={`w-full rounded-xl px-2.5 py-2 text-left transition hover:bg-sand ${activeId === c.id ? "bg-sand" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">{c.subject || "Shopping chat"}</span>
                  {c.customerUnreadCount > 0 && (
                    <span className="rounded-full bg-brand-700 px-1.5 text-[10px] font-semibold text-white">{c.customerUnreadCount}</span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{c.lastMessageText || "—"}</p>
                <p className="mt-1 text-[10px] uppercase tracking-wide text-muted">{c.status.replaceAll("_", " ")}</p>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <ChatPanel
        key={seed?.conversationId ?? `new-${panelKey}`}
        currency={currency}
        embedded
        initialConversationId={seed?.conversationId}
        initialStatus={seed?.status}
        initialMessages={
          seed?.messages.map((m) => ({
            id: m.id,
            role: (m.role === "agent" || m.role === "assistant" || m.role === "user" ? m.role : "assistant") as "user" | "assistant" | "agent",
            text: m.text,
            attachment: m.attachments[0],
          })) ?? undefined
        }
        onConversationChange={() => void loadList()}
      />
    </div>
  );
}
