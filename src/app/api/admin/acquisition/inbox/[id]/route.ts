import { api, parseJson } from "@/lib/http";
import { reviewInboxMessage, reviewMessageSchema } from "@/features/vendor-acquisition/mail-events";

export const POST = api<{ id: string }>(async ({ req, params, actor }) =>
  reviewInboxMessage(actor, params.id, await parseJson(req, reviewMessageSchema)));
