import type { Metadata } from "next";
import { getPageCart } from "@/lib/page-data";
import { getActor } from "@/lib/auth/server";
import { configuredPaymentMode } from "@/lib/payments";
import { CartView } from "@/components/client/cart-view";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const [cart, actor, payment] = await Promise.all([getPageCart(), getActor(), configuredPaymentMode()]);
  return (
    <div className="container-page py-8">
      <h1 className="text-3xl font-semibold">Your cart</h1>
      <CartView cart={cart} signedIn={!!actor} checkoutAvailable={payment.mode !== "unavailable"} />
    </div>
  );
}
