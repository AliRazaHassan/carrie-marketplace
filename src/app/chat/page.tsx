import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { ChatPanel } from "@/components/client/chat-panel";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Shopping chat" };

export default async function ChatPage() {
  const settings = await getPageSettings();
  return (
    <div className="container-page py-8 sm:py-12">
      <PageHeader
        title="Shopping chat"
        description={`Ask ${settings.marketplaceName} about products, recovery gear, nutrition, or your order — answers use live catalog data.`}
      />
      <div className="mx-auto mt-6 max-w-2xl">
        {settings.aiAssistantEnabled ? (
          <ChatPanel currency={settings.currency} embedded />
        ) : (
          <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">The shopping assistant is currently turned off by the marketplace admin.</p>
        )}
      </div>
    </div>
  );
}
