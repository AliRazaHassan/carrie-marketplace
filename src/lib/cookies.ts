import type { NextRequest, NextResponse } from "next/server";
import { randomToken } from "@/lib/auth/tokens";
import { appUrl } from "@/lib/env";
import { SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/auth/sessions";
import type { Actor } from "@/lib/auth/actor";
import { CART_COOKIE, type CartOwner } from "@/features/cart/service";

const secure = () => process.env.NODE_ENV === "production" && appUrl().startsWith("https://");

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: SESSION_TTL_MS / 1000 });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: 0 });
}

/** Resolves who owns the cart; for new guests, mints a token the caller must persist via applyCartCookie. */
export function resolveCartOwner(req: NextRequest, actor: Actor | null): { owner: CartOwner; newGuestToken: string | null } {
  if (actor) return { owner: { userId: actor.userId }, newGuestToken: null };
  const existing = req.cookies.get(CART_COOKIE)?.value;
  if (existing && /^[A-Za-z0-9_-]{20,64}$/.test(existing)) return { owner: { guestToken: existing }, newGuestToken: null };
  const token = randomToken(24);
  return { owner: { guestToken: token }, newGuestToken: token };
}

export function applyCartCookie(res: NextResponse, token: string | null) {
  if (token) res.cookies.set(CART_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export function clearCartCookie(res: NextResponse) {
  res.cookies.set(CART_COOKIE, "", { path: "/", maxAge: 0 });
}
