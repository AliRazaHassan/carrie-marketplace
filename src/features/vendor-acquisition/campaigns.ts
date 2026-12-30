import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { countryCode, phoneNumber } from "@/lib/contact-fields";
import { db, isUniqueViolation } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { uniqueSlug } from "@/lib/slug";
import { segmentForScore, scoreLead, DEFAULT_WEIGHTS, type FactorKey } from "./scoring";
import { setContactPermission } from "./compliance";

export const FOUNDING_CAMPAIGN_SLUG = "founding-50-vendors";

export const PROPOSED_FOUNDING_INCENTIVES = [
  { key: "free_setup", label: "Free seller account setup", approved: false },
  { key: "free_catalog", label: "Free initial catalog onboarding", approved: false },
  { key: "zero_commission_90", label: "0% marketplace commission for the first 90 days", approved: false },
  { key: "founding_badge", label: "Founding Seller recognition", approved: false },
  { key: "featured_launch", label: "Featured marketplace placement during launch", approved: false },
  { key: "onboarding_help", label: "Dedicated onboarding assistance", approved: false },
  { key: "no_exclusivity", label: "No exclusivity requirement", approved: false },
];

export async function ensureFoundingCampaign(actor: Actor) {
  const existing = await db.recruitmentCampaign.findUnique({ where: { slug: FOUNDING_CAMPAIGN_SLUG } });
  if (existing) return existing;
  return db.recruitmentCampaign.create({
    data: {
      slug: FOUNDING_CAMPAIGN_SLUG,
      name: "Founding 50 Vendors",
      status: "DRAFT",
      description:
        "Early-partner recruitment for marketplace launch. Incentive terms are proposed drafts until commercially approved.",
      vendorFacingTerms:
        "Proposed Founding Seller terms are subject to written commercial approval. Nothing here is a binding offer until the campaign status is LIVE and terms are marked approved.",
      incentivesJson: PROPOSED_FOUNDING_INCENTIVES,
      commissionRateBps: 0,
      promoDurationDays: 90,
      maxAcceptedVendors: 50,
      featuredPlacement: true,
      exclusivityRequired: false,
      commercialApproved: false,
      landingEnabled: false,
      createdById: actor.userId,
    },
  });
}

export const campaignUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  vendorFacingTerms: z.string().trim().max(20000).nullable().optional(),
  commissionRateBps: z.number().int().min(0).max(10_000).nullable().optional(),
  promoDurationDays: z.number().int().min(0).max(3650).nullable().optional(),
  maxAcceptedVendors: z.number().int().min(1).max(100_000).nullable().optional(),
  allowedCategories: z.array(z.string().trim().max(60)).max(40).optional(),
  featuredPlacement: z.boolean().optional(),
  exclusivityRequired: z.boolean().optional(),
  landingEnabled: z.boolean().optional(),
  startAt: z.string().datetime().nullable().optional(),
  endAt: z.string().datetime().nullable().optional(),
  incentivesJson: z
    .array(z.object({ key: z.string(), label: z.string(), approved: z.boolean() }))
    .max(40)
    .optional(),
  action: z
    .enum(["save", "submit_approval", "approve_commercial", "go_live", "open_applications", "pause", "close"])
    .optional(),
});

