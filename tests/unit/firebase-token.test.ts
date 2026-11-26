import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyFirebaseGoogleToken } from "@/lib/auth/firebase-token";

const now = Math.floor(Date.now() / 1000);
const project = "marketplace-test";
const identity = { localId: "firebase-uid", email: "customer@example.com", emailVerified: true, displayName: "Customer", providerUserInfo: [{ providerId: "google.com" }], validSince: "0" };
const base = { sub: identity.localId, aud: project, iss: `https://securetoken.google.com/${project}`, email: identity.email, email_verified: true, exp: now + 3600, iat: now, auth_time: now, firebase: { sign_in_provider: "google.com" } };
function token(over: Record<string, unknown> = {}) {
  return [Buffer.from(JSON.stringify({ alg: "RS256", kid: "test-key" })).toString("base64url"), Buffer.from(JSON.stringify({ ...base, ...over })).toString("base64url"), "signed-by-firebase"].join(".");
}
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv("FIREBASE_AUTH_ENABLED", "true");
  vi.stubEnv("FIREBASE_WEB_API_KEY", "public-web-key");
  vi.stubEnv("FIREBASE_AUTH_DOMAIN", `${project}.firebaseapp.com`);
  vi.stubEnv("FIREBASE_PROJECT_ID", project);
  vi.stubEnv("FIREBASE_APP_ID", "1:test:web:test");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset().mockResolvedValue(Response.json({ users: [identity] }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Firebase Google token verification", () => {
  it("accepts only after Firebase validates the token and returns the current account", async () => {
    const idToken = token();
    expect(await verifyFirebaseGoogleToken(idToken)).toEqual({ uid: identity.localId, email: identity.email, name: "Customer", projectId: project });
    expect(fetchMock).toHaveBeenCalledWith("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=public-web-key", expect.objectContaining({ method: "POST", cache: "no-store", body: JSON.stringify({ idToken }) }));
  });
  it("fails closed when Firebase sign-in is disabled", async () => {
    vi.stubEnv("FIREBASE_AUTH_ENABLED", "false");
    await expect(verifyFirebaseGoogleToken(token())).rejects.toMatchObject({ code: "INTEGRATION_UNAVAILABLE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects a forged or revoked token when Firebase rejects its signature or validity", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: { message: "INVALID_ID_TOKEN" } }, { status: 400 }));
    await expect(verifyFirebaseGoogleToken(token())).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it("handles Firebase network failure without exposing the submitted token", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network timeout"));
    await expect(verifyFirebaseGoogleToken(token())).rejects.toMatchObject({ code: "INTEGRATION_UNAVAILABLE" });
  });
  it.each([
    ["another project", { aud: "another-project" }],
    ["another issuer", { iss: "https://attacker.example" }],
    ["another user", { sub: "another-user" }],
    ["a changed email", { email: "someone-else@example.com" }],
    ["an unverified token email", { email_verified: false }],
    ["password sign-in", { firebase: { sign_in_provider: "password" } }],
    ["expired sign-in", { exp: now - 1 }],
    ["old authentication", { auth_time: now - 301 }],
    ["future token", { iat: now + 120 }],
    ["future authentication", { auth_time: now + 120 }],
  ])("rejects %s even with an account lookup response", async (_label, over) => {
    await expect(verifyFirebaseGoogleToken(token(over))).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it.each([
    { disabled: true },
    { emailVerified: false },
    { providerUserInfo: [{ providerId: "password" }] },
    { validSince: String(now + 1) },
  ])("rejects a disabled, unverified, unlinked or revoked current account", async (over) => {
    fetchMock.mockResolvedValueOnce(Response.json({ users: [{ ...identity, ...over }] }));
    await expect(verifyFirebaseGoogleToken(token())).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it("rejects malformed account data", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ users: [] }));
    await expect(verifyFirebaseGoogleToken(token())).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});
