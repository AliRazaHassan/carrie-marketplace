import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePageActor } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { findConversation } from "@/features/shop-chat/service";
import { first } from "@/lib/page-data";
import { PageHeader } from "@/components/ui";
import { ShopChatThread } from "@/components/client/shop-chat-thread";

export const metadata: Metadata = { title: "New message" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function NewMessagePage({ searchParams }: { searchParams: SP }) {
  const actor = await requirePageActor("/messages/new");
  const sp = await searchParams;
  const vendorId = first(sp.vendorId);
  const productId = first(sp.productId);
  if (!vendorId) notFound();

  const vendor = await db.vendor.findFirst({
    where: { id: vendorId, status: { in: ["APPROVED", "ACTIVE"] } },
    select: { id: true, name: true, slug: true, logoUrl: true, ownerId: true },
  });
  if (!vendor) notFound();
  if (vendor.ownerId === actor.userId) redirect(`/vendors/${vendor.slug}`);

  const found = await findConversation(actor, vendor.id);
  if (found.conversationId) redirect(`/messages/${found.conversationId}`);

  return (
    <div className="container-page py-8 sm:py-12">
      <PageHeader
        eyebrow={
          <Link href={`/vendors/${vendor.slug}`} className="hover:underline">
            ← {vendor.name}
          </Link>
        }
        title={`Message ${vendor.name}`}
        description="Your first message starts the conversation."
      />
      <div className="mx-auto mt-6 max-w-2xl">
        <ShopChatThread compose={{ vendorId: vendor.id, productId, peerName: vendor.name }} />
      </div>
    </div>
  );
}