export async function updateCampaign(actor: Actor | null, id: string, input: z.infer<typeof campaignUpdateSchema>) {
  const admin = requireAdmin(actor);
  const data = campaignUpdateSchema.parse(input);
  const campaign = await db.recruitmentCampaign.findUnique({ where: { id } });
  if (!campaign) throw notFound("Campaign");

  // Commercial approval covers specific terms. Any material change to a live
  // offer must revoke approval and close applications until Carrie re-approves.
  const changedTerms =
    (data.maxAcceptedVendors !== undefined && data.maxAcceptedVendors !== campaign.maxAcceptedVendors) ||
    (data.allowedCategories !== undefined && JSON.stringify(data.allowedCategories) !== JSON.stringify(campaign.allowedCategories)) ||
    (data.startAt !== undefined && (data.startAt ? new Date(data.startAt).getTime() : null) !== (campaign.startAt?.getTime() ?? null)) ||
    (data.endAt !== undefined && (data.endAt ? new Date(data.endAt).getTime() : null) !== (campaign.endAt?.getTime() ?? null)) ||
    (data.commissionRateBps !== undefined && data.commissionRateBps !== campaign.commissionRateBps) ||
    (data.promoDurationDays !== undefined && data.promoDurationDays !== campaign.promoDurationDays) ||
    (data.featuredPlacement !== undefined && data.featuredPlacement !== campaign.featuredPlacement) ||
    (data.exclusivityRequired !== undefined && data.exclusivityRequired !== campaign.exclusivityRequired) ||
    (data.vendorFacingTerms !== undefined && data.vendorFacingTerms !== campaign.vendorFacingTerms) ||
    (data.incentivesJson !== undefined && JSON.stringify(data.incentivesJson) !== JSON.stringify(campaign.incentivesJson));

  if (changedTerms && ["approve_commercial", "go_live", "open_applications"].includes(data.action ?? ""))
    throw new AppError("CONFLICT", "Save changed terms first, then separately approve and publish the saved version.");
  const patch: Prisma.RecruitmentCampaignUpdateInput = {
    name: data.name,
    description: data.description === undefined ? undefined : data.description,
    vendorFacingTerms: data.vendorFacingTerms === undefined ? undefined : data.vendorFacingTerms,
    commissionRateBps: data.commissionRateBps === undefined ? undefined : data.commissionRateBps,
    promoDurationDays: data.promoDurationDays === undefined ? undefined : data.promoDurationDays,
    maxAcceptedVendors: data.maxAcceptedVendors === undefined ? undefined : data.maxAcceptedVendors,
    allowedCategories: data.allowedCategories,
    featuredPlacement: data.featuredPlacement,
    exclusivityRequired: data.exclusivityRequired,
    landingEnabled: data.landingEnabled,
    startAt: data.startAt === undefined ? undefined : data.startAt ? new Date(data.startAt) : null,
    endAt: data.endAt === undefined ? undefined : data.endAt ? new Date(data.endAt) : null,
    incentivesJson: data.incentivesJson as unknown as Prisma.InputJsonValue | undefined,
  };

  if (data.action === "submit_approval") {
    patch.status = "PENDING_APPROVAL";
  } else if (data.action === "approve_commercial") {
    patch.commercialApproved = true;
    patch.commercialApprovedById = admin.userId;
    patch.commercialApprovedAt = new Date();
    // This explicit administrator action is the commercial approval gate.
    // Do not use it until Carrie has approved the offer.
    const incentives = Array.isArray(campaign.incentivesJson)
      ? (campaign.incentivesJson as { key: string; label: string; approved: boolean }[])
      : PROPOSED_FOUNDING_INCENTIVES;
    patch.incentivesJson = incentives.map((i) => ({ ...i, approved: true })) as unknown as Prisma.InputJsonValue;
    patch.status = "APPROVED";
  } else if (data.action === "open_applications") {
    // Opening a campaign must not silently approve commercial terms.
    if (!campaign.commercialApproved) {
      throw new AppError("FORBIDDEN", "Approve commercial terms with the client before opening applications");
    }
    const approved = Array.isArray(campaign.incentivesJson)
      ? (campaign.incentivesJson as { key: string; label: string; approved: boolean }[]).every((i) => i.approved)
      : false;
    if (!approved) {
      throw new AppError("FORBIDDEN", "Review and approve all published incentives before opening applications");
    }
    patch.status = "LIVE";
    patch.landingEnabled = true;
  } else if (data.action === "go_live") {
    const fresh = await db.recruitmentCampaign.findUniqueOrThrow({ where: { id } });
    if (!fresh.commercialApproved) throw new AppError("FORBIDDEN", "Commercial approval is required before going live");
    if (!Array.isArray(fresh.incentivesJson) || !(fresh.incentivesJson as { approved: boolean }[]).every((i) => i.approved)) {
      throw new AppError("FORBIDDEN", "Incentives must be approved before going live");
    }
    patch.status = "LIVE";
    patch.landingEnabled = true;
  } else if (data.action === "pause") {
    patch.status = "PAUSED";
  } else if (data.action === "close") {
    patch.status = "CLOSED";
    patch.landingEnabled = false;
  }

  if (data.action === "save" && data.landingEnabled === true && !campaign.commercialApproved) {
    throw new AppError("FORBIDDEN", "Commercial approval is required before enabling the public landing page");
  }
  if (changedTerms) {
    patch.commercialApproved = false;
    patch.commercialApprovedById = null;
    patch.commercialApprovedAt = null;
    patch.landingEnabled = false;
    patch.status = "PENDING_APPROVAL";
  }
  const changed = await db.recruitmentCampaign.updateMany({ where: { id, updatedAt: campaign.updatedAt }, data: patch as Prisma.RecruitmentCampaignUpdateManyMutationInput });
  if (!changed.count) throw new AppError("CONFLICT", "Campaign changed; refresh and retry");
  const updated = await db.recruitmentCampaign.findUniqueOrThrow({ where: { id } });
  await audit(db, admin, "acquisition.campaign_update", "RecruitmentCampaign", id, { action: data.action ?? "save" });
  return updated;
}

