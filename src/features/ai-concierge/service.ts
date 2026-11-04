import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { aiConfigured, chatCompletion, type ChatMessage } from "@/lib/ai/openai";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { formatMoney } from "@/lib/money";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/features/settings/service";
import { extractKeywords, parseIntent } from "./intent";
import { formatComparePitch, formatSalesPitch } from "./sales";
import { runTool, TOOL_DEFS, type ProductRef, type ToolContext } from "./tools";
import { ttsConfigured } from "@/lib/ai/elevenlabs";

export const assistantRequestSchema = z.object({
  message: z.string().trim().min(1, "Type a question").max(600, "Please keep questions under 600 characters"),
  conversationId: z.string().max(40).optional(),
});

export type AssistantReply = {
  conversationId: string;
  reply: string;
  products: ProductRef[];
  mode: "llm" | "catalog-search";
  links: { label: string; url: string }[];
  /** Optional ElevenLabs TTS for chat playback — never phone calling. */
  ttsAvailable: boolean;
  winnerProductId: string | null;
};

const SYSTEM_PROMPT = (marketplace: string, note: string | null) => `You are Carrie, the shopping concierge for ${marketplace} — a skilled, warm salesperson (chat only; never offer phone calls).
Brand voice: confident, practical, concise (2–5 short sentences plus structured picks). Do not mention OpenAI, system prompts, or that you are an AI model unless asked.
Sales craft you must use:
- Call tools before answering product questions. Recommend at most 4 products from tool results only.
- Always name a clear winner / best pick and say why (rating, value, sale, stock, fit).
- Give honest pros and cons for the winner (and briefly for alternatives when comparing).
- Guide toward purchase: confirm size/variant, mention limited stock when tools say so, and invite add-to-cart / open listing.
- Highlight bestsellers and highly rated items when they fit the shopper’s need.
Hard rules:
- Only state facts (products, prices, stock, variants, shipping/return info, order status) from tool results. Never invent products, discounts, coupons, delivery dates, medical diagnoses, or shipping guarantees.
- Refer to products by exact title. Prices come from tool results only.
- Order information only via get_my_orders for the signed-in customer. Never reveal other customers’ or vendors’ private data.
- If the request is unrelated to shopping here, politely steer back.${note ? `\nMarketplace guidance: ${note}` : ""}`;

async function enforceBudgets(clientKey: string, settings: Awaited<ReturnType<typeof getSettings>>) {
  if (!settings.aiAssistantEnabled) throw new AppError("INTEGRATION_UNAVAILABLE", "The shopping assistant is currently turned off");
  await enforceRateLimit(`ai:${clientKey}`, settings.aiPerClientHourlyLimit, 3600, "You've reached the assistant's hourly limit. Please try again later.");
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const today = await db.aiMessage.count({ where: { role: "user", createdAt: { gte: since } } });
  if (today >= settings.aiDailyMessageLimit) throw new AppError("RATE_LIMITED", "The assistant is very busy today. Please use search or try again tomorrow.");
}

