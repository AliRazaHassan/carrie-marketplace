import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { testimonialSchema } from "@/features/content/cms";

export const POST = api(async ({ req, actor }) => {
  const admin = requireAdmin(actor);
  const data = await parseJson(req, testimonialSchema);
  const item = await db.testimonial.create({ data });
  await audit(db, admin, "testimonial.create", "Testimonial", item.id);
  return { testimonial: item };
});
