import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt, getPageSettings } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Blog", alternates: { canonical: "/blog" } };

export default async function BlogIndex() {
  const [settings, posts] = await Promise.all([
    getPageSettings(),
    db.blogPost.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
    }),
  ]);

  return (
    <div className="container-page py-10 sm:py-14">
      <PageHeader title="Journal" description={`Guides and stories from ${settings.marketplaceName} — fitness, recovery and everyday wellness.`} />
      {posts.length === 0 ? (
        <EmptyState title="No posts yet" description="Published articles will appear here." />
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <Link key={p.id} href={`/blog/${p.slug}`} className="group block overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand-200 hover:shadow-sm">
              <div className="aspect-[16/10] overflow-hidden bg-sand">
                <img src={p.coverUrl || photoFor("wellness")} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
              </div>
              <div className="p-4">
                <div className="text-xs text-muted">
                  {p.publishedAt ? dateFmt(p.publishedAt) : ""} · {p.authorName}
                </div>
                <h2 className="mt-1 text-lg font-semibold tracking-tight group-hover:text-brand-700">{p.title}</h2>
                <p className="mt-2 line-clamp-3 text-sm text-muted">{p.excerpt}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
