import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { resolveSession, SESSION_COOKIE } from "@/lib/auth/sessions";
import type { Actor } from "@/lib/auth/actor";

export async function getActor(): Promise<Actor | null> {
  const jar = await cookies();
  return resolveSession(jar.get(SESSION_COOKIE)?.value);
}

export async function requirePageActor(next: string, ...roles: Role[]): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (roles.length && !roles.includes(actor.role)) redirect("/login?error=forbidden");
  return actor;
}
