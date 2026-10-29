import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPageSettings } from "@/lib/page-data";
import { Notice } from "@/components/ui";

const TITLES = { shipping: "Shipping policy", returns: "Returns policy", terms: "Terms & privacy" } as const;

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const k = (await params).kind as keyof typeof TITLES;
  return { title: TITLES[k] ?? "Policy" };
}

export default async function PolicyPage({ params }: { params: Promise<{ kind: string }> }) {
  const kind = (await params).kind as keyof typeof TITLES;
  if (!(kind in TITLES)) notFound();
  const s = await getPageSettings();
  const body =
    kind === "shipping" ? s.shippingPolicy :
    kind === "returns" ? `${s.returnPolicy}\n\nReturn window: ${s.returnWindowDays} days from delivery.` :
    "Terms of service and privacy policy have not yet been provided by the marketplace owner. They must be supplied and reviewed by the client (and their legal advisor) before launch.";
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-3xl font-semibold">{TITLES[kind]}</h1>
      <div className="mt-4"><Notice tone="warn" title="Pending client text">This page uses placeholder content. The marketplace owner must supply the final legal wording for their jurisdiction.</Notice></div>
      <div className="mt-6 whitespace-pre-line text-ink-soft">{body}</div>
    </div>
  );
}
