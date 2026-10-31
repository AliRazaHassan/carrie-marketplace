import { NextResponse } from "next/server";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { synthesizeSpeech, ttsConfigured } from "@/lib/ai/elevenlabs";
import { enforceRateLimit } from "@/lib/rate-limit";
import { randomToken } from "@/lib/auth/tokens";

const CLIENT_COOKIE = "mp_ai";

const bodySchema = z.object({
  text: z.string().trim().min(1).max(1200),
});

/** Chat-only TTS status — no calling. */
export const GET = api(async () => NextResponse.json({ available: ttsConfigured(), channel: "chat" }));

export const POST = api(async ({ req, actor, ip }) => {
  if (!ttsConfigured()) {
    return NextResponse.json({ error: { code: "INTEGRATION_UNAVAILABLE", message: "Voice playback is not configured", details: null } }, { status: 503 });
  }
  const input = await parseJson(req, bodySchema);
  if (!actor) await enforceRateLimit(`tts-ip:${ip}`, 40, 3600, "Voice playback limit reached. Try again later.");
  const existing = req.cookies.get(CLIENT_COOKIE)?.value;
  const clientKey = existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing) ? existing : randomToken(18);
  await enforceRateLimit(`tts:${actor ? `u:${actor.userId}` : `c:${clientKey}`}`, 20, 3600, "Voice playback limit reached. Try again later.");

  const audio = await synthesizeSpeech(input.text);
  const res = new NextResponse(new Uint8Array(audio), {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "no-store",
    },
  });
  if (!existing) res.cookies.set(CLIENT_COOKIE, clientKey, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
});
