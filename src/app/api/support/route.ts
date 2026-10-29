import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createTicket, ticketSchema } from "@/features/support/service";

export const POST = api(async ({ req, actor, ip }) => {
  await enforceRateLimit(`support:${actor?.userId ?? ip}`, 10, 3600, "You've sent several requests recently. We'll get back to you soon.");
  const t = await createTicket(actor, await parseJson(req, ticketSchema));
  return { ticket: { id: t.id } };
});
