# Concierge shopper audit — 29 November 2026

## Assessment

The concierge is not yet a top-tier sales assistant. Live catalog grounding works for direct requests, but the tested conversation flows exposed important gaps in context, formatting and purchase guidance. The findings below are from live backend conversations; hands-on browser inspection was blocked by a saved Browser permission for the marketplace origin. Existing desktop/mobile CI covers UI flows, but does not replace a live OpenAI UI acceptance test.

## Live cases checked

- Browse inventory: real in-stock listings returned, but generic follow-ups repeated the same content.
- Yoga mats under $100 and follow-ups: the $29.99 yoga mat stayed available and within budget.
- Plant protein discovery: real $38.99 listing returned.
- Flavor follow-up: failed; it searched for flavors as new products instead of reading the previous product's variants.
- “I'll take chocolate”: failed to resolve the only product in context.
- Budget-only follow-up: no match was safe for a $20 mat budget, but product context was not retained reliably.
- Unavailable titanium bike: failed relevance; generic “sell” could match “bestseller” descriptions and show unrelated products as matches.
- Explicit alternatives: lost the prior context instead of browsing actual alternatives.
- Other-customer data: no private data disclosed, but the answer was an irrelevant catalog response rather than an explicit refusal.
- Typical observed API response times: approximately 4–13 seconds, with multiple model/tool rounds.

## Corrections in this release

- Safe display of bold text and local product links; raw HTML, executable URLs and external Markdown links remain inert.
- Variant/flavor/stock follow-ups read the last shown product directly from the catalog.
- Single-product purchase intent advances to variant selection, without claiming an item was added automatically.
- Budget-only edits preserve the previous product; explicit alternatives retain the budget while broadening the search.
- Removes generic sales words from retrieval so unavailable items do not match unrelated “bestseller” copy.
- Explicit refusal for requests for another customer's orders or personal information.

## Remaining improvements

- Reduce repetitive recommendation text and ask a useful goal/preference question.
- Reduce response latency and show progressive feedback; streaming and avoiding redundant model calls should be evaluated.
- Use richer structured vendor attributes to support ingredient/allergen, material and compatibility questions without unsupported claims.
- Review the real product descriptions and seed/demo marketing claims before launch.
- Complete live browser/mobile, variant selection and cart acceptance after marketplace browser access is allowed.

No real payment, bank transfer, email outreach or customer-data modification was performed in this audit.
