import { Prisma, type ProductStatus } from "@prisma/client";
import { z } from "zod";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin, requireOperatingVendor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { uniqueSlug } from "@/lib/slug";
import { getSettings } from "@/features/settings/service";
import { productInputSchema, type ProductInput } from "./schemas";

async function loadOwnedProduct(tx: Tx | typeof db, vendorId: string, productId: string) {
  const product = await tx.product.findUnique({ where: { id: productId }, include: { variants: true, images: true } });
  // Same 404 for missing and foreign products so IDs cannot be probed.
  if (!product || product.vendorId !== vendorId) throw notFound("Product");
  return product;
}

function assertOwnImageUrls(vendorId: string, urls: string[]) {
  for (const url of urls) {
    if (url.startsWith("/uploads/") && !url.startsWith(`/uploads/vendors/${vendorId}/`) && !url.startsWith("/uploads/seed/")) {
      throw new AppError("FORBIDDEN", "Images must be uploaded by your own store");
    }
  }
}

async function assertCategory(tx: Tx, categoryId: string) {
  const cat = await tx.category.findUnique({ where: { id: categoryId } });
  if (!cat || !cat.isActive) throw new AppError("VALIDATION_FAILED", "Choose an active category");
}

async function recordStock(tx: Tx, variantId: string, delta: number, stockAfter: number, reason: "INITIAL" | "ADJUSTMENT", actorId: string, note?: string) {
  if (delta === 0 && reason !== "INITIAL") return;
  await tx.inventoryMovement.create({ data: { variantId, delta, stockAfter, reason, actorId, note, referenceType: "Product" } });
}

function translateSkuConflict(err: unknown): never {
  if (isUniqueViolation(err)) throw new AppError("CONFLICT", "One of these SKUs is already used by another product. SKUs must be unique across the marketplace.");
  throw err;
}

export async function createProduct(actor: Actor | null, input: ProductInput) {
  const v = requireOperatingVendor(actor);
  const data = productInputSchema.parse(input);
  assertOwnImageUrls(v.vendorId, data.images.map((i) => i.url));
  const slug = await uniqueSlug(data.title, async (s) => !!(await db.product.findUnique({ where: { slug: s }, select: { id: true } })));
  try {
    return await db.$transaction(async (tx) => {
      await assertCategory(tx, data.categoryId);
      const product = await tx.product.create({
        data: {
          vendorId: v.vendorId,
          categoryId: data.categoryId,
          slug,
          title: data.title,
          description: data.description,
          tags: data.tags,
          shippingInfo: data.shippingInfo ?? null,
          returnInfo: data.returnInfo ?? null,
          status: "DRAFT",
        },
      });
      const skuToId = new Map<string, string>();
      for (const [i, variant] of data.variants.entries()) {
        const created = await tx.productVariant.create({
          data: { productId: product.id, sku: variant.sku, name: variant.name, options: variant.options, priceCents: variant.priceCents, salePriceCents: variant.salePriceCents, stock: variant.stock, isActive: variant.isActive, sortOrder: i },
        });
        skuToId.set(created.sku, created.id);
        await recordStock(tx, created.id, variant.stock, variant.stock, "INITIAL", v.userId, "Initial stock");
      }
      for (const [i, img] of data.images.entries()) {
        await tx.productImage.create({ data: { productId: product.id, url: img.url, alt: img.alt, sortOrder: i, variantId: img.variantSku ? skuToId.get(img.variantSku) : null } });
      }
      await audit(tx, v, "product.create", "Product", product.id, { slug });
      return product;
    });
  } catch (err) {
    translateSkuConflict(err);
  }
}

