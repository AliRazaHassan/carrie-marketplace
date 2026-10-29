import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/sessions";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { enqueue, appUrl } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";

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
  if (!(await verifyPassword(data.currentPassword, user.passwordHash))) throw new AppError("VALIDATION_FAILED", "Current password is incorrect");
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(data.newPassword) } }),
    db.session.deleteMany({ where: { userId, NOT: keepSessionId ? { id: keepSessionId } : undefined } }),
  ]);
  await audit(db, { userId, role: user.role }, "user.password_changed", "User", userId);
}
