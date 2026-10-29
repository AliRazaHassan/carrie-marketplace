import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { archiveProduct, restoreProduct, submitProduct, unpublishProduct, updateProduct } from "@/features/catalog/service";
import { productInputSchema } from "@/features/catalog/schemas";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const product = await updateProduct(actor, params.id, await parseJson(req, productInputSchema));
  return { product: { id: product!.id, slug: product!.slug, status: product!.status } };
});

/** Soft delete (archive) — order history is preserved. */
export const DELETE = api<{ id: string }>(async ({ actor, params }) => {
  await archiveProduct(actor, params.id);
  return { ok: true };
});

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  const { action } = await parseJson(req, z.object({ action: z.enum(["submit", "unpublish", "restore"]) }));
  if (action === "submit") return submitProduct(actor, params.id);
  if (action === "unpublish") await unpublishProduct(actor, params.id);
  else await restoreProduct(actor, params.id);
  return { ok: true };
});
