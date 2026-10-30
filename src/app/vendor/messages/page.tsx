import type { Metadata } from "next";
import Link from "next/link";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { listVendorConversations } from "@/features/shop-chat/service";
import { dateFmt } from "@/lib/page-data";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Shop messages" };

export default async function VendorMessagesPage() {
  const actor = await requireOperatingVendorPage("/vendor/messages");
  const conversations = await listVendorConversations(actor);

  return (
    <div className="space-y-6">
      <PageHeader title="Shop messages" description="Buyer chats about your listings. A thread is created only when they send the first message." />
      {conversations.length === 0 ? (
        <EmptyState title="No shop chats yet" description="When buyers message your shop from the storefront, threads appear here." />
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white/80">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/vendor/messages/${c.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-sand/40">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{c.buyer.name}</span>
                    {c.vendorUnreadCount > 0 && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold text-white">{c.vendorUnreadCount} new</span>}
                  </div>
                  <p className="truncate text-sm text-muted">{c.lastMessageText || "—"}</p>
                  <p className="text-xs text-muted">{c.buyer.email}</p>
                </div>
                <span className="shrink-0 text-xs text-muted">{dateFmt(c.lastMessageAt, true)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
