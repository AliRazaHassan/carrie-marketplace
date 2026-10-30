import { api, parseJson } from "@/lib/http";
import { listBuyerConversations, startConversation, startSchema } from "@/features/shop-chat/service";

export const GET = api(async ({ actor }) => ({ conversations: await listBuyerConversations(actor) }));

export const POST = api(async ({ req, actor }) => startConversation(actor, await parseJson(req, startSchema)));
