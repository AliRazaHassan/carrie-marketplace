import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { configuredPaymentMode } from "@/lib/payments";
import { formatMoney } from "@/lib/money";
import { Notice, StatusBadge } from "@/components/ui";
import { SandboxPayButtons } from "@/components/client/sandbox-pay";

export const metadata: Metadata = { title: "Sandbox payment", robots: { index: false } };

export default async function SandboxCheckoutPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const actor = await requirePageActor(`/checkout/sandbox/${ref}`);
  if ((await configuredPaymentMode()).mode !== "sandbox") notFound();
  const payment = await db.payment.findUnique({ where: { provider_providerRef: { provider: "sandbox", providerRef: ref } }, include: { order: { select: { number: true, customerId: true, status: true } } } });
  if (!payment || payment.order.customerId !== actor.userId) notFound();
  return (
    <div className="container-page max-w-lg py-12">
      <div className="card p-6 sm:p-8" data-testid="sandbox-checkout">
        <div className="mb-4 inline-flex rounded-full bg-accent-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent-600">Sandbox — test mode</div>
        <h1 className="text-2xl font-semibold">Simulated payment page</h1>
        <Notice tone="warn">This is a development payment simulator. No card is charged and no money moves. It delivers a signed webhook to the marketplace exactly like a real gateway would.</Notice>
        <dl className="mt-6 space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Order</dt><dd className="font-medium">{payment.order.number}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Amount</dt><dd className="text-lg font-semibold tabular-nums">{formatMoney(payment.amountCents, payment.currency)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Session status</dt><dd><StatusBadge status={payment.status} /></dd></div>
        </dl>
        {payment.status === "CREATED" ? <SandboxPayButtons refId={ref} /> : <p className="mt-6 text-sm text-muted">This session is closed. <a className="underline" href={`/account/orders/${payment.order.number}`}>View your order</a>.</p>}
      </div>
    </div>
  );
}

