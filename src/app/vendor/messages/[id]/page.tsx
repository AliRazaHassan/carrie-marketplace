import type { Metadata } from "next";
import Link from "next/link";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { getConversation } from "@/features/shop-chat/service";
import { PageHeader } from "@/components/ui";
import { ShopChatThread } from "@/components/client/shop-chat-thread";

export const metadata: Metadata = { title: "Shop chat" };

type Params = Promise<{ id: string }>;

export default async function VendorMessageThread({ params }: { params: Params }) {
  const { id } = await params;
  const actor = await requireOperatingVendorPage(`/vendor/messages/${id}`);
  const conv = await getConversation(actor, id, true);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/vendor/messages" className="hover:underline">
            ← Inbox
          </Link>
        }
        title={conv.buyer.name}
        description={conv.buyer.email}
      />
      <ShopChatThread conversationId={conv.id} asVendor />
    </div>
  );
}
