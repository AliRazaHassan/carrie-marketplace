import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/client/toast";

export const metadata: Metadata = {
  title: { default: "Vendor Acquisition", template: "%s · Vendor Acquisition" },
  description: "AI Vendor Acquisition & Marketplace Growth Engine for Carrie",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
