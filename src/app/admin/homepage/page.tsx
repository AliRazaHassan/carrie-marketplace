import Link from "next/link";
import {
  listHeroSlides,
  listHomepageSections,
} from "@/features/homepage-builder/service";
import { Card, Notice, PageHeader } from "@/components/ui";
import { JsonForm, type FormField } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";
const heroFields: FormField[] = [
  { name: "headline", label: "Headline", required: true },
  { name: "subheadline", label: "Subtitle", nullable: true },
  { name: "ctaLabel", label: "Button label", nullable: true },
  { name: "ctaUrl", label: "Button URL", nullable: true },
  {
    name: "desktopImageUrl",
    label: "Desktop image",
    kind: "image",
    nullable: true,
  },
  {
    name: "mobileImageUrl",
    label: "Mobile image",
    kind: "image",
    nullable: true,
  },
  { name: "overlayIntensity", label: "Overlay strength (0–100)", kind: "int" },
  { name: "sortOrder", label: "Display order", kind: "int" },
  { name: "enabled", label: "Enabled", kind: "checkbox" },
];
const sectionFields: FormField[] = [
  { name: "title", label: "Title", required: true },
  { name: "subtitle", label: "Subtitle", nullable: true },
  {
    name: "description",
    label: "Description",
    kind: "textarea",
    nullable: true,
  },
  { name: "ctaLabel", label: "Button label", nullable: true },
  { name: "ctaUrl", label: "Button URL", nullable: true },
  { name: "imageUrl", label: "Section image", kind: "image", nullable: true },
  { name: "sortOrder", label: "Display order", kind: "int" },
  { name: "enabled", label: "Enabled", kind: "checkbox" },
  {
    name: "config.category",
    label: "Product category slug",
    group: "config",
    nullable: true,
  },
  {
    name: "config.query",
    label: "Product search",
    group: "config",
    nullable: true,
  },
  {
    name: "config.limit",
    label: "Product count (1–24)",
    kind: "int",
    group: "config",
  },
  {
    name: "config.source",
    label: "Custom section type",
    group: "config",
    kind: "select",
    options: [
      { value: "content", label: "Text / image" },
      { value: "products", label: "Product shelf" },
    ],
  },
];
export default async function HomepageEditor() {
  const [sections, slides] = await Promise.all([
    listHomepageSections(),
    listHeroSlides(true),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Homepage builder"
        description="Edit sections and hero slides as drafts. Publish the layout to update the storefront."
      />
      <Notice tone="neutral">
        Layout and hero edits remain private until published. Campaigns, journal
        and testimonials are managed separately in{" "}
        <Link href="/admin/content" className="underline">
          Content
        </Link>
        .{" "}
        <Link href="/admin/customize" className="underline">
          Colors, policies and email wording
        </Link>
        .
      </Notice>
      <Link
        href="/?preview=1"
        target="_blank"
        className="inline-block underline"
      >
        Preview homepage draft
      </Link>
      <ActionButton
        url="/api/admin/homepage/sections"
        body={{ action: "publish" }}
        success="Homepage published"
      >
        Publish homepage layout and hero
      </ActionButton>
      <Card title="Hero slides">
        {slides.map((s) => (
          <div key={s.id} className="mb-8 border-b border-line pb-5">
            <JsonForm
              method="PATCH"
              url={`/api/admin/homepage/hero/${s.id}`}
              fields={heroFields}
              initial={
                Object.fromEntries(
                  heroFields.map((f) => [
                    f.name,
                    typeof s[f.name as keyof typeof s] === "boolean"
                      ? s[f.name as keyof typeof s]
                      : String(s[f.name as keyof typeof s] ?? ""),
                  ]),
                ) as Record<string, string | boolean>
              }
              submitLabel="Save slide draft"
              success="Slide draft saved"
            />
            <div className="mt-3">
              <ActionButton
                method="DELETE"
                url={`/api/admin/homepage/hero/${s.id}`}
                success="Slide removed from draft"
              >
                Remove from draft
              </ActionButton>
            </div>
          </div>
        ))}
        <JsonForm
          url="/api/admin/homepage/hero"
          fields={heroFields}
          initial={{ enabled: true, overlayIntensity: "50", sortOrder: "0" }}
          submitLabel="Add hero slide"
          success="Slide added to draft"
          resetOnSuccess
        />
      </Card>
      {sections.map((s) => {
        const config = (s.config ?? {}) as Record<string, unknown>;
        return (
          <Card key={s.id} title={s.title}>
            <JsonForm
              method="PATCH"
              url={`/api/admin/homepage/sections/${s.id}`}
              fields={sectionFields}
              initial={{
                title: s.title,
                subtitle: s.subtitle ?? "",
                description: s.description ?? "",
                ctaLabel: s.ctaLabel ?? "",
                ctaUrl: s.ctaUrl ?? "",
                imageUrl: s.imageUrl ?? "",
                sortOrder: String(s.sortOrder),
                enabled: s.enabled,
                "config.category": String(config.category ?? ""),
                "config.query": String(config.query ?? ""),
                "config.limit": String(config.limit ?? 8),
                "config.source": String(config.source ?? "content"),
              }}
              submitLabel="Save section draft"
              success="Section draft saved"
            />
            <div className="mt-3">
              <ActionButton
                method="DELETE"
                url={`/api/admin/homepage/sections/${s.id}`}
                success="Section removed from draft"
              >
                Remove from draft
              </ActionButton>
            </div>
          </Card>
        );
      })}
      <Card title="Add a section">
        <JsonForm
          url="/api/admin/homepage/sections"
          extra={{ action: "create" }}
          fields={[
            { name: "title", label: "Section title", required: true },
            {
              name: "type",
              label: "Section type",
              kind: "select",
              options: [
                { value: "products", label: "Product shelf" },
                { value: "content", label: "Text / image campaign" },
              ],
            },
          ]}
          submitLabel="Add section draft"
          success="Section added"
          resetOnSuccess
        />
      </Card>
    </div>
  );
}
