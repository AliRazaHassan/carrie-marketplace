import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { beginGoogleOAuth, googleStateCookieName } from "@/features/auth/google";

export const GET = api(async () => {
  const { url, state } = await beginGoogleOAuth();
  const res = NextResponse.redirect(url);
  res.cookies.set(googleStateCookieName(), state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
});
