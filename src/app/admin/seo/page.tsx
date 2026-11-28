import { db } from "@/lib/db";
import { PageHeader, Card, Notice } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
import { productMeta } from "@/lib/product-seo";
import { getPageSettings, first } from "@/lib/page-data";
import Link from "next/link";

export default async function ProductSeo({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number(first((await searchParams).page)) || 1);
  const [products, total, settings] = await Promise.all([db.product.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * 20, take: 20 }), db.product.count(), getPageSettings()]);
  return <div className="space-y-5"><PageHeader title="Product SEO" description="Every product gets automatic metadata, canonical links and truthful product structured data. Override text when needed." />
    <Notice tone="neutral">Only published, visible products are listed in the sitemap. Search engines control indexing and rich results. Prices, stock and ratings are generated from actual catalog data.</Notice>
    <ActionButton url="/api/admin/seo" success="Missing metadata filled for up to 100 products">Fill missing product metadata</ActionButton>
    {products.map(p => { const meta = productMeta(p, settings.marketplaceName); return <Card key={p.id} title={p.title}><p className="mb-3 break-all text-xs text-muted">{p.status} · /products/{p.slug}</p><div className="mb-4 rounded-xl bg-sand p-3 text-sm"><p className="font-medium">{meta.title}</p><p>{meta.description}</p></div><JsonForm method="PATCH" url={`/api/admin/seo/${p.id}`} fields={[
      { name: "seoTitle", label: "Page title (blank uses automatic title)", nullable: true },
      { name: "seoDescription", label: "Meta description (blank uses product description)", kind: "textarea", nullable: true },
      { name: "seoNoIndex", label: "Hide from search engines", kind: "checkbox" },
    ]} initial={{ seoTitle: p.seoTitle || "", seoDescription: p.seoDescription || "", seoNoIndex: p.seoNoIndex }} submitLabel="Save SEO" success="Product SEO saved" /></Card>; })}
    <div className="flex gap-4 text-sm">{page > 1 && <Link href={`/admin/seo?page=${page - 1}`}>Previous</Link>}{page * 20 < total && <Link href={`/admin/seo?page=${page + 1}`}>Next</Link>}</div>
  </div>;
}
