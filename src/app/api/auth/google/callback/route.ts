import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { setSessionCookie } from "@/lib/cookies";
import { completeGoogleOAuth, googleStateCookieName } from "@/features/auth/google";
import { CART_COOKIE, mergeGuestCart } from "@/features/cart/service";
import { clearCartCookie } from "@/lib/cookies";
import { AppError } from "@/lib/errors";

export const GET = api(async ({ req, ip }) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const err = url.searchParams.get("error");
  if (err) throw new AppError("VALIDATION_FAILED", "Google sign-in was cancelled or denied.");
  const expected = req.cookies.get(googleStateCookieName())?.value ?? "";
  const { user, session } = await completeGoogleOAuth(code, state, expected, { ip, userAgent: req.headers.get("user-agent") });
  const guest = req.cookies.get(CART_COOKIE)?.value;
  if (guest) await mergeGuestCart(guest, user.id);
  const dest = user.role === "ADMIN" ? "/admin" : user.role === "VENDOR" ? "/vendor" : "/account";
  const res = NextResponse.redirect(new URL(dest, req.url));
  setSessionCookie(res, session.token);
  res.cookies.set(googleStateCookieName(), "", { httpOnly: true, path: "/", maxAge: 0 });
  if (guest) clearCartCookie(res);
  return res;
});
