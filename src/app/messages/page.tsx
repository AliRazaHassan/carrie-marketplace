import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { listBuyerConversations } from "@/features/shop-chat/service";
import { dateFmt } from "@/lib/page-data";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesInbox() {
  const actor = await requirePageActor("/messages");
  const conversations = await listBuyerConversations(actor);

  return (
    <div className="container-page py-8 sm:py-12">
      <PageHeader title="Messages" description="Chats with shops on Abundance Exchange." />
      {conversations.length === 0 ? (
        <EmptyState title="No conversations yet" description="Open a shop and tap Message shop to start a chat." action={<Link href="/vendors" className="text-sm font-semibold text-brand-700 hover:underline">Browse shops</Link>} />
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sand/50">
                {c.vendor.logoUrl ? (
                  <img src={c.vendor.logoUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 font-semibold text-brand-800">{c.vendor.name.slice(0, 1)}</div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate font-semibold">{c.vendor.name}</div>
                    {c.buyerUnreadCount > 0 && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold text-white">{c.buyerUnreadCount}</span>}
                  </div>
                  <p className="truncate text-sm text-muted">{c.lastMessageText || "No messages"}</p>
                  <p className="text-xs text-muted">{dateFmt(c.lastMessageAt, true)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
