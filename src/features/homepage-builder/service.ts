import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";

export async function listHomepageSections() {
  return db.homepageSection.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function listEnabledHomepageSections() {
  return db.homepageSection.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" } });
}

export const sectionUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  subtitle: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  ctaLabel: z.string().trim().max(60).nullable().optional(),
  ctaUrl: z.string().trim().max(300).nullable().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export async function updateHomepageSection(actor: Actor | null, id: string, input: z.infer<typeof sectionUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = sectionUpdateSchema.parse(input);
  const existing = await db.homepageSection.findUnique({ where: { id } });
  if (!existing) throw notFound("Section");
  const updated = await db.homepageSection.update({
    where: { id },
    data: {
      title: data.title,
      subtitle: data.subtitle === undefined ? undefined : data.subtitle,
      description: data.description === undefined ? undefined : data.description,
      ctaLabel: data.ctaLabel === undefined ? undefined : data.ctaLabel,
      ctaUrl: data.ctaUrl === undefined ? undefined : data.ctaUrl,
      imageUrl: data.imageUrl === undefined ? undefined : data.imageUrl,
      enabled: data.enabled,
      config: data.config !== undefined ? (data.config as Prisma.InputJsonValue) : undefined,
    },
  });
  await audit(db, admin, "homepage.section_update", "HomepageSection", id, { key: existing.key });
  return updated;
}

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export async function reorderHomepageSections(actor: Actor | null, input: z.infer<typeof reorderSchema>) {
  const admin = requireAdmin(actor);
  const data = reorderSchema.parse(input);
  await db.$transaction(data.orderedIds.map((id, sortOrder) => db.homepageSection.update({ where: { id }, data: { sortOrder } })));
  await audit(db, admin, "homepage.reorder", "HomepageSection", "homepage", { count: data.orderedIds.length });
}

export async function listHeroSlides(adminView = false) {
  return db.heroSlide.findMany({
    where: adminView ? undefined : { enabled: true },
    orderBy: { sortOrder: "asc" },
  });
}

export const heroSlideSchema = z.object({
  headline: z.string().trim().min(2).max(160),
  subheadline: z.string().trim().max(300).nullable().optional(),
  ctaLabel: z.string().trim().max(60).nullable().optional(),
  ctaUrl: z.string().trim().max(300).nullable().optional(),
  desktopImageUrl: z.string().trim().max(500).nullable().optional(),
  mobileImageUrl: z.string().trim().max(500).nullable().optional(),
  overlayIntensity: z.number().int().min(0).max(100).optional(),
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export async function createHeroSlide(actor: Actor | null, input: z.infer<typeof heroSlideSchema>) {
  const admin = requireAdmin(actor);
  const data = heroSlideSchema.parse(input);
  const max = await db.heroSlide.aggregate({ _max: { sortOrder: true } });
  const slide = await db.heroSlide.create({
    data: {
      headline: data.headline,
      subheadline: data.subheadline ?? null,
      ctaLabel: data.ctaLabel ?? null,
      ctaUrl: data.ctaUrl ?? null,
      desktopImageUrl: data.desktopImageUrl ?? null,
      mobileImageUrl: data.mobileImageUrl ?? null,
      overlayIntensity: data.overlayIntensity ?? 50,
      enabled: data.enabled ?? true,
      sortOrder: data.sortOrder ?? (max._max.sortOrder ?? 0) + 1,
    },
  });
  await audit(db, admin, "homepage.hero_create", "HeroSlide", slide.id, {});
  return slide;
}

export async function updateHeroSlide(actor: Actor | null, id: string, input: z.infer<typeof heroSlideSchema>) {
  const admin = requireAdmin(actor);
  const data = heroSlideSchema.parse(input);
  const existing = await db.heroSlide.findUnique({ where: { id } });
  if (!existing) throw notFound("Slide");
  const slide = await db.heroSlide.update({
    where: { id },
    data: {
      headline: data.headline,
      subheadline: data.subheadline ?? null,
      ctaLabel: data.ctaLabel ?? null,
      ctaUrl: data.ctaUrl ?? null,
      desktopImageUrl: data.desktopImageUrl ?? null,
      mobileImageUrl: data.mobileImageUrl ?? null,
      overlayIntensity: data.overlayIntensity,
      enabled: data.enabled,
      sortOrder: data.sortOrder,
    },
  });
  await audit(db, admin, "homepage.hero_update", "HeroSlide", id, {});
  return slide;
}

export async function deleteHeroSlide(actor: Actor | null, id: string) {
  const admin = requireAdmin(actor);
  const existing = await db.heroSlide.findUnique({ where: { id } });
  if (!existing) throw notFound("Slide");
  await db.heroSlide.delete({ where: { id } });
  await audit(db, admin, "homepage.hero_delete", "HeroSlide", id, {});
}

export async function publishHomepage(actor: Actor | null) {
  const admin = requireAdmin(actor);
  const now = new Date();
  await db.homepageSection.updateMany({ data: { publishedAt: now } });
  await audit(db, admin, "homepage.publish", "HomepageSection", "homepage", { at: now.toISOString() });
  return { publishedAt: now };
}