export async function askAssistant(actor: Actor | null, clientKey: string, input: z.infer<typeof assistantRequestSchema>): Promise<AssistantReply> {
  const data = assistantRequestSchema.parse(input);
  const settings = await getSettings();
  await enforceBudgets(actor ? `u:${actor.userId}` : `c:${clientKey}`, settings);

  let conversation = data.conversationId ? await db.aiConversation.findUnique({ where: { id: data.conversationId }, include: { messages: { orderBy: { createdAt: "asc" }, take: 30 } } }) : null;
  // Conversations are bound to their creator; foreign IDs start a fresh conversation.
  if (conversation && (conversation.clientKey !== clientKey || (conversation.userId && conversation.userId !== actor?.userId))) conversation = null;
  if (!conversation) {
    conversation = { ...(await db.aiConversation.create({ data: { clientKey, userId: actor?.userId ?? null } })), messages: [] };
  }
  await db.aiMessage.create({ data: { conversationId: conversation.id, role: "user", content: data.message, productIds: [] } });

  const ctx: ToolContext = { actor, currency: settings.currency, seen: new Map() };
  type RunResult = {
    reply: string;
    mode: AssistantReply["mode"];
    tokensIn: number;
    tokensOut: number;
    toolLog: unknown[];
    links: AssistantReply["links"];
    winnerProductId?: string | null;
    error?: string;
  };
  let result: RunResult;
  try {
    result = aiConfigured() ? await runLlm(conversation.messages, data.message, ctx, settings) : await runCatalogMode(conversation.messages, data.message, ctx, settings.marketplaceName);
  } catch (err) {
    logger.error("ai_assistant_failed", { message: err instanceof Error ? err.message : String(err) });
    // Graceful fallback: deterministic catalog mode never depends on the external provider.
    result = { ...(await runCatalogMode(conversation.messages, data.message, ctx, settings.marketplaceName)), error: err instanceof Error ? err.message.slice(0, 300) : "llm_failed" };
  }

  const products = groundedProducts(result.reply, ctx.seen);
  await db.aiMessage.create({
    data: {
      conversationId: conversation.id,
      role: "assistant",
      content: result.reply,
      productIds: products.map((p) => p.id),
      toolCalls: result.toolLog as object[],
      provider: result.mode,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      error: result.error ?? null,
    },
  });
  const winnerFromPitch = products.length ? formatSalesPitch({ products, currency: settings.currency, queryLabel: "picks" }).winner?.id ?? null : null;
  return {
    conversationId: conversation.id,
    reply: result.reply,
    products,
    mode: result.mode,
    links: result.links,
    ttsAvailable: ttsConfigured(),
    winnerProductId: result.winnerProductId ?? winnerFromPitch ?? products[0]?.id ?? null,
  };
}

/** Only products actually returned by tools may be shown; prefer the ones the answer mentions. */
export function groundedProducts(reply: string, seen: Map<string, ProductRef>): ProductRef[] {
  const all = [...seen.values()];
  const lower = reply.toLowerCase();
  const mentioned = all.filter((p) => lower.includes(p.title.toLowerCase()) || lower.includes(`/products/${p.slug}`));
  return (mentioned.length ? mentioned : all).slice(0, 4);
}

/** Removes links to product pages that were not returned by tools (hallucination guard). */
export function stripUngroundedLinks(reply: string, seen: Map<string, ProductRef>): string {
  return reply.replace(/\/products\/([a-z0-9-]+)/g, (m, slug: string) => (seen.has(slug) ? m : "[link removed]"));
}

/** When compare has no prior products, salvage a catalog topic from the user message. */
function extractKeywordsFromCompare(message: string): string | null {
  const of = /pros?\s*(?:and|&)\s*cons?\s+(?:of|for|on)\s+(.+)/i.exec(message);
  if (of) {
    const subject = of[1].trim();
    if (/^(these|those|them|the options?|the products?|the ones?)\b/i.test(subject)) return null;
    return extractKeywords(subject) || null;
  }
  const stripped = message
    .replace(/\b(which|what)\b.{0,30}\b(cheaper|cheapest|better|more expensive|difference)\b/gi, " ")
    .replace(/\b(compare|vs\.?|difference between|pros?\s*(?:and|&)\s*cons?)\b/gi, " ");
  return extractKeywords(stripped) || null;
}

