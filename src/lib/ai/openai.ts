import { env } from "@/lib/env";

export function aiConfigured() {
  const e = env();
  return e.AI_PROVIDER === "openai" && !!e.OPENAI_API_KEY;
}

export async function chatCompletion(input: {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  temperature?: number;
  maxTokens?: number;
}) {
  const e = env();
  if (!aiConfigured()) throw new Error("AI not configured");
  const res = await fetch(`${e.OPENAI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${e.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: e.OPENAI_MODEL,
      messages: input.messages,
      temperature: input.temperature ?? 0.3,
      max_tokens: input.maxTokens ?? 800,
      response_format: { type: "json_object" },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return { content: json.choices?.[0]?.message?.content ?? null };
}
