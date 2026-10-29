import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireOperatingVendor } from "@/lib/auth/actor";
import { createProduct } from "@/features/catalog/service";
import { productInputSchema } from "@/features/catalog/schemas";

export const GET = api(async ({ actor }) => {
  const v = requireOperatingVendor(actor);
  const products = await db.product.findMany({ where: { vendorId: v.vendorId }, orderBy: { updatedAt: "desc" }, include: { variants: { select: { id: true, sku: true, stock: true, priceCents: true } } } });
  return { products };
});

export const POST = api(async ({ req, actor }) => {
  const product = await createProduct(actor, await parseJson(req, productInputSchema));
  return { product: { id: product!.id, slug: product!.slug, status: product!.status } };
});
