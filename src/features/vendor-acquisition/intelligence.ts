import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { aiConfigured, chatCompletion } from "@/lib/ai/openai";
import { logger } from "@/lib/logger";

export type IntelligenceConclusion = {
  question: string;
  answer: string;
  confidence: "VERIFIED" | "SUPPORTED" | "ESTIMATED" | "UNKNOWN";
};

const QUESTIONS = [
  "Is this a genuine operating business?",
  "Does it sell physical products relevant to our marketplace?",
  "Does it offer products customers may want?",
  "Does it have catalog information?",
  "Is there a credible opportunity for us to provide additional distribution?",
  "Can it fulfill individual customer orders?",
  "Is its product catalog commercially viable?",
  "What are the unknowns requiring verification?",
  "Which partnership model best fits this seller?",
  "What is the best next action?",
] as const;

function heuristicIntelligence(lead: {
  businessName: string;
  websiteUrl: string | null;
  description: string | null;
  category: string | null;
  contactEmail: string | null;
  phone: string | null;
  evidence: unknown;
  partnershipModel: string;
  sourceType: string;
}): IntelligenceConclusion[] {
  const hasSite = !!lead.websiteUrl;
  const hasDesc = !!lead.description;
  const evidenceCount = Array.isArray(lead.evidence) ? lead.evidence.length : 0;
  const inbound = lead.sourceType.startsWith("INBOUND");

  return [
    {
      question: QUESTIONS[0],
      answer: hasSite || inbound ? `Public presence via ${hasSite ? "website" : "inbound application"}; still requires human verification.` : "Insufficient evidence of an operating business.",
      confidence: hasSite || inbound ? "SUPPORTED" : "UNKNOWN",
    },
    {
      question: QUESTIONS[1],
      answer: lead.category ? `Categorized as ${lead.category}. Confirm physical-goods fit manually.` : "Product category unknown.",
      confidence: lead.category ? "ESTIMATED" : "UNKNOWN",
    },
    {
      question: QUESTIONS[2],
      answer: hasDesc ? "Description present; customer demand not proven pre-launch." : "No product description to assess desirability.",
      confidence: hasDesc ? "ESTIMATED" : "UNKNOWN",
    },
    {
      question: QUESTIONS[3],
      answer: evidenceCount ? `${evidenceCount} evidence item(s) stored from source fetch/entry.` : "No catalog evidence stored.",
      confidence: evidenceCount ? "SUPPORTED" : "UNKNOWN",
    },
    {
      question: QUESTIONS[4],
      answer: "Distribution opportunity is hypothetical until traffic and category demand exist. Do not promise orders.",
      confidence: "ESTIMATED",
    },
    {
      question: QUESTIONS[5],
      answer: "Fulfillment capability not verified from current evidence.",
      confidence: "UNKNOWN",
    },
    {
      question: QUESTIONS[6],
      answer: "Commercial viability unknown without pricing, margins, and stock confirmation.",
      confidence: "UNKNOWN",
    },
    {
      question: QUESTIONS[7],
      answer: ["identity verification", !lead.contactEmail && "reachable email consent", "fulfillment model", "pricing/margins", "catalog permission"].filter(Boolean).join("; "),
      confidence: "SUPPORTED",
    },
    {
      question: QUESTIONS[8],
      answer: `Current model setting: ${lead.partnershipModel}. Choose Marketplace Seller vs Supplier-Fulfilled after catalog + contract review.`,
      confidence: lead.partnershipModel === "UNDECIDED" ? "UNKNOWN" : "ESTIMATED",
    },
    {
      question: QUESTIONS[9],
      answer: !lead.contactEmail
        ? "Find a published contact and record consent before outreach."
        : inbound
          ? "Respond to inbound interest; request catalog and verification documents."
          : "Qualify fit, record consent, then draft a human-approved Founding Seller message.",
      confidence: "SUPPORTED",
    },
  ];
}

export async function analyzeLeadIntelligence(actor: Actor | null, leadId: string) {
  const admin = requireAdmin(actor);
  const lead = await db.vendorLead.findUnique({ where: { id: leadId } });
  if (!lead) throw notFound("Lead");

  let conclusions = heuristicIntelligence(lead);
  let provider = "HEURISTIC";

  if (aiConfigured()) {
    try {
      const res = await chatCompletion({
        messages: [
          {
            role: "system",
            content:
              "You are a vendor qualification analyst. Answer ONLY from provided evidence. Never invent prices, stock, margins, consent, or demand. For each of 10 questions return JSON array of {question, answer, confidence} where confidence is VERIFIED|SUPPORTED|ESTIMATED|UNKNOWN.",
          },
          {
            role: "user",
            content: JSON.stringify({
              questions: QUESTIONS,
              lead: {
                businessName: lead.businessName,
                websiteUrl: lead.websiteUrl,
                category: lead.category,
                location: lead.location,
                description: lead.description,
                sourceType: lead.sourceType,
                evidence: lead.evidence,
                partnershipModel: lead.partnershipModel,
                contactEmail: lead.contactEmail ? "[present]" : null,
                phone: lead.phone ? "[present]" : null,
              },
            }),
          },
        ],
        temperature: 0.2,
        maxTokens: 1600,
      });
      const parsed = z
        .array(
          z.object({
            question: z.string(),
            answer: z.string(),
            confidence: z.enum(["VERIFIED", "SUPPORTED", "ESTIMATED", "UNKNOWN"]),
          }),
        )
        .safeParse(JSON.parse((res.content ?? "").replace(/^```json|```$/g, "").trim()));
      if (parsed.success && parsed.data.length >= 8) {
        conclusions = parsed.data;
        provider = "AI";
      }
    } catch (err) {
      logger.warn("intelligence_ai_failed", { message: err instanceof Error ? err.message : String(err) });
    }
  }

  const intelligence = { provider, generatedAt: new Date().toISOString(), conclusions };
  await db.vendorLead.update({
    where: { id: leadId },
    data: {
      intelligence: intelligence as unknown as Prisma.InputJsonValue,
      confidenceLevel: conclusions.every((c) => c.confidence === "UNKNOWN")
        ? "UNKNOWN"
        : conclusions.some((c) => c.confidence === "VERIFIED")
          ? "VERIFIED"
          : "ESTIMATED",
      lastVerifiedAt: new Date(),
    },
  });
  await db.outreachActivity.create({
    data: { leadId, type: "INTELLIGENCE", body: `Vendor 360 analysis refreshed (${provider})`, createdById: admin.userId },
  });
  await audit(db, admin, "acquisition.intelligence", "VendorLead", leadId, { provider });
  return intelligence;
}
