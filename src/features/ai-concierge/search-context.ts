import { parseIntent } from "./intent";

/** Customer constraints take precedence over model-generated filters and units. */
export function shoppingSearchContext(history: { role: string; content: string }[], message: string) {
  const followUp = /^(?:yes|yes please|please|show me something|show me|go ahead|sure|yes i am open)[.!? ]*$/i.test(message.trim());
  const source = followUp
    ? [...history].reverse().find(m => m.role === "user" && !/^(?:yes|yes please|please|show me something|show me|go ahead|sure|yes i am open)[.!? ]*$/i.test(m.content.trim()))?.content
    : message;
  if (!source) return undefined;
  const intent = parseIntent(source);
  if (intent.kind !== "search") return undefined;
  return { query: intent.keywords || undefined, min_price_cents: intent.minPriceCents, max_price_cents: intent.maxPriceCents, sort: intent.sort };
}
