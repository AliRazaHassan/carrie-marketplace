import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { testimonialSchema } from "@/features/content/cms";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const admin = requireAdmin(actor);
  const item = await db.testimonial.update({ where: { id: params.id }, data: await parseJson(req, testimonialSchema.partial()) });
  await audit(db, admin, "testimonial.update", "Testimonial", item.id);
  return { testimonial: item };
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  const admin = requireAdmin(actor);
  await db.testimonial.delete({ where: { id: params.id } });
  await audit(db, admin, "testimonial.delete", "Testimonial", params.id);
  return { ok: true };
});
