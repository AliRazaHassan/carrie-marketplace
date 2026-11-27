import { z } from "zod";
import { AppError } from "@/lib/errors";
import { getFirebaseWebConfig } from "@/lib/firebase-config";

const accountSchema = z.object({
  localId: z.string().min(1).max(128),
  email: z.string().email().max(254),
  emailVerified: z.boolean(),
  displayName: z.string().optional(),
  disabled: z.boolean().optional(),
  validSince: z.string().optional(),
  providerUserInfo: z.array(z.object({ providerId: z.string() })),
});
const claimsSchema = z.object({
  sub: z.string().min(1).max(128),
  aud: z.string(),
  iss: z.string(),
  email: z.string().email(),
  email_verified: z.literal(true),
  exp: z.number().int(),
  iat: z.number().int(),
  auth_time: z.number().int(),
  firebase: z.object({ sign_in_provider: z.literal("google.com") }),
});

export type FirebaseGoogleIdentity = { uid: string; email: string; name: string; projectId: string };

/**
 * Firebase's authenticated accounts:lookup endpoint validates the ID token.
 * Claims are inspected ONLY after Firebase accepts it. This also checks current
 * account disablement/revocation without storing a privileged service-account key.
 */
export async function verifyFirebaseGoogleToken(idToken: string): Promise<FirebaseGoogleIdentity> {
  const config = getFirebaseWebConfig();
  if (!config) throw new AppError("INTEGRATION_UNAVAILABLE", "Google sign-in is not configured");
  const invalid = () => new AppError("UNAUTHENTICATED", "Google sign-in could not be verified. Please sign in again.");
  if (idToken.length > 10_000 || idToken.split(".").length !== 3) throw invalid();

  let response: Response;
  try {
    response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AppError("INTEGRATION_UNAVAILABLE", "Google sign-in is temporarily unavailable. Please try again.");
  }
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) throw invalid();
    throw new AppError("INTEGRATION_UNAVAILABLE", "Google sign-in is temporarily unavailable. Please try again.");
  }

  const account = z.object({ users: z.array(accountSchema).length(1) }).safeParse(await response.json().catch(() => null));
  if (!account.success) throw invalid();
  const user = account.data.users[0];
  let claims;
  try {
    const parts = idToken.split(".");
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) throw invalid();
    claims = claimsSchema.parse(JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")));
  } catch {
    throw invalid();
  }
  const now = Math.floor(Date.now() / 1000);
  const email = user.email.trim().toLowerCase();
  if (
    user.disabled || !user.emailVerified || !user.providerUserInfo.some((p) => p.providerId === "google.com") ||
    claims.aud !== config.projectId || claims.iss !== `https://securetoken.google.com/${config.projectId}` ||
    claims.sub !== user.localId || claims.email.trim().toLowerCase() !== email ||
    claims.exp <= now || claims.iat > now + 60 || claims.auth_time > now + 60 ||
    claims.auth_time < now - 300 || claims.auth_time > claims.iat + 60 ||
    (user.validSince !== undefined && (!Number.isFinite(Number(user.validSince)) || claims.auth_time < Number(user.validSince)))
  ) throw invalid();

  return { uid: user.localId, email, name: user.displayName?.trim().slice(0, 80) || email.split("@")[0], projectId: config.projectId };
}
