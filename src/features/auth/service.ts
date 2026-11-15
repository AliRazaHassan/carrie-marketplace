import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/sessions";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { enqueue, appUrl } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";
import { queueEmailVerification } from "./email-verification";

const RESET_TTL_MINUTES = 30;

function hashResetToken(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password is too long")
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Password must include letters and numbers");

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});

const LOCK_THRESHOLD = 8;
const LOCK_MINUTES = 15;

export async function registerCustomer(input: z.infer<typeof registerSchema>, meta: { ip?: string; userAgent?: string | null } = {}) {
  const data = registerSchema.parse(input);
  const passwordHash = await hashPassword(data.password);
  const settings = await getSettings();
  try {
    const user = await db.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { email: data.email, name: data.name, passwordHash, role: "CUSTOMER" } });
      await enqueue(tx, {
        userId: u.id,
        toEmail: u.email,
        template: "user.registered",
        data: { name: u.name, marketplace: settings.marketplaceName, url: appUrl("/account") },
        dedupeKey: `user.registered:${u.id}`,
      });
      await queueEmailVerification(tx, u, settings.marketplaceName);
      await audit(tx, { userId: u.id, role: u.role }, "user.register", "User", u.id, {}, meta.ip);
      return u;
    });
    const session = await createSession(user.id, meta);
    return { user, session };
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "An account with this email already exists. Try signing in.");
    throw err;
  }
}

export async function login(input: z.infer<typeof loginSchema>, meta: { ip?: string; userAgent?: string | null } = {}) {
  const data = loginSchema.parse(input);
  const user = await db.user.findUnique({ where: { email: data.email } });
  const generic = new AppError("UNAUTHENTICATED", "Incorrect email or password");
  if (!user) {
    await verifyAgainstDummy(data.password);
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw new AppError("RATE_LIMITED", "Too many failed attempts. Try again in a few minutes.");
  }
  if (!user.passwordHash) {
    await verifyAgainstDummy(data.password);
    throw new AppError("UNAUTHENTICATED", "This account uses Google Sign-In. Continue with Google, or set a password from account recovery once available.");
  }
  const ok = await verifyPassword(data.password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLoginCount + 1;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: failed >= LOCK_THRESHOLD ? 0 : failed,
        lockedUntil: failed >= LOCK_THRESHOLD ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      },
    });
    if (failed >= LOCK_THRESHOLD) await audit(db, null, "user.locked", "User", user.id, { reason: "failed_logins" }, meta.ip);
    throw generic;
  }
  if (user.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account is disabled. Contact support.");
  await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } });
  const session = await createSession(user.id, meta);
  return { user, session };
}

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(30).nullable().optional(),
});

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });

export async function changePassword(userId: string, input: z.infer<typeof changePasswordSchema>, keepSessionId?: string) {
  const data = changePasswordSchema.parse(input);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.passwordHash) throw new AppError("VALIDATION_FAILED", "This account has no password yet. Use forgot password after linking email sign-in.");
  if (!(await verifyPassword(data.currentPassword, user.passwordHash))) throw new AppError("VALIDATION_FAILED", "Current password is incorrect");
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(data.newPassword) } }),
    db.session.deleteMany({ where: { userId, NOT: keepSessionId ? { id: keepSessionId } : undefined } }),
  ]);
  await audit(db, { userId, role: user.role }, "user.password_changed", "User", userId);
}

export const forgotPasswordSchema = z.object({ email: emailSchema });

/**
 * Always returns the same generic result to avoid account enumeration.
 * When the account exists and is active, queues a single-use reset email.
 */
export async function requestPasswordReset(input: z.infer<typeof forgotPasswordSchema>, meta: { ip?: string } = {}) {
  const data = forgotPasswordSchema.parse(input);
  const generic = { ok: true as const, message: "If an account exists for that email, we sent password reset instructions." };
  const user = await db.user.findUnique({ where: { email: data.email } });
  if (!user || user.status !== "ACTIVE") {
    await verifyAgainstDummy("timing-protection");
    return generic;
  }

  const raw = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(raw);
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000);
  const settings = await getSettings();

  await db.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt, requestIp: meta.ip?.slice(0, 64) ?? null },
    });
    await enqueue(tx, {
      userId: user.id,
      toEmail: user.email,
      template: "user.password_reset",
      data: {
        name: user.name,
        marketplace: settings.marketplaceName,
        expiresMinutes: RESET_TTL_MINUTES,
        url: appUrl(`/reset-password?token=${raw}`),
      },
      dedupeKey: `user.password_reset:${user.id}:${tokenHash.slice(0, 12)}`,
    });
    await audit(tx, null, "user.password_reset_requested", "User", user.id, {}, meta.ip);
  });

  return generic;
}

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export async function resetPasswordWithToken(input: z.infer<typeof resetPasswordSchema>, meta: { ip?: string } = {}) {
  const data = resetPasswordSchema.parse(input);
  const tokenHash = hashResetToken(data.token);
  const row = await db.passwordResetToken.findUnique({ where: { tokenHash }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
    throw new AppError("VALIDATION_FAILED", "This reset link is invalid or has expired. Request a new one.");
  }
  if (row.user.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account is disabled. Contact support.");

  const passwordHash = await hashPassword(data.password);
  await db.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new AppError("CONFLICT", "This reset link was already used. Request a new one.");
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null, emailVerifiedAt: row.user.emailVerifiedAt ?? new Date() } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, usedAt: null, NOT: { id: row.id } },
      data: { usedAt: new Date() },
    });
    await audit(tx, { userId: row.userId, role: row.user.role }, "user.password_reset_completed", "User", row.userId, {}, meta.ip);
  });

  return { ok: true as const };
}
