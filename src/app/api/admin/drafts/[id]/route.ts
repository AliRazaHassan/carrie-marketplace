import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { actOnDraft, draftActionSchema, draftUpdateSchema, updateDraft } from "@/features/vendor-recruitment/service";

export const PATCH = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, draftUpdateSchema);
  await updateDraft(actor, params.id, body);
  return { ok: true };
});

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, z.union([draftActionSchema, z.object({ action: z.enum(["approve", "reject", "send", "mark_sent_manually"]) })]));
  await actOnDraft(actor, params.id, body);
  return { ok: true };
});
