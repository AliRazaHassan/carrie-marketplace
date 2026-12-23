import { publishedContent } from "@/features/site-content/service";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPageSettings } from "@/lib/page-data";
import {
  buildPolicyDocs,
  isPolicyKind,
  POLICY_KINDS,
  type PolicyKind,
} from "@/lib/policies";
import { PolicyAccordion } from "@/components/client/policy-accordion";
import { Notice } from "@/components/ui";

const NAV: { kind: PolicyKind; label: string }[] = [
  { kind: "privacy", label: "Privacy" },
  { kind: "terms", label: "Terms" },
  { kind: "shipping", label: "Shipping" },
  { kind: "returns", label: "Returns" },
  { kind: "cookies", label: "Cookies" },
  { kind: "vendor-terms", label: "Vendor terms" },
  { kind: "vendor-returns", label: "Vendor returns" },
];

export function generateStaticParams() {
  return POLICY_KINDS.map((kind) => ({ kind }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ kind: string }>;
}): Promise<Metadata> {
  const kind = (await params).kind;
  if (!isPolicyKind(kind)) return { title: "Policy" };
  const s = await getPageSettings();
  const doc = buildPolicyDocs({
    marketplaceName: s.marketplaceName,
    supportEmail: s.supportEmail,
    returnWindowDays: s.returnWindowDays,
    shippingPolicy: s.shippingPolicy,
    returnPolicy: s.returnPolicy,
  })[kind];
  const saved = await publishedContent<{
    title: string;
    summary: string;
  } | null>(`policy.${kind}`, null);
  return {
    title: saved?.title ?? doc.title,
    description: saved?.summary ?? doc.summary,
    alternates: { canonical: `/policies/${kind}` },
  };
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const kind = (await params).kind;
  if (!isPolicyKind(kind)) notFound();
  const s = await getPageSettings();
  const docs = buildPolicyDocs({
    marketplaceName: s.marketplaceName,
    supportEmail: s.supportEmail,
    returnWindowDays: s.returnWindowDays,
    shippingPolicy: s.shippingPolicy,
    returnPolicy: s.returnPolicy,
  });
  let doc = docs[kind];
  const saved = await publishedContent<{
    title: string;
    summary: string;
    body: string;
    approved: boolean;
  } | null>(`policy.${kind}`, null);
  if (saved)
    doc = {
      ...doc,
      title: saved.title,
      summary: saved.summary,
      updatedLabel: saved.approved
        ? "Published marketplace policy"
        : "Draft · pending owner approval",
      sections: [{ id: "policy", title: saved.title, body: saved.body }],
    };

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(70,130,190,0.12),transparent_55%)]" />
      <div className="container-page relative max-w-4xl py-12 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-600">
          {doc.eyebrow}
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          {doc.title}
        </h1>
        <p className="mt-4 max-w-2xl text-base text-ink-soft sm:text-lg">
          {doc.summary}
        </p>
        <p className="mt-2 text-xs text-muted">{doc.updatedLabel}</p>

        <nav
          aria-label="Policy pages"
          className="mt-8 flex gap-2 overflow-x-auto pb-1"
        >
          {NAV.map((item) => (
            <Link
              key={item.kind}
              href={`/policies/${item.kind}`}
              aria-current={item.kind === kind ? "page" : undefined}
              className={
                item.kind === kind
                  ? "shrink-0 rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                  : "shrink-0 rounded-full border border-line bg-white/70 px-4 py-2 text-sm text-ink-soft hover:border-ink-soft"
              }
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {!saved?.approved && (
          <div className="mt-6">
            <Notice tone="warn" title="Pending counsel review">
              This is operational template wording for the demo marketplace.
              Replace with jurisdiction-specific text approved by the
              marketplace owner’s legal advisor before a real launch.
            </Notice>
          </div>
        )}

        <div className="mt-8">
          <PolicyAccordion sections={doc.sections} />
        </div>

        {doc.footerNote && (
          <p className="mt-6 text-sm text-muted">{doc.footerNote}</p>
        )}

        <p className="mt-10 text-sm text-muted">
          Need help?{" "}
          <Link
            href="/support"
            className="font-medium text-ink underline-offset-2 hover:underline"
          >
            Contact support
          </Link>
          {" · "}
          <a
            href={`mailto:${s.supportEmail}`}
            className="font-medium text-ink underline-offset-2 hover:underline"
          >
            {s.supportEmail}
          </a>
        </p>
      </div>
    </div>
  );
}
