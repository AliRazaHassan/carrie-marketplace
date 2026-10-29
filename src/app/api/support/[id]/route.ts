import { api, parseJson } from "@/lib/http";
import { replySchema, replyToTicket } from "@/features/support/service";

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  await replyToTicket(actor, params.id, await parseJson(req, replySchema));
  return { ok: true };
});