export async function listCampaigns(actor: Actor | null) {
  requireAdmin(actor);
  return db.recruitmentCampaign.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { leads: true, applications: true } } } });
}

export const publicApplicationSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name").max(120),
  contactName: z.string().trim().min(2, "Enter your name").max(80),
  contactEmail: z.string().trim().email("Enter a valid email address").max(200),
  contactPhone: phoneNumber.optional(),
  websiteUrl: z.string().trim().url("Enter a full website address starting with https://").max(500).optional().or(z.literal("").transform(() => undefined)),
  category: z.string().trim().max(60).optional(),
  country: countryCode.optional(),
  city: z.string().trim().max(80).optional(),
  productSummary: z.string().trim().min(30, "Tell us a little more about what you sell (30+ characters)").max(2000),
  fulfillmentModel: z.enum(["self_ship", "supplier_fulfilled", "mixed", "undecided"]).optional(),
  partnershipInterest: z.enum(["MARKETPLACE_SELLER", "SUPPLIER_FULFILLED", "UNDECIDED"]).default("UNDECIDED"),
  marketingConsent: z.boolean().default(false),
  privacyAccepted: z.literal(true, { error: "Privacy acknowledgment is required" }),
  referralCode: z.string().trim().max(40).optional(),
  campaignSlug: z.string().trim().max(80).optional(),
});

/**
 * Public inbound Become-a-Vendor / Founding Seller application.
 * Creates or updates a lead; never invents commercial metrics.
 */
