import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { addressSchema, deleteAddress, saveAddress } from "@/features/account/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const body = await parseJson(req, addressSchema.extend({ isDefault: z.boolean().optional() }));
  return { address: await saveAddress(actor, params.id, body) };
});

export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  await deleteAddress(actor, params.id);
  return { ok: true };
});
