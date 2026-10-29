import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { categorySchema, deleteCategory, upsertCategory } from "@/features/catalog/categories";
import { setCategoryCommission } from "@/features/commissions/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const body = await parseJson(req, z.union([z.object({ commissionBps: z.number().int().min(0).max(10_000).nullable() }), categorySchema]));
  if ("commissionBps" in body) {
    await setCategoryCommission(actor, params.id, { rateBps: body.commissionBps });
    return { ok: true };
  }
  return { category: await upsertCategory(actor, params.id, body) };
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  await deleteCategory(actor, params.id);
  return { ok: true };
});
