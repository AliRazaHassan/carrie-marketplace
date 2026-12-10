import { beforeEach, describe, expect, it } from "vitest";
import { registerCustomer } from "@/features/auth/service";
import { verifyVendorEmail } from "@/features/auth/email-verification";
import { applyAsVendor } from "@/features/vendors/service";
import { hashToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { actorOf, resetDb } from "../fixtures/factory";

describe("vendor-only email verification", () => {
  beforeEach(resetDb);

  async function signUp() {
    const { user } = await registerCustomer({ name: "Test Customer", email: "verify@test.local", password: "test-password-123" });
    expect(await db.notification.count({ where: { toEmail: user.email, template: "user.verify_email" } })).toBe(0);
    await applyAsVendor(actorOf(user), { storeName: "Verification Shop", businessName: "Verification Shop", businessType: "individual", country: "US", supportEmail: user.email, productCategories: ["Fitness"], productSummary: "Quality fitness supplies shipped by this verification test shop.", agreeToTerms: true });
    const email = await db.notification.findFirstOrThrow({ where: { toEmail: user.email, template: "user.verify_email" } });
    const { url } = email.payload as { url: string };
    const token = new URL(url).hash.slice(1);
    const saved = await db.emailVerificationToken.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } });
    return { user, token, saved };
  }

  it("queues a hashed token and verifies an address exactly once even with concurrent submissions", async () => {
    const { user, token, saved } = await signUp();
    expect(user.emailVerifiedAt).toBeNull();
    expect(saved.tokenHash).not.toEqual(token);
    const submissions = await Promise.allSettled([verifyVendorEmail(token), verifyVendorEmail(token)]);
    expect(submissions.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const verified = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(verified.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(verifyVendorEmail(token)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("rejects an expired token without verifying the address", async () => {
    const { user, token, saved } = await signUp();
    await db.emailVerificationToken.update({ where: { id: saved.id }, data: { expiresAt: new Date(0) } });
    await expect(verifyVendorEmail(token)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const unchanged = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(unchanged.emailVerifiedAt).toBeNull();
  });
});
