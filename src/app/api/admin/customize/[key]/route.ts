import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { saveContent } from "@/features/site-content/service";
const schema = z.object({
  revision: z.number().int().nonnegative(),
  action: z.enum(["save", "publish", "restore"]),
  data: z.unknown(),
});
export const PUT = api<{ key: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, schema);
  return saveContent(
    actor,
    params.key,
    input.revision,
    input.action,
    input.data,
  );
});
