import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { JsonForm } from "@/components/client/json-form";
import { ActionButton } from "@/components/client/action-button";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageActor("/admin/acquisition/campaigns", "ADMIN");
  const { id } = await params;
  const campaign = await db.recruitmentCampaign.findUnique({ where: { id }, include: { _count: { select: { leads: true, applications: true } } } });
  if (!campaign) notFound();
  const url = `/api/admin/acquisition/campaigns/${campaign.id}`;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={<Link href="/admin/acquisition/campaigns" className="hover:underline">← Campaigns</Link>} title={campaign.name} description={campaign.slug} actions={<StatusBadge status={campaign.status} />} />
      {campaign.status === "LIVE" && campaign.landingEnabled ? (
        <Notice tone="ok" title="Applications open">
          Public apply is live at <Link href="/founding-sellers#apply" className="underline">/founding-sellers</Link>. Use Pause to close inbound without deleting the campaign.
        </Notice>
      ) : (
        <Notice tone="warn" title="Applications closed">
          Status is {campaign.status}. First confirm Carrie approved the commercial offer, then click <strong>Approve commercial terms</strong>, followed by <strong>Open applications</strong>.
        </Notice>
      )}
      <Card title="Controls">
        <div className="mb-4 flex flex-wrap gap-2">
          <ActionButton
            url={url}
            body={{ action: "open_applications" }}
            variant="primary"
            disabled={!campaign.commercialApproved}
            disabledReason="Obtain Carrie’s commercial approval first"
            success="Applications open"
            confirm={{
              title: "Open public applications?",
              message: "This opens the public application form using already-approved commercial terms. It does not approve any new incentives.",
              confirmLabel: "Open applications",
            }}
          >
            Open applications
          </ActionButton>
          <ActionButton url={url} body={{ action: "submit_approval" }} success="Submitted for approval">Submit for approval</ActionButton>
          <ActionButton url={url} body={{ action: "approve_commercial" }} success="Commercially approved" confirm={{ title: "Confirm Carrie approved these commercial terms", message: "Only proceed after the client has explicitly approved the proposed 0% commission period and all listed seller benefits. This marks the incentives commercially approved.", confirmLabel: "Confirm approval" }}>Approve commercial terms</ActionButton>
          <ActionButton url={url} body={{ action: "go_live" }} success="Campaign live" disabled={!campaign.commercialApproved} disabledReason="Approve commercial terms first">Go live</ActionButton>
          <ActionButton url={url} body={{ action: "pause" }} success="Paused">Pause</ActionButton>
          <ActionButton url={url} body={{ action: "close" }} variant="danger" success="Closed">Close</ActionButton>
        </div>
        <JsonForm url={url} columns={2} extra={{ action: "save" }} fields={[
          { name: "name", label: "Name", required: true },
          { name: "commissionRateBps", label: "Promo commission (basis points)", kind: "int", nullable: true },
          { name: "promoDurationDays", label: "Promo duration (days)", kind: "int", nullable: true },
          { name: "maxAcceptedVendors", label: "Max accepted vendors", kind: "int", nullable: true },
          { name: "landingEnabled", label: "Landing enabled", kind: "checkbox" },
          { name: "featuredPlacement", label: "Featured placement", kind: "checkbox" },
          { name: "exclusivityRequired", label: "Exclusivity required", kind: "checkbox" },
          { name: "description", label: "Internal description", kind: "textarea", wide: true },
          { name: "vendorFacingTerms", label: "Vendor-facing terms", kind: "textarea", wide: true },
        ]} initial={{
          name: campaign.name,
          commissionRateBps: campaign.commissionRateBps?.toString() ?? "",
          promoDurationDays: campaign.promoDurationDays?.toString() ?? "",
          maxAcceptedVendors: campaign.maxAcceptedVendors?.toString() ?? "",
          landingEnabled: campaign.landingEnabled,
          featuredPlacement: campaign.featuredPlacement,
          exclusivityRequired: campaign.exclusivityRequired,
          description: campaign.description ?? "",
          vendorFacingTerms: campaign.vendorFacingTerms ?? "",
        }} submitLabel="Save campaign" success="Saved" />
      </Card>
      <p className="text-sm text-muted">{campaign._count.leads} leads · {campaign._count.applications} applications · Public page: <Link href="/founding-sellers" className="underline">/founding-sellers</Link></p>
    </div>
  );
}