export async function updateProduct(actor: Actor | null, productId: string, input: ProductInput) {
  const v = requireOperatingVendor(actor);
  const data = productInputSchema.parse(input);
  assertOwnImageUrls(v.vendorId, data.images.map((i) => i.url));
  try {
    return await db.$transaction(async (tx) => {
      const product = await loadOwnedProduct(tx, v.vendorId, productId);
      if (product.status === "ARCHIVED") throw new AppError("CONFLICT", "Archived products cannot be edited. Restore it first.");
      await assertCategory(tx, data.categoryId);

      await tx.product.update({
        where: { id: product.id },
        data: { title: data.title, description: data.description, categoryId: data.categoryId, tags: data.tags, shippingInfo: data.shippingInfo ?? null, returnInfo: data.returnInfo ?? null },
      });

      const existingById = new Map(product.variants.map((x) => [x.id, x]));
      const keptIds = new Set<string>();
      const skuToId = new Map<string, string>();
      for (const [i, variant] of data.variants.entries()) {
        if (variant.id) {
          const current = existingById.get(variant.id);
          if (!current) throw new AppError("VALIDATION_FAILED", "Variant does not belong to this product");
          keptIds.add(current.id);
          // Lock the row so concurrent checkouts and edits cannot lose stock updates.
          const [locked] = await tx.$queryRaw<{ stock: number }[]>`SELECT "stock" FROM "ProductVariant" WHERE "id" = ${current.id} FOR UPDATE`;
          const delta = variant.stock - locked.stock;
          await tx.productVariant.update({
            where: { id: current.id },
            data: { sku: variant.sku, name: variant.name, options: variant.options, priceCents: variant.priceCents, salePriceCents: variant.salePriceCents, stock: variant.stock, isActive: variant.isActive, sortOrder: i },
          });
          await recordStock(tx, current.id, delta, variant.stock, "ADJUSTMENT", v.userId, "Stock edited in product form");
          skuToId.set(variant.sku, current.id);
        } else {
          const created = await tx.productVariant.create({
            data: { productId: product.id, sku: variant.sku, name: variant.name, options: variant.options, priceCents: variant.priceCents, salePriceCents: variant.salePriceCents, stock: variant.stock, isActive: variant.isActive, sortOrder: i },
          });
          await recordStock(tx, created.id, variant.stock, variant.stock, "INITIAL", v.userId, "Variant added");
          skuToId.set(created.sku, created.id);
        }
      }
      // Removed variants: delete if never ordered, otherwise deactivate to preserve order history.
      for (const old of product.variants) {
        if (keptIds.has(old.id)) continue;
        const ordered = await tx.orderItem.count({ where: { variantId: old.id } });
        if (ordered > 0) await tx.productVariant.update({ where: { id: old.id }, data: { isActive: false } });
        else await tx.productVariant.delete({ where: { id: old.id } });
      }
      await tx.productImage.deleteMany({ where: { productId: product.id } });
      for (const [i, img] of data.images.entries()) {
        await tx.productImage.create({ data: { productId: product.id, url: img.url, alt: img.alt, sortOrder: i, variantId: img.variantSku ? skuToId.get(img.variantSku) ?? null : null } });
      }
      const activeCount = await tx.productVariant.count({ where: { productId: product.id, isActive: true } });
      if (activeCount === 0 && product.status === "PUBLISHED") {
        await tx.product.update({ where: { id: product.id }, data: { status: "DRAFT" } });
      }
      await audit(tx, v, "product.update", "Product", product.id);
      return tx.product.findUniqueOrThrow({ where: { id: product.id } });
    });
  } catch (err) {
    translateSkuConflict(err);
  }
}

/** Vendor submits a product. With moderation on it goes to review; otherwise it publishes immediately. */
export async function submitProduct(actor: Actor | null, productId: string) {
  const v = requireOperatingVendor(actor);
  const settings = await getSettings();
  return db.$transaction(async (tx) => {
    const product = await loadOwnedProduct(tx, v.vendorId, productId);
    if (!["DRAFT", "REJECTED"].includes(product.status)) throw new AppError("CONFLICT", `A ${product.status.toLowerCase().replace("_", " ")} product cannot be submitted`);
    if (!product.variants.some((x) => x.isActive)) throw new AppError("VALIDATION_FAILED", "Add at least one active variant before publishing");
    if (product.images.length === 0) throw new AppError("VALIDATION_FAILED", "Add at least one product image before publishing");
    const next: ProductStatus = settings.requireProductModeration ? "PENDING_REVIEW" : "PUBLISHED";
    await tx.product.update({ where: { id: product.id }, data: { status: next, moderationNote: null, publishedAt: next === "PUBLISHED" ? new Date() : undefined } });
    if (next === "PUBLISHED") await activateVendorOnFirstPublish(tx, v.vendorId);
    await audit(tx, v, "product.submit", "Product", product.id, { status: next });
    return { status: next };
  });
}

export async function unpublishProduct(actor: Actor | null, productId: string) {
  const v = requireOperatingVendor(actor);
  return db.$transaction(async (tx) => {
    const product = await loadOwnedProduct(tx, v.vendorId, productId);
    if (!["PUBLISHED", "PENDING_REVIEW"].includes(product.status)) throw new AppError("CONFLICT", "Only published or pending products can be moved back to draft");
    await tx.product.update({ where: { id: product.id }, data: { status: "DRAFT" } });
    await audit(tx, v, "product.unpublish", "Product", product.id);
  });
}

