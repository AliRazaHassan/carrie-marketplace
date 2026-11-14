import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { aiConfigured, chatCompletion } from "@/lib/ai/openai";

const schema = z.object({ provider: z.enum(["places", "ai"]) });

/** Non-destructive, admin-only connection smoke tests. Never expose API keys. */
export const POST = api(async ({ actor, req, ip }) => {
  const admin = requireAdmin(actor);
  const { provider } = await parseJson(req, schema);
  const rl = await rateLimit(`acquisition-connection-test:${admin.userId}:${provider}:${ip}`, 6, 3600);
  if (!rl.allowed) throw new AppError("RATE_LIMITED", "Connection test limit reached. Try again later.");

  if (provider === "places") {
    const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
    if (!key) throw new AppError("INTEGRATION_UNAVAILABLE", "GOOGLE_PLACES_API_KEY is missing in Render");
    let response: Response;
    try {
      response = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "places.id",
        },
        body: JSON.stringify({ textQuery: "retail stores in Los Angeles California USA", pageSize: 1 }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new AppError("INTEGRATION_UNAVAILABLE", "Google Places connection timed out or network failed");
    }
    if (!response.ok) throw new AppError("INTEGRATION_UNAVAILABLE", `Google Places returned HTTP ${response.status}. Verify Places API (New), key restrictions and billing.`);
    return { ok: true, provider: "places", verifiedAt: new Date().toISOString() };
  }

  if (!aiConfigured()) throw new AppError("INTEGRATION_UNAVAILABLE", "Set AI_PROVIDER=openai or gemini and its API key in Render");
  try {
    const response = await chatCompletion({
      messages: [
        { role: "system", content: 'Return only a JSON object with the key "status" set to "ok".' },
        { role: "user", content: 'Connection smoke test. Return {"status":"ok"}.' },
      ],
      maxTokens: 100,
      temperature: 0,
    });
    const parsed = JSON.parse(response.content ?? "{}") as { status?: string };
    if (parsed.status !== "ok") throw new Error("Unexpected AI response format");
    return { ok: true, provider: "ai", verifiedAt: new Date().toISOString() };
  } catch (err) {
    throw new AppError("INTEGRATION_UNAVAILABLE", `AI connection test failed: ${err instanceof Error ? err.message.slice(0, 160) : "unknown error"}`);
  }
});
