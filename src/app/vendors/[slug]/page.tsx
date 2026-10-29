import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Globe, Mail } from "lucide-react";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { first, money } from "@/lib/page-data";
import { ProductGrid } from "@/components/product-card";
import { EmptyState, Pagination } from "@/components/ui";
import { plural } from "@/lib/text";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

async function loadVendor(slug: string) {
  return db.vendor.findFirst({ where: { slug, status: { in: ["APPROVED", "ACTIVE"] } }, select: { id: true, name: true, slug: true, tagline: true, description: true, logoUrl: true, bannerUrl: true, websiteUrl: true, supportEmail: true, socialLinks: true, region: true, country: true } });
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const v = await loadVendor((await params).slug);
  return v ? { title: v.name, description: v.tagline ?? undefined } : { title: "Shop not found" };
}

export default async function VendorStorefront({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { slug } = await params;
  const vendor = await loadVendor(slug);
  if (!vendor) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Math.min(500, Number(first(sp.page)) || 1));
  const [result, fmt] = await Promise.all([searchProducts({ vendor: slug, page, sort: "newest" }), money()]);
  const social = Object.entries((vendor.socialLinks as Record<string, string>) ?? {}).filter(([, u]) => typeof u === "string" && /^https:\/\//.test(u));

  return (
    <div>
      <div className="h-40 bg-brand-100 sm:h-56">{vendor.bannerUrl && <img src={vendor.bannerUrl} alt="" className="h-full w-full object-cover" />}</div>
      <div className="container-page">
        <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end">
          {vendor.logoUrl ? <img src={vendor.logoUrl} alt={`${vendor.name} logo`} className="h-24 w-24 rounded-2xl border-4 border-paper object-cover shadow" /> : <div className="h-24 w-24 rounded-2xl border-4 border-paper bg-brand-200 shadow" />}
          <div className="min-w-0 pb-1">
            <h1 className="text-3xl font-semibold">{vendor.name}</h1>
            {vendor.tagline && <p className="text-muted">{vendor.tagline}</p>}
          </div>
        </div>
        <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_1fr]">
          <aside className="space-y-3 text-sm">
            {vendor.description && <p className="whitespace-pre-line text-ink-soft">{vendor.description}</p>}
            {(vendor.region || vendor.country) && <p className="text-muted">Based in {[vendor.region, vendor.country].filter(Boolean).join(", ")}</p>}
            {vendor.websiteUrl && <a href={vendor.websiteUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 text-brand-700 hover:underline"><Globe className="h-4 w-4" aria-hidden />Website</a>}
            {vendor.supportEmail && <a href={`mailto:${vendor.supportEmail}`} className="flex items-center gap-2 text-brand-700 hover:underline"><Mail className="h-4 w-4" aria-hidden />{vendor.supportEmail}</a>}
            {social.map(([k, u]) => <a key={k} href={u} target="_blank" rel="noopener noreferrer nofollow" className="block capitalize text-brand-700 hover:underline">{k}</a>)}
          </aside>
          <section aria-label={`Products from ${vendor.name}`}>
            <h2 className="mb-4 text-xl font-semibold">{plural(result.total, "product")}</h2>
            {result.items.length === 0 ? <EmptyState title="No products listed yet" description="This shop is preparing its catalog." /> : <ProductGrid items={result.items} fmt={fmt} />}
            <Pagination page={result.page} pages={result.pages} hrefFor={(p) => `/vendors/${slug}?page=${p}`} />
          </section>
        </div>
      </div>
    </div>
  );
}
