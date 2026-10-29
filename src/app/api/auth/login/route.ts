import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clearCartCookie, setSessionCookie } from "@/lib/cookies";
import { login, loginSchema } from "@/features/auth/service";
import { CART_COOKIE, mergeGuestCart } from "@/features/cart/service";

export const POST = api(async ({ req, ip }) => {
  await enforceRateLimit(`login:${ip}`, 30, 900, "Too many sign-in attempts. Please wait a few minutes.");
  const input = await parseJson(req, loginSchema);
  const { user, session } = await login(input, { ip, userAgent: req.headers.get("user-agent") });
  const guest = req.cookies.get(CART_COOKIE)?.value;
  if (guest) await mergeGuestCart(guest, user.id);
  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  setSessionCookie(res, session.token);
  if (guest) clearCartCookie(res);
  return res;
});
