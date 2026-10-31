import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import { dateFmt } from "@/lib/page-data";
import { getSupportConversation, markSupportRead } from "@/features/support-inbox/service";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { AdminChatActions } from "@/components/client/admin-chat-actions";

export const metadata: Metadata = { title: "Conversation" };

export default async function AdminChatDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  let conversation;
  try {
    conversation = await getSupportConversation(actor, id);
    await markSupportRead(actor, id);
  } catch {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/admin/chat" className="hover:underline">
            ← Chat inbox
          </Link>
        }
        title={conversation.user?.name ?? "Guest shopper"}
        description={conversation.user?.email ?? `Guest · ${conversation.clientKey.slice(0, 12)}…`}
        actions={<StatusBadge status={conversation.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card title="Thread">
          <ul className="max-h-[32rem] space-y-3 overflow-y-auto">
            {conversation.messages.map((m) => (
              <li key={m.id} className={`rounded-xl px-3 py-2 text-sm ${m.role === "user" ? "bg-sand/70" : m.role === "agent" ? "bg-brand-50" : "bg-white border border-line"}`}>
                <div className="mb-1 flex justify-between gap-2 text-[11px] uppercase tracking-wide text-muted">
                  <span>{m.role === "user" ? "Customer" : m.role === "agent" ? "Agent" : "Assistant"}</span>
                  <span>{dateFmt(m.createdAt)}</span>
                </div>
                <p className="whitespace-pre-wrap">{m.content}</p>
              </li>
            ))}
          </ul>
          <AdminChatActions conversationId={conversation.id} status={conversation.status} notes={conversation.internalNotes} />
        </Card>

        <aside className="space-y-4">
          <Card title="Details">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted">Channel</dt><dd>{conversation.channel}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Messages</dt><dd>{conversation.messages.length}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Assigned</dt><dd>{conversation.assignedAdmin?.name ?? "Unassigned"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Updated</dt><dd>{dateFmt(conversation.updatedAt)}</dd></div>
              {conversation.supportTicket && (
                <div>
                  <dt className="text-muted">Linked ticket</dt>
                  <dd>
                    <Link href={`/admin/support/${conversation.supportTicket.id}`} className="text-brand-700 hover:underline">
                      {conversation.supportTicket.subject}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          </Card>
          {conversation.attachments.length > 0 && (
            <Card title="Attachments">
              <ul className="space-y-2 text-sm">
                {conversation.attachments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {a.originalName} <span className="text-xs text-muted">({Math.round(a.sizeBytes / 1024)} KB)</span>
                    </span>
                    <a
                      href={`/api/chat/attachments/${a.id}`}
                      className="shrink-0 text-xs font-semibold text-brand-700 hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {a.mimeType.startsWith("image/") ? "Preview" : "Download"}
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
