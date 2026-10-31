import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { cancelDiscoveryJob, getDiscoveryJob } from "@/features/vendor-acquisition/discovery";

export const GET = api<{ id: string }>(async ({ actor, params }) => getDiscoveryJob(actor, params.id));

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, z.object({ action: z.literal("cancel") }));
  void body;
  await cancelDiscoveryJob(actor, params.id);
  return { ok: true };
});
