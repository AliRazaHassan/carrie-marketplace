import { api, parseJson } from "@/lib/http";
import { resolveCartOwner } from "@/lib/cookies";
import { notFound } from "@/lib/errors";
import { removeCartItem, updateCartItem, updateItemSchema } from "@/features/cart/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const { owner, newGuestToken } = resolveCartOwner(req, actor);
  if (newGuestToken) throw notFound("Cart item");
  return { cart: await updateCartItem(owner, params.id, await parseJson(req, updateItemSchema)) };
});

export const DELETE = api<{ id: string }>(async ({ req, actor, params }) => {
  const { owner, newGuestToken } = resolveCartOwner(req, actor);
  if (newGuestToken) throw notFound("Cart item");
  return { cart: await removeCartItem(owner, params.id) };
});