export async function archiveProduct(actor: Actor | null, productId: string) {
  const v = requireOperatingVendor(actor);
  return db.$transaction(async (tx) => {
    const product = await loadOwnedProduct(tx, v.vendorId, productId);
    if (product.status === "ARCHIVED") return;
    await tx.product.update({ where: { id: product.id }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    await tx.cartItem.deleteMany({ where: { variant: { productId: product.id } } });
    await audit(tx, v, "product.archive", "Product", product.id);
  });
}

export async function restoreProduct(actor: Actor | null, productId: string) {
  const v = requireOperatingVendor(actor);
  return db.$transaction(async (tx) => {
    const product = await loadOwnedProduct(tx, v.vendorId, productId);
    if (product.status !== "ARCHIVED") throw new AppError("CONFLICT", "Product is not archived");
    await tx.product.update({ where: { id: product.id }, data: { status: "DRAFT", archivedAt: null } });
    await audit(tx, v, "product.restore", "Product", product.id);
  });
}

export const stockAdjustSchema = z.object({ delta: z.number().int().min(-1_000_000).max(1_000_000).refine((d) => d !== 0, "Adjustment cannot be zero"), note: z.string().trim().max(200).optional() });

export async function adjustStock(actor: Actor | null, variantId: string, input: z.infer<typeof stockAdjustSchema>) {
  const v = requireOperatingVendor(actor);
  const { delta, note } = stockAdjustSchema.parse(input);
  return db.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({ where: { id: variantId }, include: { product: { select: { vendorId: true } } } });
    if (!variant || variant.product.vendorId !== v.vendorId) throw notFound("Variant");
    const rows = await tx.$queryRaw<{ stock: number }[]>`
      UPDATE "ProductVariant" SET "stock" = "stock" + ${delta}, "updatedAt" = now()
      WHERE "id" = ${variantId} AND "stock" + ${delta} >= 0 RETURNING "stock"`;
    if (rows.length === 0) throw new AppError("CONFLICT", "Stock cannot go below zero");
    await recordStock(tx, variantId, delta, rows[0].stock, "ADJUSTMENT", v.userId, note);
    await audit(tx, v, "inventory.adjust", "ProductVariant", variantId, { delta });
    return { stock: rows[0].stock };
  });
}

async function activateVendorOnFirstPublish(tx: Tx, vendorId: string) {
  await tx.vendor.updateMany({ where: { id: vendorId, status: "APPROVED" }, data: { status: "ACTIVE" } });
}

export const moderationSchema = z.object({ decision: z.enum(["approve", "reject", "unpublish", "feature", "unfeature"]), note: z.string().trim().max(1000).optional() });

export async function moderateProduct(actor: Actor | null, productId: string, input: z.infer<typeof moderationSchema>) {
  const admin = requireAdmin(actor);
  const { decision, note } = moderationSchema.parse(input);
  return db.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw notFound("Product");
    if (decision === "approve") {
      if (product.status !== "PENDING_REVIEW") throw new AppError("CONFLICT", "Only products pending review can be approved");
      await tx.product.update({ where: { id: productId }, data: { status: "PUBLISHED", publishedAt: new Date(), moderationNote: note ?? null } });
      await activateVendorOnFirstPublish(tx, product.vendorId);
    } else if (decision === "reject" || decision === "unpublish") {
      if (!note) throw new AppError("VALIDATION_FAILED", "Give the vendor a reason");
      if (!["PENDING_REVIEW", "PUBLISHED"].includes(product.status)) throw new AppError("CONFLICT", "Product is not pending or published");
      await tx.product.update({ where: { id: productId }, data: { status: "REJECTED", moderationNote: note, isFeatured: false } });
    } else {
      await tx.product.update({ where: { id: productId }, data: { isFeatured: decision === "feature" } });
    }
    await audit(tx, admin, `product.moderate.${decision}`, "Product", productId, { note: note ?? null });
  });
}

// ───────────── Public catalog queries ─────────────

export const publicProductWhere: Prisma.ProductWhereInput = {
  status: "PUBLISHED",
  vendor: { status: { in: ["APPROVED", "ACTIVE"] } },
  category: { isActive: true },
};

export type ProductCard = {
  id: string;
  slug: string;
  title: string;
  vendorName: string;
  vendorSlug: string;
  categoryName: string;
  imageUrl: string | null;
  imageAlt: string;
  minPriceCents: number;
  maxRegularCents: number;
  onSale: boolean;
  totalStock: number;
  rating: number | null;
  reviewCount: number;
};

