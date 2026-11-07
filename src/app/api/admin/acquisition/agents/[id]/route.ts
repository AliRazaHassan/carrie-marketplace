import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { approveAgentJob, cancelAgentJob } from "@/features/vendor-acquisition/agents";

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, z.object({ action: z.enum(["approve", "cancel"]) }));
  if (body.action === "approve") {
    await approveAgentJob(actor, params.id);
  } else {
    await cancelAgentJob(actor, params.id);
  }
  return { ok: true };
});
