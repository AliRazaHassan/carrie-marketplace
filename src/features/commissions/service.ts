import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";

export const rateSchema = z.object({ rateBps: z.number().int().min(0).max(10_000).nullable(), note: z.string().trim().max(200).optional() });

/** Rate changes apply to future orders only; existing order items keep their commission snapshot. */
export async function setDefaultCommission(actor: Actor | null, rateBps: number) {
  const admin = requireAdmin(actor);
  const rate = z.number().int().min(0).max(10_000).parse(rateBps);
  await db.$transaction(async (tx) => {
    await tx.commissionRule.updateMany({ where: { scope: "DEFAULT", isActive: true }, data: { isActive: false } });
    await tx.commissionRule.create({ data: { scope: "DEFAULT", rateBps: rate } });
    await audit(tx, admin, "commission.default", "CommissionRule", "DEFAULT", { rateBps: rate });
  });
}

export async function setCategoryCommission(actor: Actor | null, categoryId: string, input: z.infer<typeof rateSchema>) {
  const admin = requireAdmin(actor);
  const { rateBps, note } = rateSchema.parse(input);
  await db.$transaction(async (tx) => {
    if (!(await tx.category.findUnique({ where: { id: categoryId } }))) throw notFound("Category");
    await tx.commissionRule.updateMany({ where: { scope: "CATEGORY", categoryId, isActive: true }, data: { isActive: false } });
    if (rateBps !== null) await tx.commissionRule.create({ data: { scope: "CATEGORY", categoryId, rateBps, note } });
    await audit(tx, admin, "commission.category", "Category", categoryId, { rateBps });
  });
}
