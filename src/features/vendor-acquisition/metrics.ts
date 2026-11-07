import type { LeadStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { asStringArray } from "@/lib/json-array";
import { FUNNEL_STAGES, normalizeLeadStatus, PIPELINE_STAGES } from "./pipeline";

async function countWhere(where: Prisma.VendorLeadWhereInput) {
  return db.vendorLead.count({ where });
}

/** All metrics derive from persisted records. Empty databases yield zeros — never fabricated. */
export async function commandCenterMetrics(actor: Actor | null) {
  requireAdmin(actor);

  const [
    total,
    uniqueDomains,
    verified,
    qualified,
    contactable,
    outreachPending,
    contacted,
    interested,
    catalogsRequested,
    catalogsReceived,
    onboarding,
    approved,
    activated,
    rejected,
    firstOrders,
  ] = await Promise.all([
    countWhere({}),
    db.vendorLead.count({ where: { domain: { not: null } } }),
    countWhere({ verificationStatus: { in: ["VERIFIED", "SUPPORTED"] } }),
    countWhere({ status: { in: ["QUALIFIED", "OUTREACH_ELIGIBLE"] } }),
    countWhere({ outreachEligible: true }),
    countWhere({ status: "OUTREACH_ELIGIBLE" }),
    countWhere({ status: { in: ["CONTACTED", "REPLIED"] } }),
    countWhere({ status: { in: ["INTERESTED", "NEGOTIATING"] } }),
    countWhere({ status: "CATALOG_REQUESTED" }),
    countWhere({ status: { in: ["CATALOG_RECEIVED", "VERIFICATION"] } }),
    countWhere({ status: "ONBOARDING" }),
    countWhere({ status: { in: ["APPROVED", "AGREEMENT_PENDING"] } }),
    countWhere({ status: { in: ["ACTIVE", "CONVERTED"] } }),
    countWhere({ status: { in: ["REJECTED", "DO_NOT_CONTACT"] } }),
    // First-order activation: activated vendors that have at least one paid vendor order
    db.vendor.count({
      where: {
        status: { in: ["ACTIVE"] },
        leads: { some: {} },
        vendorOrders: { some: { status: { notIn: ["AWAITING_PAYMENT", "CANCELLED"] } } },
      },
    }),
  ]);

  const byStatus = await db.vendorLead.groupBy({ by: ["status"], _count: true });
  const statusMap = Object.fromEntries(byStatus.map((r) => [normalizeLeadStatus(r.status), r._count])) as Record<string, number>;

  const funnel = FUNNEL_STAGES.map((stage) => {
    const count = stage.statuses.reduce((sum, s) => sum + (statusMap[normalizeLeadStatus(s)] ?? statusMap[s] ?? 0), 0);
    return { key: stage.key, label: stage.label, count, statuses: stage.statuses };
  });

  const bySource = await db.vendorLead.groupBy({ by: ["sourceType"], _count: true });
  const byCategory = await db.vendorLead.groupBy({ by: ["category"], _count: true });

  const draftsSent = await db.outreachDraft.count({ where: { status: "SENT" } });
  const replies = await db.outreachActivity.count({ where: { type: "REPLY_RECEIVED" } });
  const catalogsOk = await db.catalogImport.count({ where: { status: { in: ["APPROVED", "IMPORTED"] } } });
  const catalogsTotal = await db.catalogImport.count();

  const onboardings = await db.vendorOnboarding.findMany({ select: { startedAt: true, completedAt: true } });
  const completedDurations = onboardings
    .filter((o) => o.completedAt)
    .map((o) => o.completedAt!.getTime() - o.startedAt.getTime());
  const avgOnboardingMs = completedDurations.length
    ? Math.round(completedDurations.reduce((a, b) => a + b, 0) / completedDurations.length)
    : null;

  const conversion = (from: number, to: number) => (from > 0 ? Math.round((to / from) * 1000) / 10 : null);

  return {
    overview: {
      totalDiscovered: total,
      uniqueVendors: uniqueDomains,
      verifiedBusinesses: verified,
      qualifiedLeads: qualified,
      contactableLeads: contactable,
      outreachPending,
      contactedLeads: contacted,
      interestedVendors: interested,
      catalogsRequested,
      catalogsReceived,
      vendorsInOnboarding: onboarding,
      approvedVendors: approved,
      activatedVendors: activated,
      vendorsWithFirstOrders: firstOrders,
      rejectedOrDisqualified: rejected,
    },
    funnel,
    analytics: {
      conversionRatePerStage: funnel.map((f, i) => ({
        stage: f.label,
        count: f.count,
        conversionFromPreviousPct: i === 0 ? null : conversion(funnel[i - 1].count, f.count),
      })),
      bySource: bySource.map((r) => ({ source: r.sourceType, count: r._count })),
      byCategory: byCategory
        .filter((r) => r.category)
        .map((r) => ({ category: r.category as string, count: r._count })),
      averageOnboardingDurationMs: avgOnboardingMs,
      vendorAcquisitionCost: null as number | null, // unknown without spend tracking
      outreachResponseRatePct: draftsSent ? conversion(draftsSent, replies) : null,
      catalogAcceptanceRatePct: catalogsTotal ? conversion(catalogsTotal, catalogsOk) : null,
      firstOrderActivationRatePct: activated ? conversion(activated, firstOrders) : null,
      vendorPerformanceAfterOnboarding: {
        note: "Pre-launch: performance reflects only recorded orders for acquisition-linked vendors.",
        activatedVendors: activated,
        withOrders: firstOrders,
      },
    },
    pipelineStages: PIPELINE_STAGES.map((s) => ({ status: s, count: statusMap[s] ?? 0 })),
  };
}

export async function pipelineBoard(actor: Actor | null, opts: { ownerId?: string; q?: string; tag?: string } = {}) {
  requireAdmin(actor);
  const where: Prisma.VendorLeadWhereInput = {
    status: { in: PIPELINE_STAGES as LeadStatus[] },
    ...(opts.ownerId ? { ownerId: opts.ownerId } : {}),
    ...(opts.q
      ? {
          OR: [
            { businessName: { contains: opts.q } },
            { contactEmail: { contains: opts.q } },
            { domain: { contains: opts.q } },
          ],
        }
      : {}),
  };
  const leads = await db.vendorLead.findMany({
    where,
    orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
    take: 500,
    select: {
      id: true,
      businessName: true,
      status: true,
      score: true,
      segment: true,
      category: true,
      sourceType: true,
      ownerId: true,
      tags: true,
      contactEmail: true,
      followUpAt: true,
      updatedAt: true,
    },
  });
  const filtered = opts.tag
    ? leads.filter((l) => asStringArray(l.tags).includes(opts.tag!))
    : leads;
  const columns = PIPELINE_STAGES.map((status) => ({
    status,
    leads: filtered.filter((l) => normalizeLeadStatus(l.status) === status),
  }));
  return { columns, total: leads.length };
}
