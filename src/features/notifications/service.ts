import { presentEmail } from "./email-presentation";
import { renderEditableEmail, emailTemplateSchema } from "./editable-templates";
import type { Prisma } from "@prisma/client";
import { db, type DbClient } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getConfiguredEmailProvider } from "@/lib/email";
import { appUrl as baseUrl } from "@/lib/env";
import { TEMPLATES, type TemplateName } from "./templates";

const MAX_ATTEMPTS = 6;

export function appUrl(path = "/"): string {
  return new URL(path, baseUrl()).toString();
}

/**
 * Queues a notification inside the caller's transaction (outbox pattern), so
 * notifications are never lost when the business change commits and never sent
 * when it rolls back. dedupeKey makes enqueueing idempotent.
 */
export async function enqueue(
  client: DbClient,
  n: {
    userId?: string | null;
    toEmail: string;
    template: TemplateName;
    data: Record<string, string | number | null | undefined>;
    dedupeKey: string;
  },
) {
  const doc = await client.siteDocument.findUnique({
    where: { key: `mail.${n.template}` },
  });
  const parsed = emailTemplateSchema(n.template).safeParse(doc?.publishedJson);
  const { subject, body } = parsed.success
    ? renderEditableEmail(parsed.data, n.data)
    : TEMPLATES[n.template](n.data);
  await client.notification.createMany({
    data: [
      {
        userId: n.userId ?? null,
        toEmail: n.toEmail,
        template: n.template,
        subject: Array.from(subject).slice(0, 190).join(""),
        body,
        payload: n.data as Prisma.InputJsonValue,
        dedupeKey: n.dedupeKey,
      },
    ],
    skipDuplicates: true,
  });
}

export async function notifyAdmins(
  client: DbClient,
  template: TemplateName,
  data: Record<string, string | number | null | undefined>,
  dedupeBase: string,
) {
  const admins = await client.user.findMany({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true, email: true },
  });
  for (const a of admins)
    await enqueue(client, {
      userId: a.id,
      toEmail: a.email,
      template,
      data,
      dedupeKey: `${dedupeBase}:${a.id}`,
    });
}

/** Delivers due notifications with exponential backoff. Safe to run concurrently (row claim via SKIP LOCKED). */
export async function deliverPending(
  limit = 25,
  excludeTestRecipients = false,
): Promise<{
  sent: number;
  failed: number;
  deferred: number;
  provider: string;
  configured: boolean;
}> {
  const provider = await getConfiguredEmailProvider();
  if (!provider.configured) {
    const deferred = await db.notification.count({
      where: { status: "PENDING" },
    });
    if (deferred > 0)
      logger.warn("notifications_deferred_no_email_provider", {
        deferred,
        provider: provider.name,
      });
    return {
      sent: 0,
      failed: 0,
      deferred,
      provider: provider.name,
      configured: false,
    };
  }
  // Claim due rows: lock with SKIP LOCKED, then bump nextAttemptAt so concurrent workers skip them.
  const due = await db.$transaction(async (tx) => {
    const claimed = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM Notification
      WHERE status = 'PENDING' AND nextAttemptAt <= NOW(3)
        AND (${excludeTestRecipients} = false OR (
          toEmail NOT LIKE '%@example.com' AND toEmail NOT LIKE '%.example.com'
          AND toEmail NOT LIKE '%@example.net' AND toEmail NOT LIKE '%.example.net'
          AND toEmail NOT LIKE '%@example.org' AND toEmail NOT LIKE '%.example.org'
          AND toEmail NOT LIKE '%.test' AND toEmail NOT LIKE '%.local'
        ))
      ORDER BY createdAt
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED`;
    for (const row of claimed) {
      await tx.$executeRaw`
        UPDATE Notification
        SET nextAttemptAt = DATE_ADD(NOW(3), INTERVAL 5 MINUTE)
        WHERE id = ${row.id}`;
    }
    return claimed;
  });
  let sent = 0;
  let failed = 0;
  for (const { id } of due) {
    const n = await db.notification.findUniqueOrThrow({ where: { id } });
    try {
      const presentation = await presentEmail({ subject: n.subject, text: n.body, template: n.template as TemplateName, data: n.payload as Record<string, string | number | null | undefined> });
      await provider.send({
        ...presentation,
        to: n.toEmail,
        subject: n.subject,
        idempotencyKey: n.dedupeKey,
      });
      await db.notification.update({
        where: { id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      });
      sent++;
    } catch (err) {
      const attempts = n.attempts + 1;
      const message =
        err instanceof Error ? err.message.slice(0, 500) : "send failed";
      await db.notification.update({
        where: { id },
        data: {
          attempts,
          lastError: message,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(
            Date.now() + Math.min(2 ** attempts, 360) * 60_000,
          ),
        },
      });
      logger.warn("notification_send_failed", { id, attempts, message });
      failed++;
    }
  }
  return {
    sent,
    failed,
    deferred: 0,
    provider: provider.name,
    configured: true,
  };
}
