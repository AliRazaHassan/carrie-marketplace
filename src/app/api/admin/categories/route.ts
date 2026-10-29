import { api, parseJson } from "@/lib/http";
import { categorySchema, upsertCategory } from "@/features/catalog/categories";

export const POST = api(async ({ req, actor }) => ({ category: await upsertCategory(actor, null, await parseJson(req, categorySchema)) }));
