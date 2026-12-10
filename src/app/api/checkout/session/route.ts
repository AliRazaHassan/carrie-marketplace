import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireActor } from "@/lib/auth/actor";
import { checkoutSchema, createCheckout } from "@/features/checkout/service";

export const POST = api(async ({ req, actor }) => {
  const user = requireActor(actor);
  await enforceRateLimit(`checkout:${user.userId}`, 20, 600, "Too many checkout attempts. Please wait a few minutes.");
  const result = await createCheckout(user, await parseJson(req, checkoutSchema));
  return { orderNumber: result.orderNumber, checkoutUrl: result.checkoutUrl, clientSecret: result.clientSecret, totalCents: result.totalCents };
});
