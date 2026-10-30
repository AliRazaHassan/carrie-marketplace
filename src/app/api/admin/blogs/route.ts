import { db } from "@/lib/db";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { blogSchema } from "@/features/content/cms";
import { slugify, uniqueSlug } from "@/lib/slug";

export const POST = api(async ({ req, actor }) => {
  const admin = requireAdmin(actor);
  const data = await parseJson(req, blogSchema);
  const base = data.slug?.trim() || slugify(data.title);
  const slug = await uniqueSlug(base, async (s) => !!(await db.blogPost.findUnique({ where: { slug: s }, select: { id: true } })));
  const item = await db.blogPost.create({
    data: {
      title: data.title,
      slug,
      excerpt: data.excerpt,
      body: data.body,
      coverUrl: data.coverUrl ?? null,
      authorName: data.authorName,
      published: data.published,
      publishedAt: data.published ? new Date() : null,
      sortOrder: data.sortOrder,
    },
  });
  await audit(db, admin, "blog.create", "BlogPost", item.id);
  return { blog: item };
});
