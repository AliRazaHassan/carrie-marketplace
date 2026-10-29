import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { resolveCartOwner } from "@/lib/cookies";
import { getCartView } from "@/features/cart/service";

export const GET = api(async ({ req, actor }) => {
  const { owner, newGuestToken } = resolveCartOwner(req, actor);
  return NextResponse.json({ cart: await getCartView(newGuestToken ? null : owner) });
});
