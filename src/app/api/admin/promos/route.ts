import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { promoSchema } from "@/features/content/promos";

export const POST = api(async ({ req, actor }) => {
  const admin = requireAdmin(actor);
  const promo = await db.promoBlock.create({ data: await parseJson(req, promoSchema) });
  await audit(db, admin, "promo.create", "PromoBlock", promo.id);
  return { promo };
});
