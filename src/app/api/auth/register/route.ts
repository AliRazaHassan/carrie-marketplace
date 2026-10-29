import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { setSessionCookie, clearCartCookie } from "@/lib/cookies";
import { registerCustomer, registerSchema } from "@/features/auth/service";
import { mergeGuestCart, CART_COOKIE } from "@/features/cart/service";

export const POST = api(async ({ req, ip }) => {
  await enforceRateLimit(`register:${ip}`, 10, 3600, "Too many sign-ups from this network. Try again later.");
  const input = await parseJson(req, registerSchema);
  const { user, session } = await registerCustomer(input, { ip, userAgent: req.headers.get("user-agent") });
  const guest = req.cookies.get(CART_COOKIE)?.value;
  if (guest) await mergeGuestCart(guest, user.id);
  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, { status: 201 });
  setSessionCookie(res, session.token);
  if (guest) clearCartCookie(res);
  return res;
});
