import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { moderateReview } from "@/features/reviews/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const { status } = await parseJson(req, z.object({ status: z.enum(["PUBLISHED", "HIDDEN"]) }));
  await moderateReview(actor, params.id, status);
  return { ok: true };
});
