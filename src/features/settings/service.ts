import type { MarketplaceSettings, Prisma } from "@prisma/client";
import { z } from "zod";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { db, type DbClient } from "@/lib/db";
import { asStringArray } from "@/lib/json-array";

export type SettingsView = Omit<MarketplaceSettings, "recruitmentCategories" | "recruitmentWeights"> & {
  recruitmentCategories: string[];
  recruitmentWeights: Record<string, number>;
};

/**
 * Development defaults. Every value here is a placeholder pending the client's
 * confirmed business configuration (brand name, shipping, tax, policies).
 */
export const DEFAULT_SETTINGS = {
  id: 1,
  marketplaceName: "Abundance Exchange",
  tagline: "Health, wellness & fitness bestsellers from independent makers.",
  supportEmail: "support@example.com",
  currency: "USD",
  shippingFlatPerVendorCents: 599,
  freeShippingThresholdCents: 7500,
  taxRateBps: 0,
  requireProductModeration: true,
  payoutHoldDays: 7,
  minimumPayoutCents: 2500,
  lowStockThreshold: 5,
  reservationMinutes: 30,
  returnWindowDays: 30,
  shippingPolicy:
    "Each shop ships its own items separately. A flat shipping fee applies per vendor in the cart unless that vendor's subtotal meets the free-shipping threshold. Tracking is added by the selling shop after fulfilment. Draft template — replace with counsel-approved wording before launch.",
  returnPolicy:
    "Eligible items may be returned within the marketplace return window unless a listing states a lawful product-specific rule. Start a return from your order page; the selling shop reviews the request. Defective or misdescribed items are refunded or replaced. Draft template — replace with counsel-approved wording before launch.",
  heroHeadline: "Feel better. Move better. Shop bestsellers.",
  heroSubheadline: "Recovery tools, home fitness and daily wellness picks that shoppers actually reorder — from reviewed independent brands.",
  aiAssistantEnabled: true,
  aiDailyMessageLimit: 500,
  aiPerClientHourlyLimit: 30,
  aiSystemNote: null,
  recruitmentCategories: [] as Prisma.InputJsonValue,
  recruitmentTargetLocation: null,
  recruitmentWeights: {} as Prisma.InputJsonValue,
  acquisitionConfig: {} as Prisma.InputJsonValue,
};

function toSettingsView(row: MarketplaceSettings): SettingsView {
  const weights = row.recruitmentWeights;
  return {
    ...row,
    recruitmentCategories: asStringArray(row.recruitmentCategories),
    recruitmentWeights: weights && typeof weights === "object" && !Array.isArray(weights) ? (weights as Record<string, number>) : {},
  };
}

export async function getSettings(client: DbClient = db): Promise<SettingsView> {
  const existing = await client.marketplaceSettings.findUnique({ where: { id: 1 } });
  if (existing) return toSettingsView(existing);
  const created = await client.marketplaceSettings.upsert({ where: { id: 1 }, update: {}, create: DEFAULT_SETTINGS });
  return toSettingsView(created);
}

export const settingsUpdateSchema = z
  .object({
    marketplaceName: z.string().trim().min(2).max(80),
    tagline: z.string().trim().max(160),
    supportEmail: z.string().trim().email(),
    shippingFlatPerVendorCents: z.number().int().min(0).max(100_000),
    freeShippingThresholdCents: z.number().int().min(0).max(10_000_000).nullable(),
    taxRateBps: z.number().int().min(0).max(5_000),
    requireProductModeration: z.boolean(),
    payoutHoldDays: z.number().int().min(0).max(120),
    minimumPayoutCents: z.number().int().min(0).max(10_000_000),
    lowStockThreshold: z.number().int().min(0).max(1000),
    reservationMinutes: z.number().int().min(5).max(1440),
    returnWindowDays: z.number().int().min(0).max(365),
    shippingPolicy: z.string().trim().min(10).max(5000),
    returnPolicy: z.string().trim().min(10).max(5000),
    heroHeadline: z.string().trim().min(5).max(120),
    heroSubheadline: z.string().trim().max(300),
    aiAssistantEnabled: z.boolean(),
    aiDailyMessageLimit: z.number().int().min(0).max(100_000),
    aiPerClientHourlyLimit: z.number().int().min(1).max(1000),
    aiSystemNote: z.string().trim().max(1000).nullable(),
    recruitmentCategories: z.array(z.string().trim().min(2).max(60)).max(30),
    recruitmentTargetLocation: z.string().trim().max(120).nullable(),
    recruitmentWeights: z.record(
      z.enum([
        "category",
        "productFit",
        "websiteQuality",
        "catalog",
        "location",
        "contact",
        "differentiation",
        "productDemand",
        "marginPotential",
        "inventoryFulfillment",
        "partnershipReadiness",
        "catalogQuality",
        "digitalDistribution",
      ]),
      z.number().int().min(0).max(100),
    ),
  })
  .partial();

export async function updateSettings(actor: Actor | null, input: z.infer<typeof settingsUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = settingsUpdateSchema.parse(input);
  await getSettings();
  const updated = await db.marketplaceSettings.update({ where: { id: 1 }, data });
  await audit(db, admin, "settings.update", "MarketplaceSettings", "1", { fields: Object.keys(data) });
  return updated;
}
