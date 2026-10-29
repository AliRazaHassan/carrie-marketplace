import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { createInviteLink, leadUpdateSchema, logReply, updateLead } from "@/features/vendor-recruitment/service";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update") }).merge(leadUpdateSchema),
  z.object({ action: z.literal("log_reply"), body: z.string() }),
  z.object({ action: z.literal("invite") }),
]);

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  const body = await parseJson(req, schema);
  if (body.action === "update") {
    const { action: _a, ...rest } = body;
    void _a;
    return { lead: await updateLead(actor, params.id, rest) };
  }
  if (body.action === "log_reply") {
    await logReply(actor, params.id, body.body);
    return { ok: true };
  }
  return createInviteLink(actor, params.id);
});
