import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { destroySession, SESSION_COOKIE } from "@/lib/auth/sessions";
import { appUrl } from "@/lib/env";

export const POST = api(async ({ req }) => {
  await destroySession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.redirect(new URL("/login", appUrl()), 303);
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
});
