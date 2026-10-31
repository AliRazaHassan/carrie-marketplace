import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { ChatPanel } from "@/components/client/chat-panel";

export const metadata: Metadata = { title: "Carrie · Shopping concierge" };

export default async function ChatPage() {
  const settings = await getPageSettings();
  return (
    <div className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(900px 420px at 10% -20%, rgba(52,211,153,0.16), transparent 55%), radial-gradient(700px 380px at 100% 0%, rgba(15,23,42,0.08), transparent 50%), linear-gradient(180deg, #0b1220 0%, #f6f5f2 42%)",
        }}
      />
      <div className="container-page py-10 sm:py-14">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[clamp(2.5rem,8vw,4.25rem)] font-semibold leading-[0.92] tracking-tight text-white" style={{ fontFamily: "var(--font-display)" }}>
            Carrie
          </p>
          <p className="mt-3 text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300">AI shopping concierge</p>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-white/95 sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
            A salesman who knows the catalog
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
            Ask {settings.marketplaceName}&apos;s concierge for recommendations, honest pros and cons, and a clear winner — then buy with confidence.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-2xl sm:mt-10">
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
