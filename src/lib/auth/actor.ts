import type { Role } from "@prisma/client";
import { AppError, forbidden, unauthenticated } from "@/lib/errors";

export type Actor = {
  userId: string;
  email: string;
  name: string;
  role: Role;
  sessionId?: string;
};

export function requireActor(actor: Actor | null): Actor {
  if (!actor) throw unauthenticated();
  return actor;
}

export function requireAdmin(actor: Actor | null): Actor {
  const a = requireActor(actor);
  if (a.role !== "ADMIN") throw forbidden();
  return a;
}

/** Standalone app has no vendor accounts — keep a stub for adapted referral code. */
export function requireVendorAccount(_actor: Actor | null): never {
  throw new AppError("FORBIDDEN", "Vendor accounts live in Carrie marketplace; use admin referral links here");
}
