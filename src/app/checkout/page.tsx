import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";
import { configuredPaymentMode } from "@/lib/payments";
import { Notice } from "@/components/ui";
import { CheckoutForm } from "@/components/client/checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const actor = await requirePageActor("/checkout");
  const [cart, settings, addresses] = await Promise.all([
    getPageCart(),
    getPageSettings(),
    db.address.findMany({ where: { userId: actor.userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
  ]);
  if (cart.groups.length === 0) redirect("/cart");
  const payment = (await configuredPaymentMode());
  if (payment.mode === "unavailable") {
    return (
      <div className="container-page py-8">
        <h1 className="text-3xl font-semibold">Checkout</h1>
        <div className="mt-6 max-w-xl"><Notice tone="warn" title="Checkout is temporarily unavailable">Online payment isn&apos;t set up yet, so orders can&apos;t be placed. Your cart is saved — please check back soon.</Notice></div>
      </div>
    );
  }
  if (payment.live && actor.role === "CUSTOMER") {
    const customer = await db.user.findUnique({ where: { id: actor.userId }, select: { emailVerifiedAt: true } });
    if (!customer?.emailVerifiedAt) {
      return (
        <div className="container-page max-w-xl py-8">
          <h1 className="mb-6 text-3xl font-semibold">Checkout</h1>
          <Notice title="Verify your email before checking out">
            <Link href="/account" className="font-medium underline">Go to your account</Link> to request a verification link.
          </Notice>
        </div>
      );
    }
  }
  const provider = payment.mode;
  return (
    <div className="container-page py-8">
      <h1 className="text-3xl font-semibold">Checkout</h1>
      <CheckoutForm
        cart={cart}
        addresses={addresses.map((a) => ({ id: a.id, label: `${a.fullName}, ${a.line1}${a.line2 ? `, ${a.line2}` : ""}, ${a.city}, ${a.region} ${a.postalCode}, ${a.country}`, isDefault: a.isDefault }))}
        defaultName={actor.name}
        providerLabel={provider === "sandbox" ? "Sandbox test payment (no real money)" : "Secure card payment via Stripe"}
        returnPolicy={settings.returnPolicy}
      />
    </div>
  );
}

