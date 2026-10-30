import { api } from "@/lib/http";
import { findConversation } from "@/features/shop-chat/service";

export const GET = api(async ({ req, actor }) => {
  const vendorId = new URL(req.url).searchParams.get("vendorId") ?? "";
  return findConversation(actor, vendorId);
});
