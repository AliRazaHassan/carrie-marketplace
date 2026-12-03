import { z } from "zod";
export const emailBrandingSchema = z.object({
  closing: z.string().trim().min(1).max(80),
  signatureName: z.string().trim().max(100),
  signatureRole: z.string().trim().max(100),
  footerNote: z.string().trim().min(1).max(500),
}).strict();
