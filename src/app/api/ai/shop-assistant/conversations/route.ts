import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { randomToken } from "@/lib/auth/tokens";
import { listMyConversations, loadConversationSchema, loadMyConversation } from "@/features/ai-concierge/service";

const CLIENT_COOKIE = "mp_ai";

function clientKeyFrom(req: Request & { cookies: { get: (n: string) => { value: string } | undefined } }) {
  const existing = req.cookies.get(CLIENT_COOKIE)?.value;
  return existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : null;
}

export const GET = api(async ({ req, actor }) => {
  let clientKey = clientKeyFrom(req);
  const minted = !clientKey;
  if (!clientKey) clientKey = randomToken(18);
  const conversations = await listMyConversations(actor, clientKey);
  const res = NextResponse.json({ conversations });
  if (minted) {
    res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  return res;
});

export const POST = api(async ({ req, actor }) => {
  const input = await parseJson(req, loadConversationSchema);
  let clientKey = clientKeyFrom(req);
  const minted = !clientKey;
  if (!clientKey) clientKey = randomToken(18);
  const conversation = await loadMyConversation(actor, clientKey, input);
  const res = NextResponse.json({ conversation });
  if (minted) {
    res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  return res;
});
