import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { ChatPanel } from "@/components/client/chat-panel";

export const metadata: Metadata = { title: "Carrie · Shopping concierge" };

export default async function ChatPage() {
  const settings = await getPageSettings();
  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <p className="text-[clamp(2.25rem,6vw,3.5rem)] font-semibold leading-[0.95] tracking-tight text-ink" style={{ fontFamily: "var(--font-display)" }}>
          Carrie
        </p>
        <p className="mt-2 text-sm text-muted">Shopping concierge for {settings.marketplaceName}</p>
        <h1 className="sr-only">Shopping concierge</h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
          Recommendations with clear winners, honest pros and cons, and a path to checkout — from live catalog data only.
        </p>

        <div className="mt-8">
          {settings.aiAssistantEnabled ? (
            <ChatPanel currency={settings.currency} embedded />
          ) : (
            <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">The shopping assistant is currently turned off by the marketplace admin.</p>
          )}
        </div>
      </div>
    </div>
  );
}
