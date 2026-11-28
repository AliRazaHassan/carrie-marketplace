import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, type Actor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { productMeta } from "@/lib/product-seo";
import { getSettings } from "@/features/settings/service";
export const productSeoSchema = z.object({ seoTitle: z.string().trim().max(100).nullable(), seoDescription: z.string().trim().max(180).nullable(), seoNoIndex: z.boolean() }).strict();
export async function updateProductSeo(actor: Actor | null, id: string, data: z.infer<typeof productSeoSchema>) {
  const admin = requireAdmin(actor); const parsed = productSeoSchema.parse(data);
  const p = await db.product.update({ where: { id }, data: { ...parsed, seoTitle: parsed.seoTitle || null, seoDescription: parsed.seoDescription || null } });
  await audit(db, admin, "product.seo_update", "Product", p.id, { fields: Object.keys(parsed) });
  return { id: p.id };
}
/** Fills only missing overrides; dynamic fallback already covers every current/future product. */
export async function fillMissingProductSeo(actor: Actor | null) {
  const admin = requireAdmin(actor); const settings = await getSettings();
  const products = await db.product.findMany({ where: { OR: [{ seoTitle: null }, { seoDescription: null }] }, take: 100, orderBy: { id: "asc" } });
  for (const p of products) {
    const m = productMeta(p, settings.marketplaceName);
    if (!p.seoTitle) await db.product.updateMany({ where: { id: p.id, seoTitle: null }, data: { seoTitle: m.title.slice(0, 100) } });
    if (!p.seoDescription) await db.product.updateMany({ where: { id: p.id, seoDescription: null }, data: { seoDescription: m.description } });
  }
  await audit(db, admin, "products.seo_fill", "Product", "batch", { processed: products.length });
  return { processed: products.length };
}
