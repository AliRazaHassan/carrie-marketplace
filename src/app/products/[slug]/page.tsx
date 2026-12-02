import { appUrl } from "@/lib/env";
import {
  productMeta,
  productStructuredData,
  safeJsonLd,
} from "@/lib/product-seo";
import type { Metadata } from "next";
import Link from "next/link";
import { maybeRedirect } from "@/features/site-content/redirects";
import { notFound } from "next/navigation";
import { RotateCcw, Star, Truck } from "lucide-react";
import { getPublicProduct, searchProducts } from "@/features/catalog/service";
import { getPageSettings, dateFmt } from "@/lib/page-data";
import { ProductGrid } from "@/components/product-card";
import { ProductPurchase } from "@/components/client/product-purchase";
import { asStringArray } from "@/lib/json-array";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const slug = (await params).slug;
  const p = await getPublicProduct(slug);
  if (!p) return { title: "Product not found", robots: { index: false } };
  const settings = await getPageSettings();
  const { title, description } = productMeta(p, settings.marketplaceName);
  const image = p.images[0]?.url;
  return {
    title: { absolute: title },
    description,
    robots: p.seoNoIndex ? { index: false, follow: true } : undefined,
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/products/${p.slug}`,
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await getPublicProduct(slug);
  if (!product) {
    await maybeRedirect("/products/" + (await params).slug);
    notFound();
  }
  const [settings, related] = await Promise.all([
    getPageSettings(),
    searchProducts({
      category: product.category.slug,
      excludeId: product.id,
      pageSize: 4,
    }),
  ]);
  const rating = product.reviews.length
    ? product.reviews.reduce((s, r) => s + r.rating, 0) / product.reviews.length
    : null;

  return (
    <div className="container-page py-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd(
            productStructuredData(product, appUrl(), settings.currency),
          ),
        }}
      />
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
        <Link href="/products" className="hover:text-ink">
          Shop
        </Link>{" "}
        <span aria-hidden>/</span>{" "}
        <Link
          href={`/products?category=${product.category.slug}`}
          className="hover:text-ink"
        >
          {product.category.name}
        </Link>
      </nav>
      <ProductPurchase
        currency={settings.currency}
        product={{
          id: product.id,
          title: product.title,
          description: product.description,
          vendor: product.vendor,
          images: product.images.map((i) => ({
            id: i.id,
            url: i.url,
            alt: i.alt,
            variantId: i.variantId,
          })),
          variants: product.variants.map((v) => ({
            id: v.id,
            name: v.name,
            sku: v.sku,
            options: v.options as Record<string, string>,
            priceCents: v.priceCents,
            salePriceCents: v.salePriceCents,
            stock: v.stock,
          })),
          rating,
          reviewCount: product.reviews.length,
        }}
        lowStockThreshold={settings.lowStockThreshold}
      >
        <dl className="mt-5 grid gap-3 rounded-2xl border border-line bg-white p-4 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Truck
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
              aria-hidden
            />
            <div>
              <dt className="font-semibold">
                Ships directly from {product.vendor.name}
              </dt>
              <dd className="mt-1 whitespace-pre-line text-muted">
                {product.shippingInfo || settings.shippingPolicy}
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <RotateCcw
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
              aria-hidden
            />
            <div>
              <dt className="font-semibold">Returns</dt>
              <dd className="mt-1 whitespace-pre-line text-muted">
                {product.returnInfo || settings.returnPolicy}
              </dd>
            </div>
          </div>
        </dl>
      </ProductPurchase>

      <div className="mt-12 grid gap-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <h2 className="text-xl font-semibold">About this item</h2>
          <div className="prose-plain mt-3 whitespace-pre-line text-ink-soft">
            {product.description}
          </div>
          {asStringArray(product.tags).length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tags">
              {asStringArray(product.tags).map((t) => (
                <li key={t}>
                  <Link
                    href={`/products?q=${encodeURIComponent(t)}`}
                    className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft hover:bg-line"
                  >
                    {t}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="space-y-4 text-sm">
          <Link
            href={`/vendors/${product.vendor.slug}`}
            className="card flex items-center gap-3 p-4 hover:border-brand-200"
          >
            {product.vendor.logoUrl ? (
              <img
                src={product.vendor.logoUrl}
                alt=""
                className="h-10 w-10 rounded-full object-cover"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-brand-100" />
            )}
            <div>
              <div className="font-semibold">Sold by {product.vendor.name}</div>
              {product.vendor.tagline && (
                <div className="text-muted">{product.vendor.tagline}</div>
              )}
            </div>
          </Link>
        </aside>
      </div>

      <section className="mt-12" aria-labelledby="reviews-h">
        <h2 id="reviews-h" className="text-xl font-semibold">
          Reviews{" "}
          {rating !== null && (
            <span className="ml-2 text-base font-normal text-muted">
              {rating.toFixed(1)} / 5 · {product.reviews.length} verified
            </span>
          )}
        </h2>
        {product.reviews.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            No reviews yet. Reviews can only be written by customers who
            received this item.
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {product.reviews.map((r) => (
              <li key={r.id} className="card p-4">
                <div
                  className="flex items-center gap-1"
                  aria-label={`${r.rating} out of 5 stars`}
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${i < r.rating ? "fill-accent-500 text-accent-500" : "text-line"}`}
                      aria-hidden
                    />
                  ))}
                </div>
                <div className="mt-2 font-semibold">{r.title}</div>
                <p className="mt-1 text-sm text-ink-soft">{r.body}</p>
                <div className="mt-2 text-xs text-muted">
                  {r.user.name.split(" ")[0]} · Verified purchase ·{" "}
                  {dateFmt(r.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {related.items.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-xl font-semibold">You may also like</h2>
          <ProductGrid items={related.items} />
        </section>
      )}
    </div>
  );
}
