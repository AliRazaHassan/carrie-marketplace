import { api, parseJson } from "@/lib/http";
import { adjustStock, stockAdjustSchema } from "@/features/catalog/service";

export const POST = api<{ id: string }>(async ({ req, actor, params }) => adjustStock(actor, params.id, await parseJson(req, stockAdjustSchema)));
