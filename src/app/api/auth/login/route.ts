import { NextResponse } from "next/server";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth/sessions";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";

export const POST = api(async ({ req, ip }) => {
  const rl = await rateLimit(`login:${ip}`, 30, 900);
  if (!rl.allowed) throw new AppError("RATE_LIMITED", "Too many sign-in attempts");
  const body = await parseJson(req, z.object({ email: z.string().email().max(200), password: z.string().min(1) }));
  const email = body.email.toLowerCase();
  // The IP comes from a client-suppliable header, so also cap attempts per account.
  const byAccount = await rateLimit(`login-account:${email}`, 20, 900);
  if (!byAccount.allowed) throw new AppError("RATE_LIMITED", "Too many sign-in attempts");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE" || !(await verifyPassword(body.password, user.passwordHash))) {
    throw new AppError("UNAUTHENTICATED", "Invalid email or password");
  }
  const session = await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") });
  const res = NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  res.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return res;
});
