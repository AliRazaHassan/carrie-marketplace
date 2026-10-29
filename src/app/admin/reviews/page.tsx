import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "Reviews" };

export default async function AdminReviews({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const status = first((await searchParams).status) === "HIDDEN" ? "HIDDEN" : "PUBLISHED";
  const reviews = await db.review.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 100, include: { product: { select: { title: true, slug: true } }, user: { select: { name: true, email: true } } } });
  return (
    <div>
      <PageHeader title="Reviews" description="All reviews come from verified purchases. Hide reviews that break the content policy." />
      <nav className="mb-4 flex gap-1">
        {(["PUBLISHED", "HIDDEN"] as const).map((s) => <Link key={s} href={`/admin/reviews?status=${s}`} className={`rounded-full px-3 py-1.5 text-sm ${s === status ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>{s === "PUBLISHED" ? "Published" : "Hidden"}</Link>)}
      </nav>
      {reviews.length === 0 ? <EmptyState title="No reviews" /> : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="card flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><StatusBadge status={r.status} /><span className="font-semibold">{r.rating}/5 · {r.title}</span></div>
                <p className="mt-1">{r.body}</p>
                <div className="mt-1 text-xs text-muted">{r.user.name} ({r.user.email}) on <Link href={`/products/${r.product.slug}`} className="underline">{r.product.title}</Link> · {dateFmt(r.createdAt)}</div>
              </div>
              <ActionButton method="PATCH" url={`/api/admin/reviews/${r.id}`} body={{ status: r.status === "PUBLISHED" ? "HIDDEN" : "PUBLISHED" }} success={r.status === "PUBLISHED" ? "Review hidden" : "Review published"}>{r.status === "PUBLISHED" ? "Hide" : "Publish"}</ActionButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
