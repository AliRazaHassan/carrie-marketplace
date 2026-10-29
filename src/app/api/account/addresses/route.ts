import { api, parseJson } from "@/lib/http";
import { addressSchema, saveAddress } from "@/features/account/service";
import { z } from "zod";

export const POST = api(async ({ req, actor }) => {
  const body = await parseJson(req, addressSchema.extend({ isDefault: z.boolean().optional() }));
  return { address: await saveAddress(actor, null, body) };
});
