/**
 * Open Founding Sellers for public apply (approve commercial + LIVE).
 * Usage: npx tsx scripts/open-founding-campaign.ts
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { FOUNDING_CAMPAIGN_SLUG, PROPOSED_FOUNDING_INCENTIVES } from "@/features/vendor-acquisition/campaigns";

async function main() {
  const campaign = await db.recruitmentCampaign.findUnique({ where: { slug: FOUNDING_CAMPAIGN_SLUG } });
  if (!campaign) throw new Error(`Campaign ${FOUNDING_CAMPAIGN_SLUG} not found — run seed first.`);
  const admin = await db.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("No admin user found.");
  const incentives = Array.isArray(campaign.incentivesJson)
    ? (campaign.incentivesJson as { key: string; label: string; approved: boolean }[]).map((i) => ({ ...i, approved: true }))
    : PROPOSED_FOUNDING_INCENTIVES.map((i) => ({ ...i, approved: true }));
  const updated = await db.recruitmentCampaign.update({
    where: { id: campaign.id },
    data: {
      commercialApproved: true,
      commercialApprovedById: admin.id,
      commercialApprovedAt: new Date(),
      incentivesJson: incentives,
      status: "LIVE",
      landingEnabled: true,
    },
  });
  console.log(JSON.stringify({ ok: true, id: updated.id, status: updated.status, landingEnabled: updated.landingEnabled }));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
