import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { ButtonLink, EmptyState } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Shops", alternates: { canonical: "/vendors" } };

export default async function VendorsPage() {
  const vendors = await db.vendor.findMany({
    where: { status: { in: ["APPROVED", "ACTIVE"] } },
    orderBy: { name: "asc" },
    select: { id: true, slug: true, name: true, tagline: true, logoUrl: true, bannerUrl: true, region: true, country: true, _count: { select: { products: { where: { status: "PUBLISHED" } } } } },
  });
  return (
    <div className="container-page py-8">
      <h1 className="text-3xl font-semibold">Shops</h1>
      <p className="mt-1 text-sm text-muted">Every shop here was reviewed and approved by the marketplace team.</p>
      {vendors.length === 0 ? (
        <div className="mt-8"><EmptyState title="No shops yet" description="The first shops are being approved." action={<ButtonLink href="/sell">Apply to sell</ButtonLink>} /></div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vendors.map((v) => (
            <Link key={v.id} href={`/vendors/${v.slug}`} className="overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand-200 hover:shadow-sm">
              <div className="h-28 bg-brand-100">{v.bannerUrl && <img src={v.bannerUrl} alt="" className="h-full w-full object-cover" />}</div>
              <div className="flex gap-3 p-4">
                {v.logoUrl ? <img src={v.logoUrl} alt="" className="-mt-10 h-14 w-14 rounded-full border-4 border-white object-cover" /> : <div className="-mt-10 h-14 w-14 rounded-full border-4 border-white bg-brand-200" />}
                <div className="min-w-0">
                  <div className="font-semibold">{v.name}</div>
                  {v.tagline && <p className="line-clamp-2 text-sm text-muted">{v.tagline}</p>}
                  <div className="mt-1 text-xs text-muted">{plural(v._count.products, "product")}{v.region ? ` · ${v.region}` : ""}</div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
