import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { ChatWorkspace } from "@/components/client/chat-workspace";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Shopping chat", alternates: { canonical: "/chat" } };

export default async function ChatPage() {
  const settings = await getPageSettings();
  return (
    <div className="container-page py-8 sm:py-12">
      <PageHeader
        title="Shopping chat"
        description={`Ask ${settings.marketplaceName} about products, recovery gear, nutrition, or your order — answers use live catalog data.`}
      />
      <div className="mt-6">
        {settings.aiAssistantEnabled ? (
          <ChatWorkspace currency={settings.currency} />
        ) : (
          <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">The shopping assistant is currently turned off by the marketplace admin.</p>
        )}
      </div>
    </div>
  );
}
