import type { Prisma } from "@prisma/client";
import type { DbClient } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";

export async function audit(
  client: DbClient,
  actor: Actor | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Prisma.InputJsonValue = {},
  ip?: string,
) {
  await client.auditLog.create({
    data: {
      actorId: actor?.userId,
      actorRole: actor?.role,
      action,
      entityType,
      entityId,
      metadata,
      ip,
    },
  });
}
