import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { POLICY_KINDS } from "@/lib/policies";
import { EMAIL_DEFAULTS } from "@/features/notifications/editable-templates";
export default function Customize() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Website customization"
        description="Appearance, navigation, policies and transactional email wording. Save drafts, preview and publish when ready."
      />
      <Card title="Brand and navigation">
        <div className="flex flex-wrap gap-5">
          {["appearance", "navigation", "footer"].map((k) => (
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
