import type { Metadata } from "next";
import { getActor } from "@/lib/auth/server";
import { first, getPageSettings } from "@/lib/page-data";
import { SupportForm } from "@/components/client/support-form";

export const metadata: Metadata = { title: "Contact support", alternates: { canonical: "/support" } };

export default async function SupportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [actor, settings] = await Promise.all([getActor(), getPageSettings()]);
  return (
    <div className="container-page max-w-2xl py-10">
      <h1 className="text-3xl font-semibold">Contact support</h1>
      <p className="mt-1 text-sm text-muted">Questions about an order, a shop, or your account? Send us a message and we&apos;ll reply by email{actor ? " and in your account" : ""}. You can also reach us at {settings.supportEmail}.</p>
      <div className="card mt-6 p-6">
        <SupportForm defaults={{ name: actor?.name ?? "", email: actor?.email ?? "", orderNumber: first(sp.order) ?? "", vendorSlug: first(sp.vendor) ?? "" }} signedIn={!!actor} />
      </div>
    </div>
  );
}
