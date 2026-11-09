import type { AgentJobKind, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { scoreLead, DEFAULT_WEIGHTS, segmentForScore, type FactorKey } from "./scoring";
import { getSettings } from "@/features/settings/service";

export const enqueueSchema = z.object({
  kind: z.enum(["DISCOVERY", "RESEARCH", "QUALIFICATION", "CAMPAIGN", "CONVERSATION", "CATALOG", "ONBOARDING", "PERFORMANCE"]),
  payload: z.record(z.unknown()).default({}),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export async function enqueueAgentJob(actor: Actor | null, input: z.infer<typeof enqueueSchema>) {
  const admin = requireAdmin(actor);
  const data = enqueueSchema.parse(input);
  try {
    const job = await db.agentJob.create({
      data: {
        kind: data.kind as AgentJobKind,
        payload: data.payload as Prisma.InputJsonValue,
        idempotencyKey: data.idempotencyKey,
        createdById: admin.userId,
        status: ["CAMPAIGN", "ONBOARDING"].includes(data.kind) ? "AWAITING_APPROVAL" : "QUEUED",
      },
    });
    await db.agentActionLog.create({
      data: { jobId: job.id, agent: data.kind, action: "ENQUEUED", detail: data.payload as Prisma.InputJsonValue },
    });
    await audit(db, admin, "acquisition.agent_enqueue", "AgentJob", job.id, { kind: data.kind });
    return job;
  } catch (err) {
    if (data.idempotencyKey) {
      const existing = await db.agentJob.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
      if (existing) return existing;
    }
    throw err;
  }
}

export async function approveAgentJob(actor: Actor | null, id: string) {
  const admin = requireAdmin(actor);
  const r = await db.agentJob.updateMany({
    where: { id, status: "AWAITING_APPROVAL" },
    data: { status: "QUEUED", nextAttemptAt: new Date() },
  });
  if (r.count !== 1) throw new AppError("CONFLICT", "Job is not awaiting approval");
  await db.agentActionLog.create({ data: { jobId: id, agent: "HUMAN", action: "APPROVED", detail: { by: admin.userId } } });
  await audit(db, admin, "acquisition.agent_approve", "AgentJob", id);
}

export async function cancelAgentJob(actor: Actor | null, id: string) {
  const admin = requireAdmin(actor);
  const r = await db.agentJob.updateMany({
    where: { id, status: { in: ["QUEUED", "AWAITING_APPROVAL", "RUNNING"] } },
    data: { status: "CANCELLED" },
  });
  if (r.count !== 1) throw new AppError("CONFLICT", "Job cannot be cancelled");
  await db.agentActionLog.create({ data: { jobId: id, agent: "HUMAN", action: "CANCELLED", detail: { by: admin.userId } } });
}

async function runQualification(jobId: string, payload: { leadId?: string }) {
  if (!payload.leadId) throw new AppError("VALIDATION_FAILED", "leadId required");
  const lead = await db.vendorLead.findUnique({ where: { id: payload.leadId } });
  if (!lead) throw notFound("Lead");
  const settings = await getSettings();
  const weights = { ...DEFAULT_WEIGHTS, ...((settings.recruitmentWeights ?? {}) as Partial<Record<FactorKey, number>>) };
  const sc = scoreLead(
    {
      text: [lead.businessName, lead.description, lead.category].filter(Boolean).join(" "),
      leadCategory: lead.category,
      leadLocation: lead.location,
      targetCategories: settings.recruitmentCategories,
      targetLocation: settings.recruitmentTargetLocation,
      marketplaceCategories: (settings.recruitmentCategories ?? []).map((name) => ({ name, productCount: 0 })),
      https: !!lead.websiteUrl?.startsWith("https"),
      hasTitle: true,
      hasDescription: !!lead.description,
      hasViewport: false,
      ecommerceMarkers: [],
      priceMentions: 0,
      hasEmail: !!lead.contactEmail,
      hasContactPage: !!lead.contactPageUrl,
      hasPhone: !!lead.phone,
      fetched: !!lead.websiteUrl,
    },
    weights,
  );
  // Do not overwrite manually verified score overrides
  const nextScore = lead.scoreOverride ?? sc.total;
  await db.vendorLead.update({
    where: { id: lead.id },
    data: {
      score: nextScore,
      scoreBreakdown: (lead.scoreOverride ? lead.scoreBreakdown : (sc.factors as unknown as Prisma.InputJsonValue)) as Prisma.InputJsonValue,
      segment: segmentForScore(nextScore),
      status: lead.status === "DISCOVERED" || lead.status === "RESEARCHING" ? "QUALIFIED" : lead.status,
    },
  });
  await db.scoreAudit.create({
    data: {
      leadId: lead.id,
      previous: lead.score,
      next: nextScore,
      breakdown: sc.factors as unknown as Prisma.InputJsonValue,
      reason: "qualification_agent",
    },
  });
  await db.agentActionLog.create({
    data: { jobId, agent: "QUALIFICATION", action: "SCORED", entityType: "VendorLead", entityId: lead.id, detail: { score: nextScore } },
  });
  return { leadId: lead.id, score: nextScore };
}

async function runPerformance(jobId: string) {
  const counts = await db.vendorLead.groupBy({ by: ["status"], _count: true });
  const bySource = await db.vendorLead.groupBy({ by: ["sourceType"], _count: true });
  const result = { counts, bySource, generatedAt: new Date().toISOString() };
  await db.agentActionLog.create({ data: { jobId, agent: "PERFORMANCE", action: "MEASURED", detail: result as Prisma.InputJsonValue } });
  return result;
}

export async function processAgentJobs(limit = 10) {
  const now = new Date();
  const jobs = await db.agentJob.findMany({
    where: { status: "QUEUED", nextAttemptAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  const results: { id: string; status: string; error?: string }[] = [];

  for (const job of jobs) {
    const claim = await db.agentJob.updateMany({
      where: { id: job.id, status: "QUEUED" },
      data: { status: "RUNNING", lockedAt: now, attempts: { increment: 1 } },
    });
    if (claim.count !== 1) continue;

    try {
      let result: unknown = {};
      const payload = (job.payload ?? {}) as Record<string, unknown>;
      if (job.kind === "QUALIFICATION") {
        result = await runQualification(job.id, payload as { leadId?: string });
      } else if (job.kind === "PERFORMANCE") {
        result = await runPerformance(job.id);
      } else if (job.kind === "DISCOVERY" || job.kind === "RESEARCH" || job.kind === "CATALOG" || job.kind === "CONVERSATION") {
        // Low-risk bookkeeping only — heavy side effects stay in dedicated services with human gates.
        await db.agentActionLog.create({
          data: {
            jobId: job.id,
            agent: job.kind,
            action: "NOOP_GUIDANCE",
            detail: {
              message:
                "Use the dedicated admin tools for this agent type. Automated side effects for outreach/catalog publishing remain approval-gated.",
              payload,
            } as Prisma.InputJsonValue,
          },
        });
        // A deferred job is not a successful acquisition outcome.
        // Explicitly fail until the appropriate integration/workflow is implemented.
        throw new AppError("INTEGRATION_UNAVAILABLE", `${job.kind} agent requires its dedicated workflow; no work was executed`);
      } else if (job.kind === "CAMPAIGN" || job.kind === "ONBOARDING") {
        throw new AppError("FORBIDDEN", "This job kind requires human approval gates and dedicated workflows");
      }

      await db.agentJob.update({
        where: { id: job.id },
        data: { status: "SUCCEEDED", result: result as Prisma.InputJsonValue, lockedAt: null },
      });
      results.push({ id: job.id, status: "SUCCEEDED" });
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 500) : "failed";
      const attempts = job.attempts + 1;
      const retry = attempts < job.maxAttempts && !(err instanceof AppError && (err.message.includes("requires its dedicated workflow") || err.message.includes("requires human approval")));
      const backoffMs = Math.min(3_600_000, 1000 * 2 ** Math.min(attempts, 8));
      await db.agentJob.update({
        where: { id: job.id },
        data: {
          status: retry ? "QUEUED" : "FAILED",
          error: message,
          nextAttemptAt: retry ? new Date(Date.now() + backoffMs) : undefined,
          lockedAt: null,
        },
      });
      await db.agentActionLog.create({
        data: { jobId: job.id, agent: job.kind, action: "ERROR", detail: { message } },
      });
      logger.warn("agent_job_failed", { id: job.id, message });
      results.push({ id: job.id, status: retry ? "QUEUED" : "FAILED", error: message });
    }
  }
  return results;
}

export async function listAgentJobs(actor: Actor | null) {
  requireAdmin(actor);
  return db.agentJob.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
}

export async function listAgentActions(actor: Actor | null, limit = 100) {
  requireAdmin(actor);
  return db.agentActionLog.findMany({ orderBy: { createdAt: "desc" }, take: limit });
}
