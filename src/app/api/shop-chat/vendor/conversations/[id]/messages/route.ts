import { api, parseJson } from "@/lib/http";
import { listMessages, sendMessageSchema, sendVendorMessage } from "@/features/shop-chat/service";

type P = { id: string };

export const GET = api<P>(async ({ actor, params }) => listMessages(actor, params.id, true));

export const POST = api<P>(async ({ req, actor, params }) => {
  await sendVendorMessage(actor, params.id, await parseJson(req, sendMessageSchema));
  return { ok: true };
});
