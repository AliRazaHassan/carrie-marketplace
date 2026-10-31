import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, first } from "@/lib/page-data";
import { listSupportConversations } from "@/features/support-inbox/service";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Support inbox" };

const TABS = [
  { key: "open", label: "Open" },
  { key: "WAITING_AGENT", label: "Needs agent" },
  { key: "ASSIGNED", label: "Assigned" },
  { key: "AI_HANDLING", label: "AI" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "all", label: "All" },
] as const;

export default async function AdminChatPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = (first(sp.status) as (typeof TABS)[number]["key"] | undefined) ?? "open";
  const q = first(sp.q) ?? "";
  const conversations = await listSupportConversations({
    status: status as "open" | "all" | "WAITING_AGENT" | "ASSIGNED" | "AI_HANDLING" | "RESOLVED",
    q,
  });
  const waiting = conversations.filter((c) => c.status === "WAITING_AGENT").length;
  const unread = conversations.reduce((s, c) => s + c.adminUnreadCount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support inbox"
        description={
          <>
            AI shopping chats and human handoffs from the storefront widget and{" "}
            <Link href="/chat" className="underline" target="_blank">
              /chat
            </Link>
            .
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Listed</div>
          <div className="mt-1 text-2xl font-semibold">{conversations.length}</div>
        </Card>
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Waiting for agent</div>
          <div className="mt-1 text-2xl font-semibold">{waiting}</div>
        </Card>
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Unread (listed)</div>
          <div className="mt-1 text-2xl font-semibold">{unread}</div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/chat?status=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            aria-current={t.key === status ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm ${t.key === status ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}
          >
            {t.label}
          </Link>
        ))}
        <form className="ml-auto" action="/admin/chat">
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={q} placeholder="Search customer or message" className="input h-9 w-56" />
        </form>
      </div>

      <Card title="Conversations">
        {conversations.length === 0 ? (
          <EmptyState title="No conversations" description="When shoppers use the assistant or request human help, threads appear here." />
        ) : (
          <ul className="divide-y divide-line">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/chat/${c.id}`} className="flex flex-wrap items-start justify-between gap-2 py-3 hover:bg-sand/40">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{c.user?.name ?? "Guest shopper"}</span>
                      <StatusBadge status={c.status} />
                      {c.adminUnreadCount > 0 && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold text-white">{c.adminUnreadCount} new</span>}
                    </div>
                    <div className="text-xs text-muted">{c.user?.email ?? `guest ${c.clientKey.slice(0, 10)}…`} · {c.channel}</div>
                    {c.lastMessageText && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{c.lastMessageText}</p>}
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted">
                    <div>{c._count.messages} msgs</div>
                    <div>{dateFmt(c.updatedAt)}</div>
                    {c.assignedAdmin && <div>{c.assignedAdmin.name}</div>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
