"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePageActor } from "@/lib/auth/server";
import { db } from "@/lib/db";

const path = "/admin/acquisition/whatsapp";
const responseSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1).max(512) })).min(1) });

export async function reply(form: FormData) {
  await requirePageActor(path, "ADMIN");
  const parsed = z.object({
    phone: z.string().regex(/^\d{7,15}$/),
    body: z.string().trim().min(1).max(4096),
  }).safeParse({ phone: form.get("phone"), body: form.get("body") });
  if (!parsed.success) redirect(path);
  const { phone, body } = parsed.data;
  const back = `${path}?phone=${phone}`;

  const lastInbound = await db.whatsAppMessage.findFirst({
    where: { phone, outbound: false }, orderBy: { occurredAt: "desc" },
  });
  const now = Date.now();
  if (!lastInbound || lastInbound.occurredAt.getTime() > now ||
      now - lastInbound.occurredAt.getTime() >= 24 * 60 * 60 * 1000) redirect(`${back}&result=window`);

  const blocked = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM "SuppressionRecord"
    WHERE channel = 'WHATSAPP'
      AND regexp_replace(value, '[^0-9]', '', 'g') IN (${phone}, ${phone.startsWith("1") && phone.length === 11 ? phone.slice(1) : phone})
    LIMIT 1
  `;
  if (blocked.length) redirect(`${back}&result=blocked`);

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!token || !phoneId || !/^\d{1,20}$/.test(phoneId) || !version || !/^v\d+\.\d+$/.test(version)) {
    redirect(`${back}&result=config`);
  }

  let response: Response | undefined;
  try {
    response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "text", text: { body } }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    redirect(`${back}&result=unknown`);
  }
  if (!response?.ok) redirect(`${back}&result=${response && response.status >= 500 ? "unknown" : "failed"}`);
  const accepted = responseSchema.safeParse(await response.json().catch(() => null));
  if (!accepted.success) redirect(`${back}&result=unknown`);
  try {
    await db.whatsAppMessage.createMany({
      data: [{ id: accepted.data.messages[0].id, phone, body, outbound: true, occurredAt: new Date() }],
      skipDuplicates: true,
    });
  } catch {
    redirect(`${back}&result=unrecorded`);
  }
  redirect(`${back}&result=accepted`);
}
