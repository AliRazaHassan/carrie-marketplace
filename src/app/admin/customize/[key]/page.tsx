import { emailBrandingSchema } from "@/features/notifications/email-branding";
import { appUrl } from "@/lib/env";
import { appearanceSchema } from "@/features/site-content/schemas";
import { EMAIL_BRANDING } from "@/features/notifications/email-design";
import Link from "next/link";
import { db } from "@/lib/db";
import { contentSchema } from "@/features/site-content/service";
import {
  APPEARANCE,
  HEADER_LINKS,
  FOOTER_LINKS,
  linkFields,
} from "@/features/site-content/schemas";
import {
  EMAIL_DEFAULTS,
  templateVariables,
} from "@/features/notifications/editable-templates";
import { buildPolicyDocs, type PolicyKind } from "@/lib/policies";
import { getPageSettings } from "@/lib/page-data";
import { Card, PageHeader } from "@/components/ui";
import {
  DocumentEditor,
  type EditorField,
} from "@/components/client/document-editor";
export default async function EditContent({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  contentSchema(key);
  const doc = await db.siteDocument.findUnique({ where: { key } });
  let initial: Record<string, unknown> = {};
  let fields: EditorField[] = [];
  let variables: string[] = [];
  if (key === "email-branding") {
    initial = EMAIL_BRANDING;
    fields = [
      { name: "closing", label: "Signature closing" },
      { name: "signatureName", label: "Signature name", hint: "Leave blank to use The [marketplace name] Team." },
      { name: "signatureRole", label: "Team or role" },
      { name: "footerNote", label: "Email footer note", kind: "textarea" },
    ];
  } else if (key === "redirects") {
    fields = Array.from({ length: 10 }, (_, i) => [
      {
        name: `from${i + 1}`,
        label: `Old path ${i + 1}`,
        hint: "Only missing public pages redirect; use /old-path.",
      },
      {
        name: `to${i + 1}`,
        label: `New path ${i + 1}`,
        hint: "Use a destination on this site such as /products/new-slug.",
      },
    ]).flat();
  } else if (key.startsWith("page.")) {
    initial = { title: "New page", summary: "", body: "", imageUrl: "" };
    fields = [
      { name: "title", label: "Page title" },
      { name: "summary", label: "Summary", kind: "textarea" },
      { name: "body", label: "Page text", kind: "textarea" },
      { name: "imageUrl", label: "Cover image", kind: "image" },
    ];
  } else if (key === "appearance") {
    initial = APPEARANCE;
    fields = [
      { name: "background", label: "Page background", kind: "color" },
      { name: "band", label: "Section background", kind: "color" },
      { name: "border", label: "Border color", kind: "color" },
      { name: "logoUrl", label: "Marketplace logo", kind: "image" },
      {
        name: "showTestimonials",
        label:
          "Show testimonials (enable only after verifying customer quotes)",
        kind: "checkbox",
      },
    ];
  } else if (key === "navigation" || key === "footer") {
    initial = linkFields(key === "navigation" ? HEADER_LINKS : FOOTER_LINKS);
    fields = Array.from({ length: 10 }, (_, i) => [
      { name: `label${i + 1}`, label: `Link ${i + 1} label` },
      {
        name: `href${i + 1}`,
        label: `Link ${i + 1} URL`,
        hint: "Leave both fields blank to remove a link. Use /path or https://.",
      },
    ]).flat();
  } else if (key.startsWith("mail.")) {
    initial = EMAIL_DEFAULTS[key.slice(5) as keyof typeof EMAIL_DEFAULTS];
    variables = templateVariables(key.slice(5));
    fields = [
      { name: "subject", label: "Email subject" },
      { name: "body", label: "Message text (automatically styled in the branded email)", kind: "textarea" },
    ];
  } else {
    const s = await getPageSettings();
    const policy = buildPolicyDocs(s)[key.slice(7) as PolicyKind];
    initial = {
      title: policy.title,
      summary: policy.summary,
      body: policy.sections.map((x) => `${x.title}\n${x.body}`).join("\n\n"),
      approved: false,
    };
    fields = [
      { name: "title", label: "Page title" },
      { name: "summary", label: "Summary", kind: "textarea" },
      { name: "body", label: "Policy text", kind: "textarea" },
      {
        name: "approved",
        label: "Owner has reviewed and approved this policy for publication",
        kind: "checkbox",
      },
    ];
  }
  const settings = await getPageSettings();
  const [appearanceDoc, brandingDoc] = await Promise.all([
    db.siteDocument.findUnique({ where: { key: "appearance" } }),
    db.siteDocument.findUnique({ where: { key: "email-branding" } }),
  ]);
  const appearance = appearanceSchema.safeParse(appearanceDoc?.publishedJson);
  const branding = emailBrandingSchema.safeParse(brandingDoc?.publishedJson);
  return (
    <div className="space-y-5">
      <Link href="/admin/customize" className="underline">
        All customization
      </Link>
      <PageHeader
        title={key.replaceAll(".", " · ")}
        description="Edits stay private until published. Publication records an audit entry and retains the previous version."
      />
      <Card>
        <DocumentEditor
          key={`${key}-${doc?.revision ?? 0}`}
          docKey={key}
          initial={(doc?.draftJson ?? initial) as Record<string, unknown>}
          revision={doc?.revision ?? 0}
          fields={fields}
          variables={variables}
          canRestore={!!doc?.previousJson}
          defaultTestEmail={settings.supportEmail}
          emailDesign={{ marketplace: settings.marketplaceName, supportEmail: settings.supportEmail, website: appUrl(), logoUrl: appearance.success ? appearance.data.logoUrl : APPEARANCE.logoUrl, branding: branding.success ? branding.data : EMAIL_BRANDING }}
        />
      </Card>
    </div>
  );
}
