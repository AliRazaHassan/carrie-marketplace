import type { Metadata } from "next";
import { getPageCart } from "@/lib/page-data";
import { getActor } from "@/lib/auth/server";
import { CartView } from "@/components/client/cart-view";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const [cart, actor] = await Promise.all([getPageCart(), getActor()]);
  return (
    <div className="container-page py-8">
      <h1 className="text-3xl font-semibold">Your cart</h1>
      <CartView cart={cart} signedIn={!!actor} />
    </div>
  );
}
