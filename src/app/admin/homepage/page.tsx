import type { Metadata } from "next";
import Link from "next/link";
import { listHeroSlides, listHomepageSections } from "@/features/homepage-builder/service";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { HomepageBuilderClient } from "@/components/client/homepage-builder";

export const metadata: Metadata = { title: "Homepage builder" };

export default async function AdminHomepageBuilderPage() {
  const [sections, slides] = await Promise.all([listHomepageSections(), listHeroSlides(true)]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Homepage builder"
        description={
          <>
            Enable, rename and reorder storefront sections. Promo/testimonial/blog content still edits under{" "}
            <Link href="/admin/content" className="underline">
              Homepage content
            </Link>
            .
          </>
        }
      />
      <Card title="Hero slides">
        <HomepageBuilderClient mode="hero" slides={slides.map((s) => ({ ...s, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() }))} sections={[]} />
      </Card>
      <Card
        title={
          <span className="flex items-center gap-2">
            Sections <StatusBadge status={`${sections.filter((s) => s.enabled).length} on`} />
          </span>
        }
      >
        <HomepageBuilderClient
          mode="sections"
          sections={sections.map((s) => ({
            id: s.id,
            key: s.key,
            title: s.title,
            subtitle: s.subtitle,
            enabled: s.enabled,
            sortOrder: s.sortOrder,
          }))}
          slides={[]}
        />
      </Card>
    </div>
  );
}
