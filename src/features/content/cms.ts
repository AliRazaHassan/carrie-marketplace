import { z } from "zod";

export const testimonialSchema = z.object({
  quote: z.string().trim().min(10).max(600),
  authorName: z.string().trim().min(2).max(80),
  authorRole: z.string().trim().max(120).nullable().optional(),
  rating: z.number().int().min(1).max(5).default(5),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
});

export const blogSchema = z.object({
  title: z.string().trim().min(4).max(140),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase kebab-case").optional(),
  excerpt: z.string().trim().min(20).max(320),
  body: z.string().trim().min(40).max(20000),
  coverUrl: z.string().trim().max(500).nullable().optional(),
  authorName: z.string().trim().min(2).max(80).default("Abundance Exchange"),
  published: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(100).default(0),
});
