import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { pageSchema } from "@/features/site-content/schemas";
import { saveContent } from "@/features/site-content/service";
export const POST = api(async ({ actor, req }) => {
  const input = await parseJson(
    req,
    pageSchema.extend({
      slug: z
        .string()
        .min(2)
        .max(60)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    }),
  );
  const { slug, ...data } = input;
  return saveContent(actor, `page.${slug}`, 0, "save", data);
});
