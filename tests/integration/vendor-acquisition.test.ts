import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { contributionMargin, parseCsvCatalog, createCatalogImport, reviewCatalogImport } from "@/features/vendor-acquisition/catalog";
import { submitPublicApplication, ensureFoundingCampaign, updateCampaign } from "@/features/vendor-acquisition/campaigns";
import { moveLead, logClassifiedReply, setContactPermission, suppressContact } from "@/features/vendor-acquisition/crm";
import { assertLeadTransition } from "@/features/vendor-acquisition/pipeline";
import { scoreLead, segmentForScore } from "@/features/vendor-acquisition/scoring";
import { classifyReplyHeuristic } from "@/features/vendor-acquisition/compliance";
import { startOnboarding, updateOnboardingStep } from "@/features/vendor-acquisition/onboarding";
import { enqueueAgentJob, processAgentJobs, approveAgentJob } from "@/features/vendor-acquisition/agents";
import { createReferralLink, decideReferral } from "@/features/vendor-acquisition/referrals";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { addManualLead, generateDraft, actOnDraft } from "@/features/vendor-recruitment/service";
import { actorOf, makeUser, resetDb } from "../fixtures/factory";
import { AppError } from "@/lib/errors";

beforeEach(async () => {
  await resetDb();
});

describe("vendor acquisition engine", () => {
  it("scores unknowns as zero and segments tiers", () => {
    const r = scoreLead({
      text: "Unknown shop",
      leadCategory: null,
      leadLocation: null,
      targetCategories: ["wellness"],
      targetLocation: null,
      marketplaceCategories: [],
      https: false,
      hasTitle: false,
      hasDescription: false,
      hasViewport: false,
      ecommerceMarkers: [],
      priceMentions: 0,
      hasEmail: false,
      hasContactPage: false,
      hasPhone: false,
      fetched: false,
    });
    expect(r.factors.find((f) => f.key === "marginPotential")?.score).toBe(0);
    expect(r.factors.find((f) => f.key === "marginPotential")?.evidence).toBe("UNKNOWN");
    expect(segmentForScore(85)).toBe("TIER_A");
    expect(segmentForScore(10, true)).toBe("DISQUALIFIED");
  });

  it("enforces pipeline transitions", () => {
    expect(() => assertLeadTransition("DISCOVERED", "ACTIVE")).toThrow(AppError);
    expect(() => assertLeadTransition("APPROVED", "ONBOARDING")).not.toThrow();
  });

  it("prevents unauthorized automated outreach without consent", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const lead = await addManualLead(admin, {
      businessName: "Consent Co",
      websiteUrl: "https://consentco.test",
      sourceUrl: "https://directory.test/x",
      contactEmail: "hello@consentco.test",
    });
    const draft = await generateDraft(admin, lead.id);
    await actOnDraft(admin, draft.id, { action: "approve" });
    await expect(actOnDraft(admin, draft.id, { action: "send" })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|INTEGRATION_UNAVAILABLE/) });
    await setContactPermission(admin, lead.id, { channel: "EMAIL", granted: true, source: "test_opt_in" });
    // Still no email provider → INTEGRATION_UNAVAILABLE after consent passes
    await expect(actOnDraft(admin, draft.id, { action: "send" })).rejects.toMatchObject({ code: "INTEGRATION_UNAVAILABLE" });
  });

  it("processes opt-outs and suppresses future contact", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const lead = await addManualLead(admin, {
      businessName: "Opt Out LLC",
      websiteUrl: "https://optout.test",
      sourceUrl: "https://directory.test/y",
      contactEmail: "bye@optout.test",
    });
    await suppressContact(admin, { channel: "EMAIL", value: "bye@optout.test", reason: "unsubscribe", leadId: lead.id });
    const updated = await db.vendorLead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(updated.status).toBe("DO_NOT_CONTACT");
    expect(await db.suppressionRecord.findUnique({ where: { channel_value: { channel: "EMAIL", value: "bye@optout.test" } } })).toBeTruthy();
  });

  it("classifies replies and moves CRM stages", async () => {
    expect(classifyReplyHeuristic("Please unsubscribe me")).toBe("UNSUBSCRIBE");
    expect(classifyReplyHeuristic("Yes we are interested")).toBe("INTERESTED");
    const admin = actorOf(await makeUser("ADMIN"));
    const lead = await addManualLead(admin, {
      businessName: "Reply Shop",
      websiteUrl: "https://replyshop.test",
      sourceUrl: "https://directory.test/z",
      contactEmail: "hi@replyshop.test",
    });
    await moveLead(admin, lead.id, { status: "RESEARCHING" });
    await moveLead(admin, lead.id, { status: "QUALIFIED" });
    const classified = await logClassifiedReply(admin, lead.id, "We are interested in learning more");
    expect(classified.classification).toBe("INTERESTED");
    expect((await db.vendorLead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("INTERESTED");
  });

  it("parses CSV catalogs, rejects without permission, and reviews imports", async () => {
    const csv = `title,description,sku,price,cost,stock\nMug,Handmade mug,SKU1,28.00,10.00,5\nBad,,SKU2,5.00,9.00,2\n`;
    const rows = parseCsvCatalog(csv);
    expect(rows).toHaveLength(2);
    expect(rows[1].issues.some((i) => /below cost/i.test(i))).toBe(true);
    const margin = contributionMargin({
      sellingPriceCents: 2800,
      productCostCents: 1000,
      paymentFeeBps: 290,
      shippingSubsidyCents: 0,
      packagingCents: 50,
      commissionBps: 1000,
      returnsReserveBps: 200,
    });
    expect(margin.contributionCents).toBeLessThan(margin.grossMarginCents);

    const admin = actorOf(await makeUser("ADMIN"));
    await expect(
      createCatalogImport(admin, { sourceFormat: "CSV", csvText: csv, permissionGranted: false }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const lead = await addManualLead(admin, { businessName: "Cat Co", websiteUrl: "https://catco.test", sourceUrl: "https://x.test" });
    const imp = await createCatalogImport(admin, {
      leadId: lead.id,
      sourceFormat: "CSV",
      csvText: csv,
      permissionGranted: true,
      fileName: "t.csv",
    });
    expect(imp.status).toBe("NEEDS_REVIEW");
    await reviewCatalogImport(admin, imp.id, "reject", "bad rows");
    expect((await db.catalogImport.findUniqueOrThrow({ where: { id: imp.id } })).status).toBe("REJECTED");
  });

  it("runs founding campaign gates and inbound applications only when live", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const campaign = await ensureFoundingCampaign(admin);
    await expect(
      submitPublicApplication({
        businessName: "Early Bird",
        contactName: "Ada",
        contactEmail: "ada@early.test",
        productSummary: "We make small-batch wellness teas with organic herbs for daily rituals.",
        privacyAccepted: true,
        campaignSlug: "founding-50-vendors",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await updateCampaign(admin, campaign.id, { action: "approve_commercial" });
    await updateCampaign(admin, campaign.id, { action: "go_live" });
    const result = await submitPublicApplication({
      businessName: "Early Bird",
      contactName: "Ada",
      contactEmail: "ada@early.test",
      productSummary: "We make small-batch wellness teas with organic herbs for daily rituals.",
      privacyAccepted: true,
      marketingConsent: true,
      campaignSlug: "founding-50-vendors",
    });
    expect(result.lead.sourceType).toBe("INBOUND_CAMPAIGN");
    expect(result.lead.status).toBe("INTERESTED");
    const perm = await db.contactPermission.findUnique({ where: { leadId_channel: { leadId: result.lead.id, channel: "EMAIL" } } });
    expect(perm?.granted).toBe(true);
  });

  it("starts onboarding and blocks activation until required steps complete", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const lead = await addManualLead(admin, { businessName: "Onboard Me", websiteUrl: "https://onboardme.test", sourceUrl: "https://x.test" });
    // Walk to APPROVED
    for (const status of ["RESEARCHING", "QUALIFIED", "OUTREACH_ELIGIBLE", "CONTACTED", "REPLIED", "INTERESTED", "NEGOTIATING", "CATALOG_REQUESTED", "CATALOG_RECEIVED", "VERIFICATION", "AGREEMENT_PENDING", "APPROVED"] as const) {
      if (status === "OUTREACH_ELIGIBLE") {
        await setContactPermission(admin, lead.id, { channel: "EMAIL", granted: true, source: "test" });
      }
      await moveLead(admin, lead.id, { status });
    }
    const { onboarding } = await startOnboarding(admin, lead.id, { createInvite: false });
    expect(onboarding.currentStep).toBeDefined();
    await expect(updateOnboardingStep(admin, lead.id, { key: "VENDOR_ACTIVATED", done: true })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("queues agent jobs with approval gates and processes qualification", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const lead = await addManualLead(admin, { businessName: "Agent Lead", websiteUrl: "https://agentlead.test", sourceUrl: "https://x.test", category: "Wellness" });
    const gated = await enqueueAgentJob(admin, { kind: "CAMPAIGN", payload: { campaign: "founding" } });
    expect(gated.status).toBe("AWAITING_APPROVAL");
    await approveAgentJob(admin, gated.id);
    expect((await db.agentJob.findUniqueOrThrow({ where: { id: gated.id } })).status).toBe("QUEUED");

    const q = await enqueueAgentJob(admin, { kind: "QUALIFICATION", payload: { leadId: lead.id }, idempotencyKey: `qual-${lead.id}` });
    const results = await processAgentJobs(5);
    expect(results.some((r) => r.id === q.id && r.status === "SUCCEEDED")).toBe(true);
    expect((await db.vendorLead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("QUALIFIED");
  });

  it("creates referrals without promising automatic payouts", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const ref = await createReferralLink(admin, { incentiveNote: "Listing assistance only — no cash" });
    expect(ref.url).toContain(ref.code);
    await expect(decideReferral(admin, ref.id, { action: "reward" })).rejects.toMatchObject({ code: "CONFLICT" });
    await decideReferral(admin, ref.id, { action: "qualify" });
    await decideReferral(admin, ref.id, { action: "reward" });
    expect((await db.vendorReferral.findUniqueOrThrow({ where: { id: ref.id } })).status).toBe("REWARDED");
  });

  it("command center metrics are zeros without fabricated stats", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    const m = await commandCenterMetrics(admin);
    expect(m.overview.totalDiscovered).toBe(0);
    expect(m.overview.activatedVendors).toBe(0);
    expect(m.analytics.vendorAcquisitionCost).toBeNull();
  });

  it("deduplicates leads by domain", async () => {
    const admin = actorOf(await makeUser("ADMIN"));
    await addManualLead(admin, { businessName: "One", websiteUrl: "https://dupetest.test", sourceUrl: "https://a.test" });
    await expect(
      addManualLead(admin, { businessName: "Two", websiteUrl: "https://www.dupetest.test/shop", sourceUrl: "https://b.test" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
