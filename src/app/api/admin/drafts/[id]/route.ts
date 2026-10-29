import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { actOnDraft, draftActionSchema, draftUpdateSchema, updateDraft } from "@/features/vendor-recruitment/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  await updateDraft(actor, params.id, await parseJson(req, draftUpdateSchema));
  return { ok: true };
});

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  await actOnDraft(actor, params.id, await parseJson(req, draftActionSchema.extend({ action: z.enum(["approve", "reject", "send", "mark_sent_manually"]) })));
  return { ok: true };
});
