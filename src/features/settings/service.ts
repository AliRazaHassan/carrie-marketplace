import { db } from "@/lib/db";
import { env } from "@/lib/env";

export async function getSettings() {
  const existing = await db.appSettings.findUnique({ where: { id: 1 } });
  const target = process.env.RECRUITMENT_TARGET_LOCATION?.trim() || "United States";
  if (existing) {
    // Apply the deployment-level target when the database has no explicit target.
    return existing.recruitmentTargetLocation ? existing : { ...existing, recruitmentTargetLocation: target };
  }
  const e = env();
  return db.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      marketplaceName: e.MARKETPLACE_NAME,
      supportEmail: e.MARKETPLACE_SUPPORT_EMAIL,
      recruitmentCategories: ["wellness", "fitness", "beauty", "home"],
      recruitmentTargetLocation: target,
      recruitmentWeights: {},
      acquisitionConfig: {},
    },
  });
}
