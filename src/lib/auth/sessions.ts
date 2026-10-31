import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hashToken, randomToken } from "@/lib/auth/tokens";
import type { Actor } from "@/lib/auth/actor";

export const SESSION_COOKIE = "va_session";
const DAYS = 14;

export async function createSession(userId: string, meta: { ip?: string; userAgent?: string | null } = {}) {
  const token = randomToken(32);
  const row = await db.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + DAYS * 86_400_000),
      ip: meta.ip?.slice(0, 64),
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
    },
  });
  return { token, sessionId: row.id, expiresAt: row.expiresAt };
}

export async function resolveSession(token: string | undefined | null): Promise<Actor | null> {
  if (!token) return null;
  const row = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!row || row.expiresAt < new Date() || row.user.status !== "ACTIVE") return null;
  void db.session.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  return {
    userId: row.user.id,
    email: row.user.email,
    name: row.user.name,
    role: row.user.role,
    sessionId: row.id,
  };
}

export async function destroySession(token: string | undefined | null) {
  if (!token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export function sessionCookieOptions(expiresAt: Date) {
  const secure = env().NODE_ENV === "production" || (process.env.APP_URL ?? "").startsWith("https");
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    expires: expiresAt,
  };
}
