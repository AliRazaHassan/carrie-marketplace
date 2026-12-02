import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getPageSettings } from "@/lib/page-data";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm, type FormField } from "@/components/client/json-form";

export const metadata: Metadata = { title: "Homepage & content" };

const promoFields: FormField[] = [
  {
    name: "imageUrl",
    label: "Campaign image",
    kind: "image",
    nullable: true,
    wide: true,
  },
  { name: "title", label: "Title", required: true },
  { name: "body", label: "Text", kind: "textarea", required: true, wide: true },
  { name: "ctaLabel", label: "Button label", nullable: true },
  {
    name: "ctaUrl",
    label: "Button link",
    nullable: true,
    hint: "Path like /products or https URL",
  },
  { name: "sortOrder", label: "Order (0 first)", kind: "int" },
  { name: "isActive", label: "Show on homepage", kind: "checkbox" },
];

const testimonialFields: FormField[] = [
  {
    name: "quote",
    label: "Quote",
    kind: "textarea",
    required: true,
    wide: true,
  },
  { name: "authorName", label: "Author name", required: true },
  { name: "authorRole", label: "Role / location", nullable: true },
  { name: "rating", label: "Rating (1–5)", kind: "int" },
  { name: "sortOrder", label: "Order (0 first)", kind: "int" },
  { name: "isActive", label: "Show on homepage", kind: "checkbox" },
];

const blogFields: FormField[] = [
  { name: "title", label: "Title", required: true, wide: true },
  {
    name: "slug",
    label: "Slug (optional)",
    nullable: true,
    hint: "Leave blank to auto-generate",
  },
  {
    name: "excerpt",
    label: "Excerpt",
    kind: "textarea",
    required: true,
    wide: true,
  },
  {
    name: "body",
    label: "Body",
    kind: "textarea",
    required: true,
    wide: true,
    hint: "Separate paragraphs with a blank line",
  },
  {
    name: "coverUrl",
    label: "Cover photo",
    kind: "image",
    nullable: true,
    wide: true,
  },
  { name: "authorName", label: "Author" },
  { name: "sortOrder", label: "Order", kind: "int" },
  { name: "published", label: "Published (show on site)", kind: "checkbox" },
];

const heroFields: FormField[] = [
  { name: "marketplaceName", label: "Marketplace name", required: true },
  { name: "tagline", label: "Tagline", required: true, wide: true },
  { name: "heroHeadline", label: "Hero headline", required: true, wide: true },
  {
    name: "heroSubheadline",
    label: "Hero subheadline",
    kind: "textarea",
    required: true,
    wide: true,
  },
];

