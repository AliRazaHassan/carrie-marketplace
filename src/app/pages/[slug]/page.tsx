import {maybeRedirect} from "@/features/site-content/redirects";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publishedContent } from "@/features/site-content/service";
import { appUrl } from "@/lib/env";
type PageContent = {
  title: string;
  summary: string;
  body: string;
  imageUrl?: string | null;
};
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await publishedContent<PageContent | null>(`page.${slug}`, null);
  return page
    ? {
        title: page.title,
        description: page.summary,
        alternates: { canonical: `${appUrl()}/pages/${slug}` },
      }
    : { robots: { index: false } };
}
export default async function ContentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await publishedContent<PageContent | null>(`page.${slug}`, null);
  if (!page) { await maybeRedirect(`/pages/${slug}`);notFound(); }
  return (
    <article className="container-page max-w-4xl py-12">
      <h1 className="text-4xl font-semibold">{page.title}</h1>
      <p className="mt-4 text-lg text-muted">{page.summary}</p>
      {page.imageUrl && (
        <img
          src={page.imageUrl}
          alt=""
          className="mt-6 max-h-96 w-full rounded-2xl object-cover"
        />
      )}
      <div className="mt-8 whitespace-pre-line leading-relaxed">
        {page.body}
      </div>
    </article>
  );
}