type CardRow = {
  id: string;
  slug: string;
  title: string;
  vendor_name: string;
  vendor_slug: string;
  category_name: string;
  image_url: string | null;
  image_alt: string | null;
  min_price: number;
  max_regular: number;
  on_sale: boolean;
  total_stock: number;
  rating: number | null;
  review_count: number;
  total_count: number;
};

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function searchProducts(params: {
  q?: string;
  category?: string;
  vendor?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: "relevance" | "newest" | "price_asc" | "price_desc" | "rating";
  page?: number;
  pageSize?: number;
  featuredOnly?: boolean;
  excludeId?: string;
}): Promise<{ items: ProductCard[]; total: number; page: number; pageSize: number; pages: number }> {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 24;
  const q = params.q?.trim();
  const conds: Prisma.Sql[] = [Prisma.sql`p."status" = 'PUBLISHED'`, Prisma.sql`ve."status" IN ('APPROVED','ACTIVE')`, Prisma.sql`c."isActive" = true`];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    conds.push(Prisma.sql`(
      to_tsvector('english', p."title" || ' ' || p."description") @@ websearch_to_tsquery('english', ${q})
      OR p."title" ILIKE ${like} OR ve."name" ILIKE ${like} OR c."name" ILIKE ${like}
      OR ${q.toLowerCase()} = ANY(p."tags")
    )`);
  }
  if (params.category) {
    conds.push(Prisma.sql`(c."slug" = ${params.category} OR c."parentId" IN (SELECT "id" FROM "Category" WHERE "slug" = ${params.category}))`);
  }
  if (params.vendor) conds.push(Prisma.sql`ve."slug" = ${params.vendor}`);
  if (params.featuredOnly) conds.push(Prisma.sql`p."isFeatured" = true`);
  if (params.excludeId) conds.push(Prisma.sql`p."id" <> ${params.excludeId}`);

  const having: Prisma.Sql[] = [Prisma.sql`COUNT(v."id") > 0`];
  if (params.minPrice !== undefined) having.push(Prisma.sql`MIN(COALESCE(v."salePriceCents", v."priceCents")) >= ${params.minPrice}`);
  if (params.maxPrice !== undefined) having.push(Prisma.sql`MIN(COALESCE(v."salePriceCents", v."priceCents")) <= ${params.maxPrice}`);
  if (params.inStock) having.push(Prisma.sql`SUM(v."stock") > 0`);

  const rank = q ? Prisma.sql`ts_rank(to_tsvector('english', p."title" || ' ' || p."description"), websearch_to_tsquery('english', ${q}))` : Prisma.sql`0`;
  const order = {
    relevance: q ? Prisma.sql`rank DESC, p."isFeatured" DESC, p."publishedAt" DESC` : Prisma.sql`p."isFeatured" DESC, p."publishedAt" DESC`,
    newest: Prisma.sql`p."publishedAt" DESC NULLS LAST`,
    price_asc: Prisma.sql`min_price ASC`,
    price_desc: Prisma.sql`min_price DESC`,
    rating: Prisma.sql`rating DESC NULLS LAST, review_count DESC`,
  }[params.sort ?? "relevance"];

  const rows = await db.$queryRaw<CardRow[]>`
    SELECT p."id", p."slug", p."title", ve."name" AS vendor_name, ve."slug" AS vendor_slug, c."name" AS category_name,
      (SELECT i."url" FROM "ProductImage" i WHERE i."productId" = p."id" ORDER BY i."sortOrder" LIMIT 1) AS image_url,
      (SELECT i."alt" FROM "ProductImage" i WHERE i."productId" = p."id" ORDER BY i."sortOrder" LIMIT 1) AS image_alt,
      MIN(COALESCE(v."salePriceCents", v."priceCents"))::int AS min_price,
      MAX(v."priceCents")::int AS max_regular,
      BOOL_OR(v."salePriceCents" IS NOT NULL) AS on_sale,
      SUM(v."stock")::int AS total_stock,
      (SELECT AVG(r."rating")::float FROM "Review" r WHERE r."productId" = p."id" AND r."status" = 'PUBLISHED') AS rating,
      (SELECT COUNT(*)::int FROM "Review" r WHERE r."productId" = p."id" AND r."status" = 'PUBLISHED') AS review_count,
      ${rank} AS rank,
      COUNT(*) OVER()::int AS total_count
    FROM "Product" p
    JOIN "Vendor" ve ON ve."id" = p."vendorId"
    JOIN "Category" c ON c."id" = p."categoryId"
    LEFT JOIN "ProductVariant" v ON v."productId" = p."id" AND v."isActive" = true
    WHERE ${Prisma.join(conds, " AND ")}
    GROUP BY p."id", ve."name", ve."slug", c."name"
    HAVING ${Prisma.join(having, " AND ")}
    ORDER BY ${order}, p."id"
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;

  const total = rows[0]?.total_count ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      vendorName: r.vendor_name,
      vendorSlug: r.vendor_slug,
      categoryName: r.category_name,
      imageUrl: r.image_url,
      imageAlt: r.image_alt ?? r.title,
      minPriceCents: r.min_price,
      maxRegularCents: r.max_regular,
      onSale: r.on_sale,
      totalStock: r.total_stock,
      rating: r.rating,
      reviewCount: r.review_count,
    })),
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPublicProduct(slug: string) {
  return db.product.findFirst({
    where: { slug, ...publicProductWhere },
    include: {
      vendor: { select: { id: true, name: true, slug: true, logoUrl: true, tagline: true } },
      category: { select: { id: true, name: true, slug: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
      reviews: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 20, include: { user: { select: { name: true } } } },
    },
  });
}
