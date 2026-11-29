import { parseIntent } from "./intent";
const SHORT = /^(?:yes|yes please|please|show me something|show me|go ahead|sure|yes i am open)[.!? ]*$/i;
const usable = (text: string) => {
 const intent = parseIntent(text);
 return intent.kind === "search" && intent.keywords ? intent : undefined;
};
/** Customer constraints take precedence over model-generated filters and units. */
export function shoppingSearchContext(history: { role: string; content: string }[], message: string) {
 const previous = [...history].reverse().filter(m => m.role === "user" && !SHORT.test(m.content.trim()));
 const followUp = SHORT.test(message.trim());
 const source = followUp ? previous[0]?.content : message;
 if (!source) return followUp ? {} : undefined;
 const intent = parseIntent(source);
 if (intent.kind !== "search") return undefined;
 const prior = previous.map(m => usable(m.content)).find(Boolean);
 const alternatives = /\b(?:show|see|open to|yes)\b.{0,25}\balternatives\b|^yes i am open[.!? ]*$/i.test(message.trim());
 const budgetOnly = !intent.keywords && (intent.minPriceCents !== undefined || intent.maxPriceCents !== undefined);
 return { query: alternatives ? undefined : budgetOnly ? prior?.keywords : intent.keywords || undefined,
 min_price_cents: intent.minPriceCents ?? (alternatives ? prior?.minPriceCents : undefined),
 max_price_cents: intent.maxPriceCents ?? (alternatives ? prior?.maxPriceCents : undefined), sort: intent.sort };
}
