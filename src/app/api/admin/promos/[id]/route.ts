import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { promoSchema } from "@/features/content/promos";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const admin = requireAdmin(actor);
  const promo = await db.promoBlock.update({ where: { id: params.id }, data: await parseJson(req, promoSchema.partial()) });
  await audit(db, admin, "promo.update", "PromoBlock", promo.id);
  return { promo };
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  const admin = requireAdmin(actor);
  await db.promoBlock.delete({ where: { id: params.id } });
  await audit(db, admin, "promo.delete", "PromoBlock", params.id);
  return { ok: true };
});