export async function submitPublicApplication(input: z.input<typeof publicApplicationSchema>, meta: { ip?: string } = {}) {
  const data = publicApplicationSchema.parse(input);
  const campaign = data.campaignSlug
    ? await db.recruitmentCampaign.findUnique({ where: { slug: data.campaignSlug } })
    : await db.recruitmentCampaign.findFirst({ where: { status: "LIVE", landingEnabled: true } });

  if (!campaign || campaign.status !== "LIVE" || !campaign.landingEnabled || !campaign.commercialApproved) {
    throw new AppError("FORBIDDEN", "This campaign is not open for applications yet");
  }
  const now = new Date();
  if ((campaign.startAt && campaign.startAt > now) || (campaign.endAt && campaign.endAt <= now))
    throw new AppError("FORBIDDEN", "Campaign is outside its application window");
  if (campaign.allowedCategories.length && !campaign.allowedCategories.some(c => c.toLowerCase() === data.category?.toLowerCase()))
    throw new AppError("VALIDATION_FAILED", "Choose a category eligible for this campaign");
  if (campaign?.maxAcceptedVendors) {
    const accepted = await db.vendorLead.count({
      where: { campaignId: campaign.id, status: { in: ["APPROVED", "ONBOARDING", "ACTIVE"] } },
    });
    if (accepted >= campaign.maxAcceptedVendors) {
      throw new AppError("CONFLICT", "This campaign has reached its maximum accepted vendors");
    }
  }

  const settings = await db.appSettings.findUnique({ where: { id: 1 } });
  const weights = { ...DEFAULT_WEIGHTS, ...((settings?.recruitmentWeights ?? {}) as Partial<Record<FactorKey, number>>) };
  const targetCategories = Array.isArray(settings?.recruitmentCategories)
    ? (settings!.recruitmentCategories as string[]).filter((x) => typeof x === "string")
    : [];
  const sc = scoreLead(
    {
      text: `${data.businessName} ${data.productSummary} ${data.category ?? ""}`,
      leadCategory: data.category ?? null,
      leadLocation: [data.city, data.country].filter(Boolean).join(", ") || null,
      targetCategories,
      targetLocation: settings?.recruitmentTargetLocation ?? null,
      marketplaceCategories: targetCategories.map((name) => ({ name, productCount: 0 })),
      https: !!data.websiteUrl?.startsWith("https"),
      hasTitle: true,
      hasDescription: true,
      hasViewport: false,
      ecommerceMarkers: [],
      priceMentions: 0,
      hasEmail: true,
      hasContactPage: false,
      hasPhone: !!data.contactPhone,
      fetched: false,
      inboundApplication: true,
    },
    weights,
  );

  let domain: string | null = null;
  if (data.websiteUrl) {
    try {
      domain = new URL(data.websiteUrl).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      domain = null;
    }
  }

  const systemActorId = "public-inbound";
  const lead = await db.$transaction(async (tx) => {
    let existing = domain ? await tx.vendorLead.findUnique({ where: { domain } }) : null;
    if (!existing) {
      existing = await tx.vendorLead.findFirst({
        where: { contactEmail: data.contactEmail.toLowerCase() },
        orderBy: { createdAt: "desc" },
      });
    }

    const leadData = {
      businessName: data.businessName,
      websiteUrl: data.websiteUrl,
      domain,
      sourceUrl: campaign ? `/founding-sellers` : `/sell`,
      sourceType: campaign ? "INBOUND_CAMPAIGN" : "INBOUND_APPLICATION",
      category: data.category,
      location: [data.city, data.country].filter(Boolean).join(", ") || null,
      country: data.country,
      city: data.city,
      contactEmail: data.contactEmail.toLowerCase(),
      phone: data.contactPhone,
      description: data.productSummary.slice(0, 1000),
      score: sc.total,
      scoreBreakdown: sc.factors as unknown as Prisma.InputJsonValue,
      segment: segmentForScore(sc.total),
      status: "INTERESTED" as const,
      outreachEligible: false,
      partnershipModel: data.partnershipInterest,
      campaignId: campaign?.id,
      evidence: [
        {
          field: "inbound_application",
          value: `Submitted by ${data.contactName} <${data.contactEmail}>`,
          sourceUrl: campaign ? `/founding-sellers` : `/sell`,
        },
      ] as unknown as Prisma.InputJsonValue,
    };

    // An anonymous application cannot prove ownership of an existing business.
    // Keep the existing lead, contact details, permissions, and pipeline status intact.
    // Record every submission as its own reviewable application.
    const saved = existing ?? await tx.vendorLead.create({
      data: {
        ...leadData,
        createdById: systemActorId,
        activities: {
          create: {
            type: "INBOUND_APPLICATION",
            body: `Inbound application from ${data.contactName}`,
            metadata: { ip: meta.ip ?? null },
          },
        },
      },
    });
    // A matching website domain without a matching email is not ownership proof.
    const linkedLeadId = existing && existing.contactEmail?.toLowerCase() !== data.contactEmail.toLowerCase()
      ? null
      : saved.id;

    const application = await tx.sellerApplication.create({
      data: {
        campaignId: campaign?.id,
        leadId: linkedLeadId,
        businessName: data.businessName,
        contactName: data.contactName,
        contactEmail: data.contactEmail.toLowerCase(),
        contactPhone: data.contactPhone,
        websiteUrl: data.websiteUrl,
        category: data.category,
        country: data.country,
        city: data.city,
        productSummary: data.productSummary,
        fulfillmentModel: data.fulfillmentModel,
        partnershipInterest: data.partnershipInterest,
        marketingConsent: data.marketingConsent,
        privacyAccepted: data.privacyAccepted,
        referralCode: data.referralCode,
      },
    });

    if (data.referralCode) {
      const ref = await tx.vendorReferral.findUnique({ where: { code: data.referralCode } });
      if (ref && !ref.referredLeadId && linkedLeadId) {
        await tx.vendorReferral.update({ where: { id: ref.id }, data: { referredLeadId: saved.id, status: "ATTRIBUTED" } });
      }
    }

    return { lead: saved, application, isNewLead: !existing };
  });

  // An unauthenticated applicant's checkbox is a preference, not verified mailbox ownership.
  // Preserve application.marketingConsent for human verification; do not grant a send permission.

  return lead;
}

export async function createCampaign(actor: Actor | null, name: string) {
  const admin = requireAdmin(actor);
  const slug = await uniqueSlug(name, async (s) => !!(await db.recruitmentCampaign.findUnique({ where: { slug: s }, select: { id: true } })));
  try {
    const row = await db.recruitmentCampaign.create({
      data: {
        slug,
        name,
        status: "DRAFT",
        incentivesJson: [],
        createdById: admin.userId,
      },
    });
    await audit(db, admin, "acquisition.campaign_create", "RecruitmentCampaign", row.id);
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("CONFLICT", "Campaign slug already exists");
    throw err;
  }
}

// silence unused import warning if setContactPermission unused — keep for API surface
void setContactPermission;
