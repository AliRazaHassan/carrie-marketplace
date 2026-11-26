import { db, isUniqueViolation } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/auth/sessions";
import { verifyFirebaseGoogleToken } from "@/lib/auth/firebase-token";
import { enqueue, appUrl } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";

export async function completeFirebaseGoogleSignIn(idToken: string, meta: { ip?: string; userAgent?: string | null } = {}) {
  const identity = await verifyFirebaseGoogleToken(idToken);
  // Firebase UIDs are scoped to a project. A future project change cannot collide.
  const provider = `firebase_google:${identity.projectId}`;
  const settings = await getSettings();
  const connect = () => db.$transaction(async (tx) => {
    const linked = await tx.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId: identity.uid } },
      include: { user: true },
    });
    let user = linked?.user ?? await tx.user.findUnique({ where: { email: identity.email } });
    if (user) {
      if (user.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account is disabled. Contact support.");
      // This customer login never links to or signs into privileged staff accounts.
      if (user.role !== "CUSTOMER") throw new AppError("FORBIDDEN", "Shop owners and administrators must use their existing sign-in method.");
      if (user.email !== identity.email) throw new AppError("FORBIDDEN", "Your Google email has changed. Contact support before reconnecting.");
      if (!user.emailVerifiedAt) throw new AppError("FORBIDDEN", "Verify your existing account email or use password recovery before connecting Google.");
      if (!linked) {
        await tx.oAuthAccount.create({ data: { userId: user.id, provider, providerAccountId: identity.uid, email: identity.email } });
        await audit(tx, { userId: user.id, role: user.role }, "user.oauth_linked", "User", user.id, { provider: "firebase_google" }, meta.ip);
      }
    } else {
      user = await tx.user.create({ data: { email: identity.email, name: identity.name, passwordHash: null, emailVerifiedAt: new Date(), role: "CUSTOMER" } });
      await tx.oAuthAccount.create({ data: { userId: user.id, provider, providerAccountId: identity.uid, email: identity.email } });
      await enqueue(tx, { userId: user.id, toEmail: user.email, template: "user.registered", data: { name: user.name, marketplace: settings.marketplaceName, url: appUrl("/account") }, dedupeKey: `user.registered:${user.id}` });
      await audit(tx, { userId: user.id, role: user.role }, "user.register_oauth", "User", user.id, { provider: "firebase_google" }, meta.ip);
    }
    return tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null } });
  });

  // Concurrent first sign-ins can race on email/provider uniqueness; retry once.
  let user;
  try { user = await connect(); } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    user = await connect();
  }
  return { user, session: await createSession(user.id, meta) };
}