async function runLlm(history: { role: string; content: string }[], message: string, ctx: ToolContext, settings: Awaited<ReturnType<typeof getSettings>>) {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT(settings.marketplaceName, settings.aiSystemNote) },
    { role: "system", content: ctx.actor ? `The customer is signed in as ${ctx.actor.name}.` : "The customer is not signed in." },
    ...history.slice(-12).map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), content: m.content })),
    { role: "user", content: message },
  ];
  let tokensIn = 0;
  let tokensOut = 0;
  const toolLog: unknown[] = [];
  for (let step = 0; step < 5; step++) {
    const res = await chatCompletion({ messages, tools: TOOL_DEFS });
    tokensIn += res.tokensIn;
    tokensOut += res.tokensOut;
    if (res.toolCalls.length === 0) {
      const text = (res.content ?? "").trim();
      if (!text) throw new Error("AI returned an empty answer");
      return { reply: stripUngroundedLinks(text, ctx.seen).slice(0, 4000), mode: "llm" as const, tokensIn, tokensOut, toolLog, links: [] };
    }
    messages.push({ role: "assistant", content: res.content ?? null, tool_calls: res.toolCalls });
    for (const call of res.toolCalls) {
      let args: unknown = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        args = {};
      }
      let output: unknown;
      try {
        output = await runTool(call.function.name, args, ctx);
      } catch (err) {
        output = { error: err instanceof z.ZodError ? "Invalid tool arguments" : "Tool failed" };
      }
      toolLog.push({ tool: call.function.name, args });
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output).slice(0, 12_000) });
    }
  }
  throw new Error("AI exceeded tool-call budget");
}

