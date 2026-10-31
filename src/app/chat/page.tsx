import type { Metadata } from "next";
import { getPageSettings } from "@/lib/page-data";
import { ChatPanel } from "@/components/client/chat-panel";

export const metadata: Metadata = { title: "Carrie · Abundance Exchange" };

/** Pure white — overrides the storefront body paper/blue radial wash on this route. */
const WHITE = "#ffffff";

export default async function ChatPage() {
  const settings = await getPageSettings();
  const brand = settings.marketplaceName || "Abundance Exchange";
  return (
    <div className="w-full bg-[#ffffff]" style={{ backgroundColor: WHITE, minHeight: "100%" }}>
      <div className="container-page bg-[#ffffff] py-10 sm:py-14" style={{ backgroundColor: WHITE }}>
        <div className="mx-auto max-w-2xl bg-[#ffffff]" style={{ backgroundColor: WHITE }}>
          <p className="text-[clamp(2.25rem,6vw,3.5rem)] font-semibold leading-[0.95] tracking-tight text-ink" style={{ fontFamily: "var(--font-display)" }}>
            Carrie
          </p>
          <p className="mt-2 text-sm text-muted">{brand} shopping concierge</p>
          <h1 className="sr-only">{brand} shopping concierge</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
            Recommendations with clear winners, honest pros and cons, and a path to checkout — from live {brand} catalog data only.
          </p>

          <div className="mt-8 bg-[#ffffff]" style={{ backgroundColor: WHITE }}>
            {settings.aiAssistantEnabled ? (
              <ChatPanel currency={settings.currency} marketplaceName={brand} embedded />
            ) : (
              <p className="rounded-2xl border border-line bg-[#ffffff] p-6 text-sm text-muted" style={{ backgroundColor: WHITE }}>
                The shopping assistant is currently turned off by the marketplace admin.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
