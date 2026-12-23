import type { Metadata } from "next";
import Link from "next/link";
import { maybeRedirect } from "@/features/site-content/redirects";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await db.blogPost.findFirst({
    where: { slug, published: true },
    select: { title: true, excerpt: true },
  });
  if (!post) return { title: "Post" };
  return { title: post.title, description: post.excerpt, alternates: { canonical: `/blog/${slug}` } };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await db.blogPost.findFirst({
    where: { slug, published: true },
  });
  if (!post) {
    await maybeRedirect("/blog/" + (await params).slug);
    notFound();
  }
  const paragraphs = post.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article className="container-page py-10 sm:py-14">
      <Link
        href="/blog"
        className="text-sm font-medium text-brand-700 hover:underline"
      >
        ← All posts
      </Link>
      <header className="mx-auto mt-6 max-w-3xl">
        <p className="text-sm text-muted">
          {post.publishedAt ? dateFmt(post.publishedAt) : ""} ·{" "}
          {post.authorName}
        </p>
        <h1
          className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {post.title}
        </h1>
        <p className="mt-3 text-lg text-ink-soft">{post.excerpt}</p>
      </header>
      <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl bg-sand">
        <img
          src={post.coverUrl || photoFor("wellness")}
          alt=""
          className="aspect-[16/9] w-full object-cover"
        />
      </div>
      <div className="prose-plain mx-auto mt-8 max-w-3xl text-base leading-relaxed text-ink-soft">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </article>
  );
}
