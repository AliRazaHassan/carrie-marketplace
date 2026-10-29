import type { Metadata, Viewport } from "next";
import { DM_Sans, Syne } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/client/toast";
import { StorefrontProvider } from "@/components/client/storefront-provider";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AiWidget } from "@/components/client/ai-widget";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";

const sans = DM_Sans({ subsets: ["latin"], variable: "--font-sans" });
const display = Syne({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPageSettings();
  return { title: { default: s.marketplaceName, template: `%s · ${s.marketplaceName}` }, description: s.tagline };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#163028" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [settings, cart, actor] = await Promise.all([getPageSettings(), getPageCart(), getActor()]);
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className={`${sans.className} flex min-h-dvh flex-col`}>
        <ToastProvider>
          <StorefrontProvider initialCart={cart} signedIn={!!actor} baseCurrency={settings.currency} freeShippingCents={settings.freeShippingThresholdCents}>
            <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
              Skip to content
            </a>
            <SiteHeader />
            <main id="main" className="flex-1">
              {children}
            </main>
            <SiteFooter />
            {settings.aiAssistantEnabled && <AiWidget currency={settings.currency} />}
          </StorefrontProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
