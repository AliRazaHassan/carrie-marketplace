import { z } from "zod";

export const promoSchema = z.object({
  title: z.string().trim().min(2).max(80),
  body: z.string().trim().min(2).max(300),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaUrl: z.string().trim().max(300).refine((u) => u.startsWith("/") || /^https:\/\//.test(u), "Use a site path like /products or an https URL").nullable().optional(),
  sortOrder: z.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
});
