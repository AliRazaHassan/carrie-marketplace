import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { db } from "@/lib/db";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { onboardingExplain } from "@/features/vendor-acquisition/onboarding";
import { enqueueAgentJob } from "@/features/vendor-acquisition/agents";

const schema = z.object({
  message: z.string().trim().min(2).max(500),
});

/** Read-mostly concierge over real acquisition data. Write ops stay approval-gated. */
export const POST = api(async ({ actor, req }) => {
  requireAdmin(actor);
  const { message } = await parseJson(req, schema);
  const q = message.toLowerCase();

  if (/waiting for approval|pending approval/.test(q)) {
    const leads = await db.vendorLead.findMany({
      where: { status: { in: ["AGREEMENT_PENDING", "APPROVED", "VERIFICATION"] } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, businessName: true, status: true, score: true },
    });
    return { reply: leads.length ? `Found ${leads.length} vendor(s) in approval-related stages.` : "No vendors currently waiting in approval stages.", leads };
  }

  if (/without completed catalog|missing catalog|no catalog/.test(q)) {
    const leads = await db.vendorLead.findMany({
      where: { status: { in: ["APPROVED", "ONBOARDING", "ACTIVE"] }, catalogImports: { none: { status: { in: ["APPROVED", "IMPORTED"] } } } },
      take: 20,
      select: { id: true, businessName: true, status: true },
    });
    return { reply: leads.length ? `${leads.length} approved/onboarding vendor(s) lack an approved catalog import.` : "No approved vendors are missing catalog imports.", leads };
  }

  if (/activation rate|best.*source|source.*activation/.test(q)) {
    const metrics = await commandCenterMetrics(actor);
    return { reply: "Recruitment by source (persisted counts only):", sources: metrics.analytics.bySource, activation: metrics.analytics.firstOrderActivationRatePct };
  }

  if (/margin.*below|below.*margin|below 20/.test(q)) {
    const partnerships = await db.supplierPartnership.findMany({
      where: { minimumMarginBps: { lt: 2000 } },
      include: { lead: { select: { id: true, businessName: true } } },
      take: 50,
    });
    return {
      reply: partnerships.length
        ? `${partnerships.length} supplier partnership(s) have minimumMarginBps below 20%.`
        : "No supplier partnerships currently define a minimum margin below 20%.",
      partnerships,
    };
  }

  if (/prepare.*draft|recruitment draft/.test(q)) {
    const leads = await db.vendorLead.findMany({
      where: { status: { in: ["QUALIFIED", "OUTREACH_ELIGIBLE"] }, outreachEligible: true },
      orderBy: { score: "desc" },
      take: 10,
      select: { id: true, businessName: true, score: true },
    });
    return {
      reply: leads.length
        ? `Here are up to 10 outreach-eligible qualified leads. Generate drafts from each lead page — sending still requires human approval.`
        : "No outreach-eligible qualified leads yet. Record consent and qualify leads first.",
      leads,
    };
  }

  if (/find .*vendor|discover|promising|search for .*shop/.test(q)) {
    // Accept an explicit category and location only. An unstructured message
    // must never produce a bogus queued job that fails schema validation.
    const match = message.match(/(?:find|discover|search for)\s+(.{2,80}?)\s+(?:vendors?|suppliers?|shops?|stores?)\s+(?:in|near)\s+(.{2,80})/i);
    if (!match) {
      return {
        reply: "To search real California businesses, ask 'Find beauty vendors in Los Angeles' or open Discover vendors and select a category and city. I won't invent businesses.",
      };
    }
    const category = match[1].replace(/^(?:some|local|california)\s+/i, "").trim();
    const city = match[2].replace(/[.!?]+$/, "").replace(/,?\s*(?:california|ca|usa|united states)$/i, "").trim();
    if (!category || !city || !process.env.GOOGLE_PLACES_API_KEY?.trim()) {
      return { reply: "Google Places needs a configured API key, a business category, and a California city. Check Acquisition Settings or use Website URL research." };
    }
    const job = await enqueueAgentJob(actor, {
      kind: "DISCOVERY",
      payload: { category, city, region: "California", country: "USA", maxResults: 20 },
      idempotencyKey: `concierge-discovery:${Date.now()}:${actor?.userId ?? "admin"}`,
    });
    return {
      reply: `Queued Google Places discovery for ${category} in ${city}, California (up to 20 candidates). Check Agent Jobs for execution status; no outreach will be sent automatically.`,
      jobId: job.id,
    };
  }

  if (/onboarding|commission|payout|shipping|how .*work/.test(q)) {
    const topic = /commission/.test(q)
      ? "commission"
      : /payout/.test(q)
        ? "payouts"
        : /ship/.test(q)
          ? "shipping"
          : /product/.test(q)
            ? "products"
            : "how_it_works";
    return onboardingExplain(actor, topic);
  }

  const metrics = await commandCenterMetrics(actor);
  return {
    reply: `Acquisition snapshot: ${metrics.overview.totalDiscovered} leads, ${metrics.overview.activatedVendors} activated, ${metrics.overview.vendorsInOnboarding} in onboarding. Ask about approvals, catalogs, sources, or drafts.`,
    overview: metrics.overview,
  };
});
