import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getActor } from "@/lib/auth/server";
import { CART_COOKIE, getCartView, type CartOwner } from "@/features/cart/service";
import { getSettings } from "@/features/settings/service";
import { formatMoney } from "@/lib/money";

export const getPageSettings = cache(() => getSettings());

export const getPageCartOwner = cache(async (): Promise<CartOwner | null> => {
  const actor = await getActor();
  if (actor) return { userId: actor.userId };
  const token = (await cookies()).get(CART_COOKIE)?.value;
  return token && /^[A-Za-z0-9_-]{20,64}$/.test(token) ? { guestToken: token } : null;
});

export const getPageCart = cache(async () => getCartView(await getPageCartOwner()));

export async function money() {
  const s = await getPageSettings();
  return (cents: number) => formatMoney(cents, s.currency);
}

export function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function dateFmt(d: Date | string | null | undefined, withTime = false): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(d));
}
