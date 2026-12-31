import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageActor } from "@/lib/auth/server";
import { AppError } from "@/lib/errors";
import { getEmbeddedPayment } from "@/features/checkout/service";
import { EmbeddedCardPayment } from "@/components/client/embedded-card-payment";
import { Notice } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Secure checkout", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PaymentPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const actor = await requirePageActor(`/checkout/payment/${number}`);
  let payment;
  try { payment = await getEmbeddedPayment(actor, number); }
  catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    return <div className="container-page max-w-3xl py-8"><h1 className="mb-5 text-3xl font-semibold">Checkout</h1><Notice title="Check your order">This payment form is no longer available. Your order page shows whether payment was received and any available retry options.</Notice><Link href={`/account/orders/${encodeURIComponent(number)}`} className="mt-5 inline-block font-medium underline">View order</Link></div>;
  }
  const total = new Intl.NumberFormat("en-US", { style: "currency", currency: payment.order.currency }).format(payment.order.totalCents / 100);
  return <div className="container-page max-w-4xl py-8"><h1 className="text-3xl font-semibold">Secure checkout</h1><p className="mt-2 text-muted">Order {number} · Total {total}</p><div className="card mt-6 p-4 sm:p-6"><EmbeddedCardPayment publishableKey={payment.publishableKey} clientSecret={payment.clientSecret} orderNumber={number} /></div></div>;
}
