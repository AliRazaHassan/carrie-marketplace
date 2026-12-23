import type { Metadata } from "next";
import Link from "next/link";
import { maybeRedirect } from "@/features/site-content/redirects";
import { notFound } from "next/navigation";
import { Globe, Mail, MapPin, Star } from "lucide-react";
import { db } from "@/lib/db";
import { searchProducts } from "@/features/catalog/service";
import { getActor } from "@/lib/auth/server";
import { first } from "@/lib/page-data";
import { photoFor } from "@/lib/demo-imagery";
import { ProductGrid } from "@/components/product-card";
import { EmptyState, Pagination } from "@/components/ui";
import { plural } from "@/lib/text";
import { ShareButton } from "@/components/client/share-button";
import { MessageVendorButton } from "@/components/client/message-vendor-button";

type Params = Promise<{ slug: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

async function loadVendor(slug: string) {
  return db.vendor.findFirst({
    where: { slug, status: { in: ["APPROVED", "ACTIVE"] } },
    select: {
      id: true,
      name: true,
      slug: true,
      tagline: true,
      description: true,
      logoUrl: true,
      bannerUrl: true,
      websiteUrl: true,
      supportEmail: true,
      socialLinks: true,
      region: true,
      country: true,
      ownerId: true,
      _count: { select: { products: { where: { status: "PUBLISHED" } } } },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const v = await loadVendor((await params).slug);
  return v
    ? { title: v.name, description: v.tagline ?? undefined, alternates: { canonical: `/vendors/${v.slug}` } }
    : { title: "Shop not found" };
}

export default async function VendorStorefront({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SP;
}) {
  const { slug } = await params;
  const vendor = await loadVendor(slug);
  if (!vendor) {
    await maybeRedirect("/vendors/" + (await params).slug);
    notFound();
  }
  const sp = await searchParams;
  const page = Math.max(1, Math.min(500, Number(first(sp.page)) || 1));
  const [result, actor, ratingAgg] = await Promise.all([
    searchProducts({ vendor: slug, page, sort: "newest" }),
    getActor(),
    db.review.aggregate({
      where: { status: "PUBLISHED", product: { vendorId: vendor.id } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);
  const social = Object.entries(
    (vendor.socialLinks as Record<string, string>) ?? {},
  ).filter(([, u]) => typeof u === "string" && /^https:\/\//.test(u));
  const banner =
    vendor.bannerUrl || result.items[0]?.imageUrl || photoFor(vendor.name);
  const logo = vendor.logoUrl || photoFor(`${vendor.name} logo`);
  const location = [vendor.region, vendor.country].filter(Boolean).join(", ");
  const avg = ratingAgg._avg.rating;
  const reviewCount = ratingAgg._count._all;
  const isOwnShop = actor?.userId === vendor.ownerId;
  const shopPath = `/vendors/${vendor.slug}`;

  return (
    <div className="pb-16">
      {/* Hero + overlapping store card (Fiore Dash shop pattern) */}
      <div className="relative">
        <div className="relative h-40 overflow-hidden bg-brand-900 sm:h-52 md:h-56">
          <img src={banner} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />
          <div className="absolute right-3 top-3 sm:right-6 sm:top-4">
            <ShareButton name={vendor.name} url={shopPath} />
          </div>
        </div>

        <div className="container-page relative -mt-14 sm:-mt-16">
          <div className="rounded-2xl border border-line bg-white p-4 shadow-lg sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
              <div className="mx-auto h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-4 border-white bg-brand-50 shadow-md sm:mx-0 sm:h-24 sm:w-24">
                <img
                  src={logo}
                  alt={`${vendor.name} logo`}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h1
                    className="text-2xl font-semibold tracking-tight sm:text-3xl"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {vendor.name}
                  </h1>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
                    Verified
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Open
                  </span>
                </div>

                {vendor.tagline && (
                  <p className="mt-1.5 text-sm text-muted">{vendor.tagline}</p>
                )}

                <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-ink-soft sm:justify-start">
                  {avg != null && reviewCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden />
                      {avg.toFixed(1)}
                      <span className="font-normal text-muted">
                        ({reviewCount})
                      </span>
                    </span>
                  )}
                  {location && (
                    <span className="inline-flex items-center gap-1 text-muted">
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      {location}
                    </span>
                  )}
                </p>

                <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <span className="inline-flex items-center rounded-full bg-sand px-3 py-1 text-xs font-medium text-ink-soft">
                    {plural(vendor._count.products, "product")}
                  </span>
                  {vendor.websiteUrl && (
                    <a
                      href={vendor.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-center gap-1 rounded-full bg-sand px-3 py-1 text-xs font-medium text-brand-700 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden />
                      Website
                    </a>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  {!isOwnShop && <MessageVendorButton vendorId={vendor.id} />}
                  <ShareButton
                    name={vendor.name}
                    url={shopPath}
                    label="Share shop"
                    size="sm"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page pt-6">
        <nav className="mb-6 text-sm text-muted" aria-label="Breadcrumb">
          <Link
            href="/vendors"
            className="hover:text-brand-700 hover:underline"
          >
            Shops
          </Link>
          <span className="mx-1.5">/</span>
          <Link
            href="/products"
            className="hover:text-brand-700 hover:underline"
          >
            Products
          </Link>
          <span className="mx-1.5">/</span>
          <span className="text-ink">{vendor.name}</span>
        </nav>

        <nav
          aria-label="Shop sections"
          className="sticky top-16 z-10 -mx-4 mb-6 overflow-x-auto border-b border-line bg-paper/95 px-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-2"
        >
          <ul className="flex gap-1 py-2">
            <li>
              <a
                href="#products"
                className="block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-ink-soft transition hover:bg-white hover:text-brand-700"
              >
                Products
                <span className="ml-1 text-muted">({result.total})</span>
              </a>
            </li>
            <li>
              <a
                href="#about"
                className="block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-ink-soft transition hover:bg-white hover:text-brand-700"
              >
                About
              </a>
            </li>
          </ul>
        </nav>

        <section
          id="products"
          className="scroll-mt-28"
          aria-label={`Products from ${vendor.name}`}
        >
          <h2 className="mb-4 text-xl font-semibold tracking-tight">
            All products
          </h2>
          {result.items.length === 0 ? (
            <EmptyState
              title="No products listed yet"
              description="This shop is preparing its catalog."
            />
          ) : (
            <ProductGrid items={result.items} />
          )}
          <Pagination
            page={result.page}
            pages={result.pages}
            hrefFor={(p) => `/vendors/${slug}?page=${p}`}
          />
        </section>

        <section id="about" className="mt-12 scroll-mt-28">
          <h2 className="mb-4 text-xl font-semibold tracking-tight">
            About this shop
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
              {vendor.description ? (
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                  {vendor.description}
                </p>
              ) : (
                <p className="text-sm text-muted">
                  No description provided yet.
                </p>
              )}
              <dl className="mt-5 space-y-3 text-sm">
                {location && (
                  <div>
                    <dt className="font-medium text-ink">Location</dt>
                    <dd className="mt-0.5 flex items-center gap-1.5 text-muted">
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      Based in {location}
                    </dd>
                  </div>
                )}
                {vendor.supportEmail && (
                  <div>
                    <dt className="font-medium text-ink">Contact</dt>
                    <dd className="mt-0.5">
                      <a
                        href={`mailto:${vendor.supportEmail}`}
                        className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5" aria-hidden />
                        {vendor.supportEmail}
                      </a>
                    </dd>
                  </div>
                )}
                {vendor.websiteUrl && (
                  <div>
                    <dt className="font-medium text-ink">Website</dt>
                    <dd className="mt-0.5">
                      <a
                        href={vendor.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"
                      >
                        <Globe className="h-3.5 w-3.5" aria-hidden />
                        Visit site
                      </a>
                    </dd>
                  </div>
                )}
                {social.length > 0 && (
                  <div>
                    <dt className="font-medium text-ink">Social</dt>
                    <dd className="mt-1.5 flex flex-wrap gap-2">
                      {social.map(([k, u]) => (
                        <a
                          key={k}
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium capitalize text-brand-700 hover:underline"
                        >
                          {k}
                        </a>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold tracking-tight">
                Reach this shop
              </h3>
              <p className="mt-2 text-sm text-muted">
                Ask about products, sizing, or custom orders. Messages go
                straight to the shop owner.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {!isOwnShop && (
                  <MessageVendorButton
                    vendorId={vendor.id}
                    label="Start a chat"
                  />
                )}
                <ShareButton
                  name={vendor.name}
                  url={shopPath}
                  label="Share"
                  size="sm"
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
