import { db } from "@/lib/db";
import type { Actor } from "./actor";
import { hashToken, randomToken } from "./tokens";

export const SESSION_COOKIE = "mp_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const TOUCH_INTERVAL_MS = 1000 * 60 * 60;

export async function createSession(userId: string, meta: { userAgent?: string | null; ip?: string | null } = {}) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const session = await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, userAgent: meta.userAgent?.slice(0, 300), ip: meta.ip ?? undefined },
  });
  return { token, session, expiresAt };
}

export async function resolveSession(token: string | undefined | null): Promise<Actor | null> {
  if (!token || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { vendor: { select: { id: true, status: true } } } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || session.user.status !== "ACTIVE") {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (Date.now() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) } })
      .catch(() => undefined);
  }
  const u = session.user;
  return {
    userId: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    emailVerified: !!u.emailVerifiedAt,
    vendorId: u.vendor?.id ?? null,
    vendorStatus: u.vendor?.status ?? null,
    sessionId: session.id,
  };
}

export async function destroySession(token: string | undefined | null) {
  if (!token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function destroyAllSessionsForUser(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}
