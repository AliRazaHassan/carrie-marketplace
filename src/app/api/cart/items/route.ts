import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { applyCartCookie, resolveCartOwner } from "@/lib/cookies";
import { enforceRateLimit } from "@/lib/rate-limit";
import { addItemSchema, addToCart } from "@/features/cart/service";

export const POST = api(async ({ req, actor, ip }) => {
  await enforceRateLimit(`cart:${actor?.userId ?? ip}`, 120, 60);
  const input = await parseJson(req, addItemSchema);
  const { owner, newGuestToken } = resolveCartOwner(req, actor);
  const cart = await addToCart(owner, input);
  const res = NextResponse.json({ cart });
  applyCartCookie(res, newGuestToken);
  return res;
});
