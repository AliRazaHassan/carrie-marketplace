import { db } from "@/lib/db";
import { popupSchema } from "@/features/promotions/popup";
import { OfferPopup } from "@/components/client/offer-popup";
import { publishedContent } from "@/features/site-content/service";
import { APPEARANCE } from "@/features/site-content/schemas";
import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { DM_Sans, Outfit } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/client/toast";
import { StorefrontProvider } from "@/components/client/storefront-provider";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AiWidget } from "@/components/client/ai-widget";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";

const sans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const display = Outfit({ subsets: ["latin"], variable: "--font-outfit" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPageSettings();
  return {
    title: {
      default: s.marketplaceName,
      template: `%s · ${s.marketplaceName}`,
    },
    description: s.tagline,
    metadataBase: new URL(
      process.env.APP_URL ||
        process.env.RENDER_EXTERNAL_URL ||
        "http://localhost:3000",
    ),
    openGraph: {
      title: s.marketplaceName,
      description: s.tagline,
      siteName: s.marketplaceName,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: s.marketplaceName,
      description: s.tagline,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [settings, cart, actor] = await Promise.all([
    getPageSettings(),
    getPageCart(),
    getActor(),
  ]);
  const popupDoc = await db.siteDocument.findUnique({ where: { key: "popup" }, select: { publishedJson: true, publishedAt: true } });
  const popup = popupSchema.safeParse(popupDoc?.publishedJson);
  const appearance = await publishedContent("appearance", APPEARANCE);
  return (
    <html
      style={
        {
          "--color-paper": appearance.background,
          "--color-sand": appearance.band,
          "--color-line": appearance.border,
        } as CSSProperties
      }
      lang="en"
      className={`${sans.variable} ${display.variable}`}
    >
      <body className={`${sans.className} flex min-h-dvh flex-col`}>
        <ToastProvider>
          <StorefrontProvider
            initialCart={cart}
            signedIn={!!actor}
            baseCurrency={settings.currency}
            freeShippingCents={settings.freeShippingThresholdCents}
          >
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2"
            >
              Skip to content
            </a>
            <SiteHeader />
            <main id="main" className="flex-1">
              {children}
            </main>
            <SiteFooter />
            {popup.success && popup.data.enabled && <OfferPopup config={popup.data} version={popupDoc?.publishedAt?.toISOString() || "initial"} signedIn={!!actor} />}
            {settings.aiAssistantEnabled && (
              <AiWidget currency={settings.currency} />
            )}
          </StorefrontProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
