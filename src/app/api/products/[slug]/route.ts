import { api } from "@/lib/http";
import { notFound } from "@/lib/errors";
import { getPublicProduct } from "@/features/catalog/service";

export const GET = api<{ slug: string }>(async ({ params }) => {
  const p = await getPublicProduct(params.slug);
  if (!p) throw notFound("Product");
  return {
    product: {
      slug: p.slug,
      title: p.title,
      description: p.description,
      vendor: { name: p.vendor.name, slug: p.vendor.slug },
      category: p.category,
      images: p.images.map((i) => ({ url: i.url, alt: i.alt, variantId: i.variantId })),
      variants: p.variants.map((v) => ({ id: v.id, name: v.name, sku: v.sku, options: v.options, priceCents: v.priceCents, salePriceCents: v.salePriceCents, inStock: v.stock > 0, stock: Math.min(v.stock, 20) })),
    },
  };
});
