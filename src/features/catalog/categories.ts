import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { slugify } from "@/lib/slug";

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  parentId: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
});

/** Orders a flat category list as parent, its children, next parent… and indents child labels. */
export function categoryOptions<T extends { id: string; name: string; parentId: string | null }>(list: T[]): (T & { label: string })[] {
  const out: (T & { label: string })[] = [];
  const ids = new Set(list.map((c) => c.id));
  for (const parent of list.filter((c) => !c.parentId || !ids.has(c.parentId))) {
    out.push({ ...parent, label: parent.name });
    for (const child of list.filter((c) => c.parentId === parent.id)) out.push({ ...child, label: `— ${child.name}` });
  }
  return out;
}

export async function upsertCategory(actor: Actor | null, id: string | null, input: z.infer<typeof categorySchema>) {
  const admin = requireAdmin(actor);
  const data = categorySchema.parse(input);
  const slug = slugify(data.slug || data.name);
  if (!slug) throw new AppError("VALIDATION_FAILED", "Category needs a valid name");
  if (data.parentId) {
    if (data.parentId === id) throw new AppError("VALIDATION_FAILED", "A category cannot be its own parent");
    const parent = await db.category.findUnique({ where: { id: data.parentId } });
    if (!parent) throw new AppError("VALIDATION_FAILED", "Parent category not found");
    if (parent.parentId) throw new AppError("VALIDATION_FAILED", "Only two levels of categories are supported");
  }
  const clash = await db.category.findUnique({ where: { slug } });
  if (clash && clash.id !== id) throw new AppError("CONFLICT", "Another category already uses this URL slug");
  const payload = { ...data, slug, parentId: data.parentId ?? null };
  const cat = id ? await db.category.update({ where: { id }, data: payload }) : await db.category.create({ data: payload });
  await audit(db, admin, id ? "category.update" : "category.create", "Category", cat.id, { slug });
  return cat;
}

export async function deleteCategory(actor: Actor | null, id: string) {
  const admin = requireAdmin(actor);
  const cat = await db.category.findUnique({ where: { id }, include: { _count: { select: { products: true, children: true } } } });
  if (!cat) throw notFound("Category");
  if (cat._count.products > 0 || cat._count.children > 0) throw new AppError("CONFLICT", "This category has products or subcategories. Deactivate it instead.");
  await db.category.delete({ where: { id } });
  await audit(db, admin, "category.delete", "Category", id, { slug: cat.slug });
}
