import { NextResponse } from "next/server";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { appUrl } from "@/lib/env";
import { enforceRateLimit } from "@/lib/rate-limit";
import { setSessionCookie, clearCartCookie } from "@/lib/cookies";
import { completeFirebaseGoogleSignIn } from "@/features/auth/firebase";
import { mergeGuestCart, CART_COOKIE } from "@/features/cart/service";

const schema = z.object({ idToken: z.string().min(100).max(10_000) });

export const POST = api(async ({ req, ip }) => {
  // Require a browser-originated, same-site exchange to prevent login CSRF.
  if (req.headers.get("origin") !== new URL(appUrl()).origin) throw new AppError("FORBIDDEN", "Cross-site request blocked");
  await enforceRateLimit(`firebase-login:${ip}`, 30, 900, "Too many sign-in attempts. Please wait a few minutes.");
  const { idToken } = await parseJson(req, schema);
  const { user, session } = await completeFirebaseGoogleSignIn(idToken, { ip, userAgent: req.headers.get("user-agent") });
  const guest = req.cookies.get(CART_COOKIE)?.value;
  if (guest) await mergeGuestCart(guest, user.id);
  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  setSessionCookie(res, session.token);
  if (guest) clearCartCookie(res);
  res.headers.set("Cache-Control", "no-store");
  return res;
});
