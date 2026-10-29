import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { randomToken } from "@/lib/auth/tokens";
import { enforceRateLimit } from "@/lib/rate-limit";
import { askAssistant, assistantRequestSchema } from "@/features/ai-concierge/service";

const CLIENT_COOKIE = "mp_ai";

export const POST = api(async ({ req, actor, ip }) => {
  const input = await parseJson(req, assistantRequestSchema);
  // Network-level ceiling so clearing cookies cannot bypass the per-client budget.
  if (!actor) await enforceRateLimit(`ai-ip:${ip}`, 120, 3600, "The assistant is receiving too many requests from your network. Please try again later.");
  const existing = req.cookies.get(CLIENT_COOKIE)?.value;
  const clientKey = existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : randomToken(18);
  const reply = await askAssistant(actor, clientKey, input);
  const res = NextResponse.json(reply);
  if (!existing) res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
});
