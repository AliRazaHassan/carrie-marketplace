import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { hashToken, randomToken } from "@/lib/auth/tokens";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { appUrl, enqueue } from "@/features/notifications/service";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export const verificationSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

type VerificationUser = { id: string; name: string; email: string };

export async function queueEmailVerification(tx: Tx, user: VerificationUser, marketplace: string) {
  const token = randomToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await tx.emailVerificationToken.create({ data: { userId: user.id, tokenHash, expiresAt } });
  await enqueue(tx, {
    toEmail: user.email,
    template: "user.verify_email",
    data: { name: user.name, marketplace, url: appUrl(`/verify-email#${token}`) },
    dedupeKey: `user.verify_email:${user.id}:${tokenHash}`,
  });
}

export async function verifyCustomerEmail(token: string) {
  const { token: raw } = verificationSchema.parse({ token });
  const invalid = new AppError("VALIDATION_FAILED", "This link is invalid or has expired. Request a new link from your account.");
  await db.$transaction(async (tx) => {
    const row = await tx.emailVerificationToken.findUnique({ where: { tokenHash: hashToken(raw) } });
    const now = new Date();
    if (!row || row.expiresAt <= now) throw invalid;

    const verified = await tx.user.updateMany({
      where: { id: row.userId, role: "CUSTOMER", status: "ACTIVE", emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    if (verified.count !== 1) throw invalid;

    await tx.emailVerificationToken.deleteMany({ where: { userId: row.userId } });
    await audit(tx, { userId: row.userId, role: "CUSTOMER" }, "user.email_verified", "User", row.userId);
  });
}

export async function requireVerifiedCustomerEmail(userId: string) {
  const customer = await db.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } });
  if (!customer?.emailVerifiedAt) throw new AppError("FORBIDDEN", "Verify your email from your account before checking out.");
}
