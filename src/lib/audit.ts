import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/auth/actor";
import { db, type DbClient } from "@/lib/db";

export async function audit(
  client: DbClient,
  actor: Pick<Actor, "userId" | "role"> | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Prisma.InputJsonValue = {},
  ip?: string | null,
) {
  await client.auditLog.create({
    data: { actorId: actor?.userId ?? null, actorRole: actor?.role ?? "SYSTEM", action, entityType, entityId, metadata, ip: ip ?? null },
  });
}

export function auditSystem(action: string, entityType: string, entityId: string, metadata: Prisma.InputJsonValue = {}) {
  return audit(db, null, action, entityType, entityId, metadata);
}