export default async function AdminContent() {
  const [promos, testimonials, blogs, settings] = await Promise.all([
    db.promoBlock.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    db.testimonial.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    db.blogPost.findMany({
      orderBy: [
        { sortOrder: "asc" },
        { publishedAt: "desc" },
        { createdAt: "desc" },
      ],
    }),
    getPageSettings(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Homepage & content"
        description={
          <>
            Edit hero, promos, testimonials and blogs shown on the storefront.
            Featured products are toggled in{" "}
            <Link href="/admin/products" className="underline">
              Products
            </Link>
            . Shopping chat:{" "}
            <Link href="/admin/chat" className="underline">
              Chat inbox
            </Link>
            .
          </>
        }
      />

      <Card title="Hero (homepage)">
        <JsonForm
          method="PATCH"
          url="/api/admin/settings"
          columns={2}
          fields={heroFields}
          initial={{
            marketplaceName: settings.marketplaceName,
            tagline: settings.tagline,
            heroHeadline: settings.heroHeadline,
            heroSubheadline: settings.heroSubheadline,
          }}
          submitLabel="Save hero"
          success="Hero saved"
        />
      </Card>

      <Card title="Promo blocks">
        {promos.length === 0 ? (
          <EmptyState
            title="No promo blocks"
            description="Add one below to highlight a campaign on the homepage."
          />
        ) : (
          <ul className="space-y-4">
            {promos.map((p) => (
              <li key={p.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge
                    status={p.isActive ? "ACTIVE" : "INACTIVE"}
                    label={p.isActive ? "Visible" : "Hidden"}
                  />
                  <ActionButton
                    method="DELETE"
                    url={`/api/admin/promos/${p.id}`}
                    variant="danger"
                    success="Promo deleted"
                    confirm={{
                      title: "Delete this promo?",
                      message: "Removed from the homepage immediately.",
                      confirmLabel: "Delete",
                    }}
                  >
                    Delete
                  </ActionButton>
                </div>
                <JsonForm
                  method="PATCH"
                  url={`/api/admin/promos/${p.id}`}
                  columns={2}
                  fields={promoFields}
                  initial={{
                    imageUrl: p.imageUrl ?? "",
                    title: p.title,
                    body: p.body,
                    ctaLabel: p.ctaLabel ?? "",
                    ctaUrl: p.ctaUrl ?? "",
                    sortOrder: String(p.sortOrder),
                    isActive: p.isActive,
                  }}
                  submitLabel="Save"
                  success="Promo saved"
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add promo block">
        <JsonForm
          url="/api/admin/promos"
          columns={2}
          fields={promoFields}
          initial={{ sortOrder: "0", isActive: true }}
          submitLabel="Add promo"
          success="Promo added"
          resetOnSuccess
        />
      </Card>

      <Card title="Testimonials">
        {testimonials.length === 0 ? (
          <EmptyState
            title="No testimonials"
            description="Add customer quotes for the homepage social-proof section."
          />
        ) : (
          <ul className="space-y-4">
            {testimonials.map((t) => (
              <li key={t.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge
                    status={t.isActive ? "ACTIVE" : "INACTIVE"}
                    label={t.isActive ? "Visible" : "Hidden"}
                  />
                  <ActionButton
                    method="DELETE"
                    url={`/api/admin/testimonials/${t.id}`}
                    variant="danger"
                    success="Deleted"
                    confirm={{
                      title: "Delete testimonial?",
                      message: "This quote will leave the homepage.",
                      confirmLabel: "Delete",
                    }}
                  >
                    Delete
                  </ActionButton>
                </div>
                <JsonForm
                  method="PATCH"
                  url={`/api/admin/testimonials/${t.id}`}
                  columns={2}
                  fields={testimonialFields}
                  initial={{
                    quote: t.quote,
                    authorName: t.authorName,
                    authorRole: t.authorRole ?? "",
                    rating: String(t.rating),
                    sortOrder: String(t.sortOrder),
                    isActive: t.isActive,
                  }}
                  submitLabel="Save"
                  success="Testimonial saved"
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add testimonial">
        <JsonForm
          url="/api/admin/testimonials"
          columns={2}
          fields={testimonialFields}
          initial={{ rating: "5", sortOrder: "0", isActive: true }}
          submitLabel="Add testimonial"
          success="Testimonial added"
          resetOnSuccess
        />
      </Card>

      <Card
        title="Blog posts"
        action={
          <Link
            href="/blog"
            className="text-sm font-medium text-brand-700 hover:underline"
            target="_blank"
          >
            View /blog
          </Link>
        }
      >
        {blogs.length === 0 ? (
          <EmptyState
            title="No blog posts"
            description="Publish wellness guides and product stories."
          />
        ) : (
          <ul className="space-y-4">
            {blogs.map((b) => (
              <li key={b.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status={b.published ? "PUBLISHED" : "DRAFT"}
                      label={b.published ? "Published" : "Draft"}
                    />
                    <code className="text-xs text-muted">/blog/{b.slug}</code>
                  </div>
                  <ActionButton
                    method="DELETE"
                    url={`/api/admin/blogs/${b.id}`}
                    variant="danger"
                    success="Post deleted"
                    confirm={{
                      title: "Delete blog post?",
                      message: "This cannot be undone.",
                      confirmLabel: "Delete",
                    }}
                  >
                    Delete
                  </ActionButton>
                </div>
                <JsonForm
                  method="PATCH"
                  url={`/api/admin/blogs/${b.id}`}
                  columns={2}
                  fields={blogFields}
                  initial={{
                    title: b.title,
                    slug: b.slug,
                    excerpt: b.excerpt,
                    body: b.body,
                    coverUrl: b.coverUrl ?? "",
                    authorName: b.authorName,
                    sortOrder: String(b.sortOrder),
                    published: b.published,
                  }}
                  submitLabel="Save post"
                  success="Blog saved"
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add blog post">
        <JsonForm
          url="/api/admin/blogs"
          columns={2}
          fields={blogFields}
          initial={{
            authorName: "Abundance Exchange",
            sortOrder: "0",
            published: true,
          }}
          submitLabel="Publish post"
          success="Blog created"
          resetOnSuccess
        />
      </Card>
    </div>
  );
}
