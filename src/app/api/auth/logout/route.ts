import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { destroySession, SESSION_COOKIE } from "@/lib/auth/sessions";
import { clearSessionCookie } from "@/lib/cookies";

export const POST = api(async ({ req }) => {
  await destroySession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
});
