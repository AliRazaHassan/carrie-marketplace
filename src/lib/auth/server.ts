import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@prisma/client";
import type { Actor } from "./actor";
import { resolveSession, SESSION_COOKIE } from "./sessions";

/** Current actor for server components (memoized per request). */
export const getActor = cache(async (): Promise<Actor | null> => {
  const store = await cookies();
  return resolveSession(store.get(SESSION_COOKIE)?.value);
});

export async function requirePageActor(next: string, ...roles: Role[]): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (roles.length && !roles.includes(actor.role)) redirect("/forbidden");
  return actor;
}

/** Vendor pages that need an approved/active store; others are sent to the status page. */
export async function requireOperatingVendorPage(next: string): Promise<Actor & { vendorId: string }> {
  const actor = await requirePageActor(next, "VENDOR");
  if (actor.emailVerified === false) redirect("/account");
  if (!actor.vendorId || (actor.vendorStatus !== "APPROVED" && actor.vendorStatus !== "ACTIVE")) redirect("/vendor");
  return actor as Actor & { vendorId: string };
}
