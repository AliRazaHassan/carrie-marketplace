import { z } from "zod";

const imageUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (u) => u.startsWith("/uploads/") || u.startsWith("/demo/") || /^https:\/\//.test(u),
    "Images must be uploaded files, demo assets, or https URLs",
  );

export const variantInputSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Variant name is required").max(80),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-_.]{1,47}$/, "SKU may contain letters, numbers, dashes, dots and underscores (2–48 chars)"),
    options: z.record(z.string().trim().min(1).max(30), z.string().trim().min(1).max(40)).default({}),
    priceCents: z.number().int().min(50, "Price must be at least 0.50").max(10_000_000),
    salePriceCents: z.number().int().min(1).max(10_000_000).nullable().default(null),
    stock: z.number().int().min(0).max(1_000_000),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.salePriceCents === null || v.salePriceCents < v.priceCents, { message: "Sale price must be lower than the regular price", path: ["salePriceCents"] });

export const imageInputSchema = z.object({
  id: z.string().optional(),
  url: imageUrl,
  alt: z.string().trim().min(1, "Describe the image for accessibility").max(160),
  variantSku: z.string().trim().toUpperCase().max(48).nullable().optional(),
});

export const productInputSchema = z
  .object({
    seoTitle: z.string().trim().max(100).nullable().optional(),
    seoDescription: z.string().trim().max(180).nullable().optional(),
    seoNoIndex: z.boolean().optional(),
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
    description: z.string().trim().min(20, "Description must be at least 20 characters").max(8000),
    categoryId: z.string().min(1, "Choose a category"),
    tags: z.array(z.string().trim().toLowerCase().min(2).max(30)).max(15).default([]),
    shippingInfo: z.string().trim().max(1000).nullable().optional(),
    returnInfo: z.string().trim().max(1000).nullable().optional(),
    variants: z.array(variantInputSchema).min(1, "Add at least one variant").max(50),
    images: z.array(imageInputSchema).max(12).default([]),
  })
  .superRefine((p, ctx) => {
    const skus = new Set<string>();
    p.variants.forEach((v, i) => {
      if (skus.has(v.sku)) ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: "Duplicate SKU in this product" });
      skus.add(v.sku);
    });
    p.images.forEach((img, i) => {
      if (img.variantSku && !skus.has(img.variantSku)) ctx.addIssue({ code: "custom", path: ["images", i, "variantSku"], message: "Image references an unknown variant SKU" });
    });
  });

export type ProductInput = z.infer<typeof productInputSchema>;

export const productSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  vendor: z.string().trim().max(80).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  inStock: z
    .enum(["1", "true", "0", "false"])
    .optional()
    .transform((v) => v === "1" || v === "true"),
  sort: z.enum(["relevance", "newest", "price_asc", "price_desc", "rating"]).default("relevance"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(24),
});

export type ProductSearch = z.infer<typeof productSearchSchema>;

