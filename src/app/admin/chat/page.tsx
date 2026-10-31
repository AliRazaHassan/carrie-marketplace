import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/page-data";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Carrie chat" };

export default async function AdminChatPage() {
  const [conversations, totalMessages, today] = await Promise.all([
    db.aiConversation.findMany({
      orderBy: { updatedAt: "desc" },
      take: 40,
      include: {
        messages: { orderBy: { createdAt: "desc" }, take: 2 },
        _count: { select: { messages: true } },
        user: { select: { name: true, email: true } },
      },
    }),
    db.aiMessage.count({ where: { role: "user" } }),
    db.aiMessage.count({
      where: { role: "user", createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Carrie chat"
        description={
          <>
            Live Carrie concierge conversations from the in-store floating widget (
            <Link href="/?carrie=1" className="underline" target="_blank">
              open Carrie
            </Link>
            ). Toggle the assistant in{" "}
            <Link href="/admin/settings" className="underline">
              Settings
            </Link>
            .
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Conversations</div>
          <div className="mt-1 text-2xl font-semibold">{conversations.length}+</div>
        </Card>
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Customer messages (all time)</div>
          <div className="mt-1 text-2xl font-semibold">{totalMessages}</div>
        </Card>
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted">Messages today</div>
          <div className="mt-1 text-2xl font-semibold">{today}</div>
        </Card>
      </div>
      <Card title="Recent conversations">
        {conversations.length === 0 ? (
          <EmptyState title="No chats yet" description="When shoppers use the assistant, threads appear here." />
        ) : (
          <ul className="divide-y divide-line">
            {conversations.map((c) => {
              const lastUser = c.messages.find((m) => m.role === "user") ?? c.messages[0];
              return (
                <li key={c.id} className="py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{c.user?.name ?? "Guest shopper"}</div>
                      <div className="text-xs text-muted">{c.user?.email ?? `client ${c.clientKey.slice(0, 10)}…`}</div>
                      {lastUser && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{lastUser.content}</p>}
                    </div>
                    <div className="shrink-0 text-right text-xs text-muted">
                      <div>{c._count.messages} msgs</div>
                      <div>{dateFmt(c.updatedAt)}</div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
