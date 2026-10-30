import type { Metadata } from "next";
import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";
import { getConversation } from "@/features/shop-chat/service";
import { PageHeader } from "@/components/ui";
import { ShopChatThread } from "@/components/client/shop-chat-thread";

export const metadata: Metadata = { title: "Chat" };

type Params = Promise<{ id: string }>;

export default async function MessageThreadPage({ params }: { params: Params }) {
  const { id } = await params;
  const actor = await requirePageActor(`/messages/${id}`);
  const conv = await getConversation(actor, id, false);

  return (
    <div className="container-page py-8 sm:py-12">
      <PageHeader
        eyebrow={
          <Link href="/messages" className="hover:underline">
            ← All messages
          </Link>
        }
        title={conv.vendor.name}
        description={
          <>
            Shop chat ·{" "}
            <Link href={`/vendors/${conv.vendor.slug}`} className="text-brand-700 hover:underline">
              View shop
            </Link>
            {conv.product ? (
              <>
                {" "}
                · about{" "}
                <Link href={`/products/${conv.product.slug}`} className="text-brand-700 hover:underline">
                  {conv.product.title}
                </Link>
              </>
            ) : null}
          </>
        }
      />
      <div className="mx-auto mt-6 max-w-2xl">
        <ShopChatThread conversationId={conv.id} />
      </div>
    </div>
  );
}
