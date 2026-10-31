import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { pipelineBoard } from "@/features/vendor-acquisition/metrics";
import { bulkLeadAction, moveLead, moveLeadSchema } from "@/features/vendor-acquisition/crm";
import { PIPELINE_STAGES } from "@/features/vendor-acquisition/pipeline";
import type { LeadStatus } from "@prisma/client";

export const GET = api(async ({ actor, req }) => {
  const url = new URL(req.url);
  return pipelineBoard(actor, {
    ownerId: url.searchParams.get("ownerId") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    tag: url.searchParams.get("tag") ?? undefined,
  });
});

const postSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), leadId: z.string() }).merge(moveLeadSchema),
  z.object({
    action: z.literal("bulk"),
    leadIds: z.array(z.string()).min(1).max(100),
    bulkAction: z.enum(["tag", "owner", "move", "reject"]),
    tag: z.string().trim().max(40).optional(),
    ownerId: z.string().nullable().optional(),
    status: z.enum(PIPELINE_STAGES as [LeadStatus, ...LeadStatus[]]).optional(),
  }),
]);

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, postSchema);
  if (body.action === "move") {
    return { lead: await moveLead(actor, body.leadId, { status: body.status, note: body.note }) };
  }
  return bulkLeadAction(actor, {
    action: body.bulkAction,
    leadIds: body.leadIds,
    tag: body.tag,
    ownerId: body.ownerId,
    status: body.status,
  });
});
