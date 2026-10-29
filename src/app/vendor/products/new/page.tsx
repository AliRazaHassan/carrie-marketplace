import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { categoryOptions } from "@/features/catalog/categories";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { getPageSettings } from "@/lib/page-data";
import { PageHeader } from "@/components/ui";
import { ProductEditor } from "@/components/client/product-editor";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  await requireOperatingVendorPage("/vendor/products/new");
  const [categories, settings] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true } }),
    getPageSettings(),
  ]);
  return (
    <div>
      <PageHeader eyebrow={<Link href="/vendor/products" className="hover:underline">← Products</Link>} title="New product" description="Save as a draft first, then submit it for review when it's ready." />
      <ProductEditor categories={categoryOptions(categories).map((c) => ({ id: c.id, name: c.label }))} currency={settings.currency} />
    </div>
  );
}