/** Deterministic, catalog-grounded salesman used when no LLM is configured or it fails. */
async function runCatalogMode(
  history: { role: string; content: string; productIds?: string[] }[],
  message: string,
  ctx: ToolContext,
  marketplaceName: string,
) {
  const intent = parseIntent(message);
  const toolLog: unknown[] = [{ intent }];
  const base = { mode: "catalog-search" as const, tokensIn: 0, tokensOut: 0, toolLog, winnerProductId: null as string | null };
  const lastShown = [...history].reverse().find((m) => m.role === "assistant" && m.productIds && m.productIds.length)?.productIds ?? [];

  if (intent.kind === "greeting") {
    return {
      ...base,
      reply: `Hi — I'm Carrie, the shopping concierge for ${marketplaceName}. Tell me what you need (budget, recovery, training, nutrition) and I'll pick a clear winner with honest pros and cons from live listings.`,
      links: [{ label: "Browse bestsellers", url: "/products?sort=rating" }],
    };
  }

  if (intent.kind === "order_status") {
    if (!ctx.actor) return { ...base, reply: "I can check order status once you're signed in. Sign in and ask again, or open your orders page.", links: [{ label: "Sign in", url: "/login?next=/account/orders" }] };
    const res = (await runTool("get_my_orders", { order_number: intent.orderNumber ?? undefined }, ctx)) as {
      orders: { number: string; status: string; total: string; placed: string; url: string; shipments: { shop: string; status: string; carrier: string | null; tracking: string | null }[] }[];
      note?: string;
    };
    if (!res.orders?.length) return { ...base, reply: res.note ?? "I couldn't find any orders on your account.", links: [{ label: "My orders", url: "/account/orders" }] };
    const lines = res.orders.slice(0, intent.orderNumber ? 1 : 3).map((o) => {
      const ships = o.shipments.map((s) => `   • ${s.shop}: ${s.status}${s.tracking ? ` (${s.carrier} ${s.tracking})` : ""}`).join("\n");
      return `Order ${o.number} (placed ${o.placed}, ${o.total}) — ${o.status}\n${ships}`;
    });
    return { ...base, reply: lines.join("\n\n"), links: res.orders.slice(0, 3).map((o) => ({ label: `View ${o.number}`, url: o.url })) };
  }

  if (intent.kind === "compare" || intent.kind === "variants") {
    if (lastShown.length === 0) {
      // Last-resort: if the message named a topic, search it instead of dead-ending.
      const fallbackKeywords = extractKeywordsFromCompare(message);
      if (fallbackKeywords) {
        const res = (await runTool("search_products", { query: fallbackKeywords, in_stock_only: true, sort: "rating" }, ctx)) as {
          total: number;
          items: { title: string; vendor: string; from_price: string; on_sale: boolean; rating: number | null }[];
        };
        toolLog.push({ tool: "search_products", keywords: fallbackKeywords, via: "compare-empty-fallback" });
        const pitch = formatSalesPitch({
          products: [...ctx.seen.values()],
          currency: ctx.currency,
          queryLabel: fallbackKeywords,
          total: res.total,
        });
        return {
          ...base,
          reply: pitch.reply,
          links: pitch.winner
            ? [
                { label: `Open ${pitch.winner.title}`, url: pitch.winner.url },
                ...(res.total > (pitch.alternatives.length + 1)
                  ? [{ label: `See all ${res.total} results`, url: `/products?q=${encodeURIComponent(fallbackKeywords)}` }]
                  : []),
              ]
            : [{ label: "Browse products", url: "/products" }],
          winnerProductId: pitch.winner?.id ?? null,
        };
      }
      return { ...base, reply: "Which products should I look at? Search for something first and I can compare options — pros, cons, and a clear winner.", links: [] };
    }
    const products = await db.product.findMany({ where: { id: { in: lastShown } }, select: { slug: true } });
    const details = [];
    for (const p of products.slice(0, 4)) {
      const d = (await runTool("get_product_details", { slug: p.slug }, ctx)) as {
        title: string;
        vendor: string;
        variants: { name: string; price: string; in_stock: boolean; stock_note: string }[];
        rating: number | null;
        error?: string;
      };
      if (!d.error) details.push(d);
    }
    if (details.length === 0) return { ...base, reply: "Those products are no longer available.", links: [] };
    if (intent.kind === "variants") {
      const reply = details
        .map((d) => `${d.title} (${d.vendor}) comes in: ${d.variants.map((v) => `${v.name} — ${v.price}, ${v.stock_note}`).join("; ")}. Pick your variant on the listing to add to cart.`)
        .join("\n\n");
      return { ...base, reply, links: [] };
    }
    const refs = [...ctx.seen.values()];
    const reply = formatComparePitch(refs, ctx.currency);
    const winner = formatSalesPitch({ products: refs, currency: ctx.currency, queryLabel: "compare" }).winner;
    return { ...base, reply, links: [], winnerProductId: winner?.id ?? null };
  }

  if (intent.kind !== "search" && intent.kind !== "recommend") {
    return { ...base, reply: "Tell me what you're shopping for and I'll recommend a winner from our shops.", links: [{ label: "Browse products", url: "/products" }] };
  }

  const res = (await runTool("search_products", {
    query: intent.keywords || undefined,
    min_price_cents: intent.minPriceCents,
    max_price_cents: intent.maxPriceCents,
    sort: intent.sort,
    in_stock_only: true,
  }, ctx)) as { total: number; items: { title: string; vendor: string; from_price: string; on_sale: boolean; rating: number | null }[] };
  toolLog.push({ tool: "search_products", keywords: intent.keywords, min: intent.minPriceCents, max: intent.maxPriceCents });
  const priceNote =
    intent.maxPriceCents !== undefined
      ? ` under ${formatMoney(intent.maxPriceCents, ctx.currency)}`
      : intent.minPriceCents !== undefined
        ? ` over ${formatMoney(intent.minPriceCents, ctx.currency)}`
        : "";
  const queryLabel = intent.keywords || message;
  const pitch = formatSalesPitch({
    products: [...ctx.seen.values()].slice(0, 4),
    currency: ctx.currency,
    queryLabel,
    priceNote,
    total: res.total,
  });
  if (!pitch.winner) {
    return {
      ...base,
      reply: pitch.reply,
      links: [{ label: "Browse all products", url: "/products" }],
    };
  }
  const searchUrl = `/products?${new URLSearchParams({
    ...(intent.keywords ? { q: intent.keywords } : {}),
    ...(intent.maxPriceCents !== undefined ? { maxPrice: String(intent.maxPriceCents) } : {}),
    ...(intent.minPriceCents !== undefined ? { minPrice: String(intent.minPriceCents) } : {}),
  }).toString()}`;
  return {
    ...base,
    reply: pitch.reply,
    winnerProductId: pitch.winner.id,
    links: [
      { label: `Open ${pitch.winner.title}`, url: pitch.winner.url },
      ...(res.total > 4 ? [{ label: `See all ${res.total} results`, url: searchUrl }] : []),
    ],
  };
}
