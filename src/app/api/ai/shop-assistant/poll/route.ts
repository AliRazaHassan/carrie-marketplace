import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { randomToken } from "@/lib/auth/tokens";
import { conversationPollSchema, pollConversation } from "@/features/ai-concierge/service";

const CLIENT_COOKIE = "mp_ai";

export const POST = api(async ({ req, actor }) => {
  const input = await parseJson(req, conversationPollSchema);
  const existing = req.cookies.get(CLIENT_COOKIE)?.value;
  const clientKey = existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : randomToken(18);
  const payload = await pollConversation(actor, clientKey, input);
  const res = NextResponse.json(payload);
  if (!existing) {
    res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  return res;
});
