import type { Role, VendorStatus } from "@prisma/client";
import { AppError, forbidden, unauthenticated } from "@/lib/errors";

export type Actor = {
  userId: string;
  email: string;
  name: string;
  role: Role;
  vendorId: string | null;
  vendorStatus: VendorStatus | null;
  sessionId?: string;
  emailVerified?: boolean;
};

export function requireActor(actor: Actor | null): Actor {
  if (!actor) throw unauthenticated();
  return actor;
}

export function requireRole(actor: Actor | null, ...roles: Role[]): Actor {
  const a = requireActor(actor);
  if (!roles.includes(a.role)) throw forbidden();
  return a;
}

export function requireAdmin(actor: Actor | null): Actor {
  return requireRole(actor, "ADMIN");
}

/** Vendor with an account that may operate their store (approved or active). */
export function requireOperatingVendor(actor: Actor | null): Actor & { vendorId: string } {
  const a = requireRole(actor, "VENDOR");
  if (!a.vendorId) throw forbidden("No vendor profile is linked to this account");
  if (a.emailVerified === false) throw forbidden("Verify your vendor email from your account before operating your store.");
  if (a.vendorStatus === "SUSPENDED") throw new AppError("FORBIDDEN", "Your store is suspended. Contact marketplace support.");
  if (a.vendorStatus !== "APPROVED" && a.vendorStatus !== "ACTIVE") {
    throw new AppError("FORBIDDEN", "Your vendor application has not been approved yet");
  }
  return a as Actor & { vendorId: string };
}

/** Any vendor account (including pending/suspended) — for viewing onboarding status. */
export function requireVendorAccount(actor: Actor | null): Actor & { vendorId: string } {
  const a = requireRole(actor, "VENDOR");
  if (!a.vendorId) throw forbidden("No vendor profile is linked to this account");
  return a as Actor & { vendorId: string };
}
