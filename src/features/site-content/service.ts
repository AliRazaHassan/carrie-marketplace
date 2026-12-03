import { popupSchema } from "@/features/promotions/popup";
import { emailBrandingSchema } from "@/features/notifications/email-branding";
import { cache } from "react";
import { db, serializable } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import {
  appearanceSchema,
  navigationSchema,
  policySchema,
  pageSchema,
  redirectsSchema,
} from "./schemas";
import { POLICY_KINDS } from "@/lib/policies";
import {
  emailTemplateSchema,
  EMAIL_DEFAULTS,
} from "@/features/notifications/editable-templates";

const publishedDocument = cache((key: string) =>
  db.siteDocument.findUnique({
    where: { key },
    select: { publishedJson: true },
  }),
);

export async function publishedContent<T>(
  key: string,
  fallback: T,
): Promise<T> {
  const doc = await publishedDocument(key);
  return (doc?.publishedJson ?? fallback) as T;
}
export function contentSchema(key: string) {
  if (key === "popup") return popupSchema;
  if (key === "email-branding") return emailBrandingSchema;
  if (key === "redirects") return redirectsSchema;
  if (/^page\.[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) && key.length <= 65)
    return pageSchema;
  if (key === "appearance") return appearanceSchema;
  if (key === "navigation" || key === "footer") return navigationSchema;
  if (POLICY_KINDS.some((k) => key === `policy.${k}`)) return policySchema;
  if (key.startsWith("mail.") && Object.hasOwn(EMAIL_DEFAULTS, key.slice(5)))
    return emailTemplateSchema(key.slice(5));
  throw new AppError("NOT_FOUND", "Content editor not found");
}
export async function saveContent(
  actor: Actor | null,
  key: string,
  revision: number,
  action: "save" | "publish" | "restore",
  input: unknown,
) {
  const admin = requireAdmin(actor);
  const schema = contentSchema(key);
  return serializable(async (tx) => {
    const prior = await tx.siteDocument.findUnique({ where: { key } });
    if ((prior?.revision ?? 0) !== revision)
      throw new AppError(
        "CONFLICT",
        "This content changed in another tab. Reload before saving.",
      );
    const next = schema.parse(
      action === "restore" ? prior?.previousJson : input,
    ) as Prisma.InputJsonValue;
    const publishing = action !== "save";
    const row = await tx.siteDocument.upsert({
      where: { key },
      create: {
        key,
        draftJson: next,
        ...(publishing ? { publishedJson: next, publishedAt: new Date() } : {}),
        revision: 1,
      },
      update: {
        draftJson: next,
        revision: { increment: 1 },
        ...(publishing
          ? {
              previousJson: prior?.publishedJson ?? undefined,
              publishedJson: next,
              publishedAt: new Date(),
            }
          : {}),
      },
    });
    await audit(tx, admin, `content.${action}`, "SiteDocument", key, {
      revision: row.revision,
    });
    return { revision: row.revision, publishedAt: row.publishedAt };
  });
}
