import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/client/toast";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AiWidget } from "@/components/client/ai-widget";
import { getPageSettings } from "@/lib/page-data";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPageSettings();
  return { title: { default: s.marketplaceName, template: `%s · ${s.marketplaceName}` }, description: s.tagline };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1d4f3c" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const settings = await getPageSettings();
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <ToastProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
            Skip to content
          </a>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          {settings.aiAssistantEnabled && <AiWidget currency={settings.currency} />}
        </ToastProvider>
      </body>
    </html>
  );
}
