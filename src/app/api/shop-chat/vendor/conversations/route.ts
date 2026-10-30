import { api } from "@/lib/http";
import { listVendorConversations } from "@/features/shop-chat/service";

export const GET = api(async ({ actor }) => ({ conversations: await listVendorConversations(actor) }));
