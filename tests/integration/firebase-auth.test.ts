import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { completeFirebaseGoogleSignIn } from "@/features/auth/firebase";
import { verifyFirebaseGoogleToken } from "@/lib/auth/firebase-token";
import { makeUser, resetDb } from "../fixtures/factory";

vi.mock("@/lib/auth/firebase-token", () => ({ verifyFirebaseGoogleToken: vi.fn() }));
const identity = { uid: "google-customer", email: "google-customer@test.local", name: "Google Customer", projectId: "test-project" };
beforeEach(async () => { await resetDb(); vi.mocked(verifyFirebaseGoogleToken).mockResolvedValue(identity); });
afterEach(() => vi.clearAllMocks());

describe("Firebase customer signup and sessions", () => {
  it("creates a verified customer, links Firebase and queues one welcome email", async () => {
    const result = await completeFirebaseGoogleSignIn("verified-by-firebase");
    expect(result.user).toMatchObject({ role: "CUSTOMER", email: identity.email, passwordHash: null });
    expect(result.user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(result.session.token).toBeTruthy();
    expect(await db.oAuthAccount.count({ where: { userId: result.user.id } })).toBe(1);
    expect(await db.notification.count({ where: { userId: result.user.id, template: "user.registered" } })).toBe(1);
    const again = await completeFirebaseGoogleSignIn("verified-by-firebase");
    expect(again.user.id).toBe(result.user.id);
    expect(await db.user.count({ where: { email: identity.email } })).toBe(1);
    expect(await db.notification.count({ where: { userId: result.user.id, template: "user.registered" } })).toBe(1);
  });
  it("links an existing verified customer without creating a duplicate account", async () => {
    const user = await makeUser("CUSTOMER", { email: identity.email });
    await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    expect((await completeFirebaseGoogleSignIn("verified-by-firebase")).user.id).toBe(user.id);
    expect(await db.oAuthAccount.count()).toBe(1);
  });
  it("does not link an existing unverified email account", async () => {
    await makeUser("CUSTOMER", { email: identity.email });
    await expect(completeFirebaseGoogleSignIn("verified-by-firebase")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.oAuthAccount.count()).toBe(0);
    expect(await db.session.count()).toBe(0);
  });
  it.each(["ADMIN", "VENDOR"] as const)("cannot sign into or link an existing %s account", async (role) => {
    const user = await makeUser(role, { email: identity.email });
    await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    await expect(completeFirebaseGoogleSignIn("verified-by-firebase")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.oAuthAccount.count()).toBe(0);
    expect(await db.session.count()).toBe(0);
  });
  it("rejects a disabled marketplace customer", async () => {
    const result = await completeFirebaseGoogleSignIn("verified-by-firebase");
    await db.user.update({ where: { id: result.user.id }, data: { status: "DISABLED" } });
    await expect(completeFirebaseGoogleSignIn("verified-by-firebase")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.session.count()).toBe(1);
  });
  it("handles concurrent first sign-ins without duplicate customers or links", async () => {
    const results = await Promise.all([completeFirebaseGoogleSignIn("verified-by-firebase"), completeFirebaseGoogleSignIn("verified-by-firebase")]);
    expect(results[0].user.id).toBe(results[1].user.id);
    expect(await db.user.count({ where: { email: identity.email } })).toBe(1);
    expect(await db.oAuthAccount.count()).toBe(1);
    expect(await db.notification.count({ where: { template: "user.registered" } })).toBe(1);
  });
});
