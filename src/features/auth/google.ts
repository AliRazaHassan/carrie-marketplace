import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth/sessions";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { assertGoogleOAuthReady } from "@/features/integrations/service";
import { enqueue, appUrl } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";

const STATE_COOKIE = "mp_oauth_google";

export function googleStateCookieName() {
  return STATE_COOKIE;
}

export async function beginGoogleOAuth() {
  const { clientId, redirectUri } = await assertGoogleOAuthReady();
  const state = randomBytes(24).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  return { url: url.toString(), state };
}

type GoogleTokenResponse = { access_token: string; id_token?: string; token_type: string };
type GoogleUserInfo = { id: string; email: string; verified_email: boolean; name: string; picture?: string };

export async function completeGoogleOAuth(code: string, state: string, expectedState: string, meta: { ip?: string; userAgent?: string | null } = {}) {
  if (!state || !expectedState || state !== expectedState) throw new AppError("VALIDATION_FAILED", "Invalid OAuth state. Try again.");
  const { clientId, clientSecret, redirectUri } = await assertGoogleOAuthReady();

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new AppError("INTEGRATION_UNAVAILABLE", "Google authentication failed. Try again.");
  const tokens = (await tokenRes.json()) as GoogleTokenResponse;
  if (!tokens.access_token) throw new AppError("INTEGRATION_UNAVAILABLE", "Google authentication failed. Try again.");

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) throw new AppError("INTEGRATION_UNAVAILABLE", "Could not load your Google profile.");
  const profile = (await profileRes.json()) as GoogleUserInfo;
  if (!profile.email || !profile.verified_email) throw new AppError("FORBIDDEN", "Google email must be verified to continue.");

  const email = profile.email.trim().toLowerCase();
  const existingOauth = await db.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider: "google", providerAccountId: profile.id } },
    include: { user: true },
  });

  let user = existingOauth?.user ?? null;
  if (!user) {
    const byEmail = await db.user.findUnique({ where: { email } });
    if (byEmail) {
      if (byEmail.role === "CUSTOMER" && !byEmail.emailVerifiedAt) {
        throw new AppError("FORBIDDEN", "Verify your existing account email or use password recovery before connecting Google.");
      }
      // Link Google to the existing verified email account.
      await db.oAuthAccount.create({
        data: { userId: byEmail.id, provider: "google", providerAccountId: profile.id, email },
      });
      user = byEmail;
      await audit(db, { userId: byEmail.id, role: byEmail.role }, "user.oauth_linked", "User", byEmail.id, { provider: "google" }, meta.ip);
    } else {
      const settings = await getSettings();
      user = await db.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            email,
            name: profile.name?.trim() || email.split("@")[0],
            passwordHash: null,
            emailVerifiedAt: new Date(),
            role: "CUSTOMER",
          },
        });
        await tx.oAuthAccount.create({
          data: { userId: u.id, provider: "google", providerAccountId: profile.id, email },
        });
        await enqueue(tx, {
          userId: u.id,
          toEmail: u.email,
          template: "user.registered",
          data: { name: u.name, marketplace: settings.marketplaceName, url: appUrl("/account") },
          dedupeKey: `user.registered:${u.id}`,
        });
        await audit(tx, { userId: u.id, role: u.role }, "user.register_oauth", "User", u.id, { provider: "google" }, meta.ip);
        return u;
      });
    }
  }

  if (user.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account is disabled. Contact support.");
  // Never elevate role based on Google alone.
  if (user.role !== "CUSTOMER" && user.role !== "VENDOR" && user.role !== "ADMIN") {
    throw new AppError("FORBIDDEN", "Unsupported account role");
  }
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null } });
  const session = await createSession(user.id, meta);
  return { user, session };
}

export function hashOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}
