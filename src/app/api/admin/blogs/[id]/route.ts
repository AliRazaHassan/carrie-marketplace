import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { blogSchema } from "@/features/content/cms";
import { notFound } from "@/lib/errors";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const admin = requireAdmin(actor);
  const existing = await db.blogPost.findUnique({ where: { id: params.id } });
  if (!existing) throw notFound("Blog post");
  const data = await parseJson(req, blogSchema.partial());
  const published = data.published ?? existing.published;
  const item = await db.blogPost.update({
    where: { id: params.id },
    data: {
      ...data,
      slug: data.slug && data.slug !== existing.slug ? data.slug : undefined,
      published,
      publishedAt: published ? existing.publishedAt ?? new Date() : null,
    },
  });
  await audit(db, admin, "blog.update", "BlogPost", item.id);
  return { blog: item };
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  const admin = requireAdmin(actor);
  await db.blogPost.delete({ where: { id: params.id } });
  await audit(db, admin, "blog.delete", "BlogPost", params.id);
  return { ok: true };
});
