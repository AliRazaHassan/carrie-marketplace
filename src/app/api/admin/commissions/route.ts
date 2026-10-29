import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { setDefaultCommission } from "@/features/commissions/service";

export const PUT = api(async ({ req, actor }) => {
  const { rateBps } = await parseJson(req, z.object({ rateBps: z.number().int().min(0).max(10_000) }));
  await setDefaultCommission(actor, rateBps);
  return { ok: true };
});
