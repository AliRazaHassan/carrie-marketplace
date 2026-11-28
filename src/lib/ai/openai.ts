import { z } from "zod";
import { AppError } from "@/lib/errors";
import { managedIntegration } from "@/lib/integration-runtime";

export async function aiRuntimeConfig() {
  const s = await managedIntegration("ai");
  const key = s?.secrets.apiKey || process.env.OPENAI_API_KEY;
  const enabled = s ? s.enabled : process.env.AI_PROVIDER === "openai";
  return { key: enabled ? key : undefined, model: String(s?.config.model || process.env.OPENAI_MODEL || "gpt-4o-mini") };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export type ToolDef = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

const responseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
          tool_calls: z
            .array(z.object({ id: z.string(), type: z.literal("function"), function: z.object({ name: z.string(), arguments: z.string() }) }))
            .optional(),
        }),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).partial().optional(),
});

export type ChatResult = { content: string | null; toolCalls: ToolCall[]; tokensIn: number; tokensOut: number };

/** Minimal OpenAI-compatible chat completions client with tool calling and strict response validation. */
export async function chatCompletion(opts: { messages: ChatMessage[]; tools?: ToolDef[]; temperature?: number; maxTokens?: number; toolChoice?: "auto" | "required" }): Promise<ChatResult> {
  const { key, model } = await aiRuntimeConfig();
  if (!key) throw new AppError("INTEGRATION_UNAVAILABLE", "AI provider is not configured");
  const base = "https://api.openai.com/v1";
  const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: opts.messages,
      tools: opts.tools,
      tool_choice: opts.tools?.length ? opts.toolChoice : undefined,
      temperature: opts.temperature ?? 0.3,
      max_completion_tokens: opts.maxTokens ?? 700,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new AppError("INTEGRATION_UNAVAILABLE", `AI provider error ${res.status}`);
  const parsed = responseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new AppError("INTEGRATION_UNAVAILABLE", "AI provider returned a malformed response");
  const msg = parsed.data.choices[0].message;
  return { content: msg.content ?? null, toolCalls: msg.tool_calls ?? [], tokensIn: parsed.data.usage?.prompt_tokens ?? 0, tokensOut: parsed.data.usage?.completion_tokens ?? 0 };
}

export async function aiConfigured(): Promise<boolean> {
  return !!(await aiRuntimeConfig()).key;
}

