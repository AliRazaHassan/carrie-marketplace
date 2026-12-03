import { db } from "@/lib/db";
import { JsonForm } from "@/components/client/json-form";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { POLICY_KINDS } from "@/lib/policies";
import { EMAIL_DEFAULTS } from "@/features/notifications/editable-templates";
export default async function Customize() {
  const pages = await db.siteDocument.findMany({
    where: { key: { startsWith: "page." } },
    select: { key: true },
    orderBy: { key: "asc" },
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="Website customization"
        description="Appearance, navigation, policies and transactional email wording. Save drafts, preview and publish when ready."
      />
      <Card title="Brand and navigation">
        <div className="flex flex-wrap gap-5">
          {["appearance", "navigation", "footer", "redirects", "popup"].map((k) => (
            <Link
              key={k}
              href={`/admin/customize/${k}`}
              className="underline capitalize"
            >
              {k}
            </Link>
          ))}
        </div>
      </Card>
      <Card title="Informational pages">
        <ul className="mb-5 space-y-3">
          {pages.map((p) => (
            <li key={p.key}>
              <Link className="underline" href={`/admin/customize/${p.key}`}>
                {p.key.slice(5)} · /pages/{p.key.slice(5)}
              </Link>
            </li>
          ))}
        </ul>
        <JsonForm
          url="/api/admin/pages"
          fields={[
            {
              name: "slug",
              label: "URL slug",
              required: true,
              hint: "For example about-us becomes /pages/about-us",
            },
            { name: "title", label: "Page title", required: true },
            { name: "summary", label: "Summary", kind: "textarea" },
            {
              name: "body",
              label: "Page text",
              kind: "textarea",
              required: true,
            },
          ]}
          submitLabel="Create page draft"
          success="Page draft created. Open its editor to publish."
          resetOnSuccess
        />
      </Card>
      <Card title="Policy pages">
        <div className="flex flex-wrap gap-5">
          {POLICY_KINDS.map((k) => (
            <Link
              key={k}
              href={`/admin/customize/policy.${k}`}
              className="underline capitalize"
            >
              {k.replaceAll("-", " ")}
            </Link>
          ))}
        </div>
      </Card>
      <Card title="Email templates">
        <p className="mb-4"><Link href="/admin/customize/email-branding" className="underline">Email signature and footer</Link> · Emails use your published logo and a soft blue layout.</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {Object.keys(EMAIL_DEFAULTS).map((k) => (
            <li key={k}>
              <Link href={`/admin/customize/mail.${k}`} className="underline">
                {k.replaceAll(".", " · ").replaceAll("_", " ")}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">
          SMTP credentials and sender address are managed in Integrations.
          Published templates apply to newly queued messages.
        </p>
      </Card>
    </div>
  );
}
