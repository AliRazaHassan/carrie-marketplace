import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { generateDraft } from "@/features/vendor-recruitment/service";

export const POST = api(async ({ req, actor }) => {
  const { leadId } = await parseJson(req, z.object({ leadId: z.string().min(1) }));
  return { draft: await generateDraft(actor, leadId) };
});
