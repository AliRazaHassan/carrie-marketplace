import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/integration-runtime", () => ({ managedIntegration: vi.fn(async () => null) }));
import { managedIntegration } from "@/lib/integration-runtime";
import { aiConfigured, chatCompletion } from "@/lib/ai/openai";
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("uses the official endpoint and enforces the initial tool choice", async () => {
  vi.mocked(managedIntegration).mockResolvedValue(null);
  vi.stubEnv("AI_PROVIDER", "openai"); vi.stubEnv("OPENAI_API_KEY", "unit_key"); vi.stubEnv("OPENAI_BASE_URL", "http://127.0.0.1/private");
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content: "Grounded reply" } }], usage: { prompt_tokens: 5, completion_tokens: 3 } }));
  vi.stubGlobal("fetch", fetcher);
  const result = await chatCompletion({ messages: [{ role: "user", content: "Find a roller" }], tools: [{ type: "function", function: { name: "search_products", description: "Catalog", parameters: { type: "object" } } }], toolChoice: "required" });
  expect(result.tokensIn).toBe(5);
  expect(fetcher.mock.calls[0][0]).toBe("https://api.openai.com/v1/chat/completions");
  const body = JSON.parse((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
  expect(body.tool_choice).toBe("required");
});
it("respects an explicitly disabled admin configuration", async () => {
  vi.mocked(managedIntegration).mockResolvedValue({ enabled: false, config: { managed: true }, secrets: { apiKey: "unit_key" } });
  expect(await aiConfigured()).toBe(false);
  await expect(chatCompletion({ messages: [{ role: "user", content: "Hello" }] })).rejects.toThrow("not configured");
});
