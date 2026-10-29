import { api, parseJson } from "@/lib/http";
import { moderateProduct, moderationSchema } from "@/features/catalog/service";

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  await moderateProduct(actor, params.id, await parseJson(req, moderationSchema));
  return { ok: true };
});
