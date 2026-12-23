import type { Metadata } from "next";
import { db } from "@/lib/db";
import { categoryOptions } from "@/features/catalog/categories";
import { searchProducts } from "@/features/catalog/service";
import { productSearchSchema } from "@/features/catalog/schemas";
import { first } from "@/lib/page-data";
import { CatalogView } from "@/components/client/catalog-view";
import { ButtonLink, EmptyState, Pagination } from "@/components/ui";
import { FilterForm } from "@/components/client/filter-form";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const slug = first((await searchParams).category);
  const category = slug ? await db.category.findFirst({ where: { slug, isActive: true }, select: { slug: true, name: true } }) : null;
  // Filters, sorting and searches all point at the category (or full catalog) they narrow down.
  return category
    ? { title: category.name, alternates: { canonical: `/products?category=${category.slug}` } }
    : { title: "Shop all products", alternates: { canonical: "/products" } };
}

export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const toCents = (v?: string) => (v && /^\d+(\.\d{1,2})?$/.test(v) ? String(Math.round(Number(v) * 100)) : undefined);
  const parsed = productSearchSchema.safeParse({
    q: first(sp.q) || undefined,
    category: first(sp.category) || undefined,
    vendor: first(sp.vendor) || undefined,
    minPrice: toCents(first(sp.min)),
    maxPrice: toCents(first(sp.max)),
    inStock: first(sp.inStock) || undefined,
    sort: first(sp.sort) || undefined,
    page: first(sp.page) || undefined,
  });
  const params = parsed.success ? parsed.data : productSearchSchema.parse({});
  const [result, categories, vendors] = await Promise.all([
    searchProducts(params),
    db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, slug: true, name: true, parentId: true } }),
    db.vendor.findMany({ where: { status: { in: ["APPROVED", "ACTIVE"] } }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);
  const activeCat = categories.find((c) => c.slug === params.category);
  const heading = params.q ? `Results for “${params.q}”` : activeCat?.name ?? "All products";

  const hrefFor = (page: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== "page") u.set(k, v);
    u.set("page", String(page));
    return `/products?${u}`;
  };

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-semibold">{heading}</h1>
          <p className="mt-1 text-sm text-muted" data-testid="result-count">{result.total} {result.total === 1 ? "product" : "products"}</p>
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
        <aside>
          <FilterForm
            categories={categoryOptions(categories).map((c) => ({ value: c.slug, label: c.label }))}
            vendors={vendors.map((v) => ({ value: v.slug, label: v.name }))}
            initial={{ q: params.q ?? "", category: params.category ?? "", vendor: params.vendor ?? "", min: first(sp.min) ?? "", max: first(sp.max) ?? "", inStock: !!params.inStock, sort: params.sort }}
          />
        </aside>
        <section aria-label="Products">
          {!parsed.success && <p className="mb-4 text-sm text-danger-600">Some filters were invalid and have been ignored.</p>}
          {result.items.length === 0 ? (
            <EmptyState title="No products match" description="Try a different search, remove a filter, or ask the shopping assistant for ideas." action={<ButtonLink href="/products" variant="secondary">Clear filters</ButtonLink>} />
          ) : (
            <>
              <CatalogView items={result.items} />
              <Pagination page={result.page} pages={result.pages} hrefFor={hrefFor} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
