import { env } from "@/lib/env";

type ChatInput = {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  temperature?: number;
  maxTokens?: number;
};

export function aiConfigured() {
  const e = env();
  if (e.AI_PROVIDER === "gemini") return !!e.GEMINI_API_KEY;
  if (e.AI_PROVIDER === "openai") return !!e.OPENAI_API_KEY;
  return false;
}

/** Server-only AI adapter. No credential, prompt, or response is logged. */
export async function chatCompletion(input: ChatInput): Promise<{ content: string | null }> {
  const e = env();
  if (!aiConfigured()) throw new Error("AI not configured");

  if (e.AI_PROVIDER === "gemini") {
    const systemInstruction = input.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const contents = input.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    if (!contents.length) throw new Error("AI message required");
    const model = e.GEMINI_MODEL.replace(/^models\//, "");
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": e.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
        contents,
        generationConfig: {
          temperature: input.temperature ?? 0.3,
          maxOutputTokens: input.maxTokens ?? 800,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return { content: json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || null };
  }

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
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return { content: json.choices?.[0]?.message?.content ?? null };
}
