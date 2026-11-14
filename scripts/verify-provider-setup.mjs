// Runs once per deployment as npm prestart; never print secrets, headers, or provider responses.
// A failed third-party service must not block the recruitment dashboard from starting.
const timeout = 9000;
async function verify(name, key, request) {
  if (!key?.trim()) {
    console.log(`[integration-check] ${name}: MISSING_KEY`);
    return;
  }
  try {
    const response = await request();
    const outcome = response.ok ? "PASS" : `HTTP_${response.status}`;
    console.log(`[integration-check] ${name}: ${outcome}`);
  } catch (error) {
    console.log(`[integration-check] ${name}: ${error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR"}`);
  }
}
const openaiKey = process.env.OPENAI_API_KEY;
const placesKey = process.env.GOOGLE_PLACES_API_KEY;
console.log(`[integration-check] AI_PROVIDER: ${["openai","none","gemini"].includes(process.env.AI_PROVIDER) ? process.env.AI_PROVIDER : "unset/unknown"}`);
await Promise.all([
  verify("OpenAI", openaiKey, () => fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "user", content: 'Reply with the word OK.' }],
      max_tokens: 8
    }),
    signal: AbortSignal.timeout(timeout)
  })),
  verify("GooglePlaces", placesKey, () => fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "X-Goog-Api-Key": placesKey, "X-Goog-FieldMask": "places.id", "Content-Type": "application/json" },
    body: JSON.stringify({ textQuery: "bookstores in Los Angeles California USA", pageSize: 1 }),
    signal: AbortSignal.timeout(timeout)
  }))
]);
