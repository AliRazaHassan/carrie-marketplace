import { optionalUrl } from "@/features/site-content/schemas";
import { z } from "zod";

export const promoSchema = z.object({
  title: z.string().trim().min(2).max(80),
  imageUrl: optionalUrl,
  body: z.string().trim().min(2).max(300),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaUrl: optionalUrl,
  sortOrder: z.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
});
