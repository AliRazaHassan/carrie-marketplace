# Storefront design audit

Date: 2026-10-29. Reviewed against: client wireframes, the Awwwards-style brief, and the live homepage at `localhost:3000`.

## Verdict

**Before this pass: the storefront was weak.** It looked like a clean SaaS landing page, not a marketplace. That is why it felt incomplete.

| Area | Before | After this pass | Still missing |
| --- | --- | --- | --- |
| Hero banner | Text + tiny floating cards, no full-bleed image | Full-bleed photo banner with overlay, search, category pills, product collage | Client brand photo / logo |
| Category tiles | Empty pastel boxes with text only | Photo tiles with name overlay | Client category photography |
| Promo banners | Dark text cards (“Meet the makers”) | Large image banners with CTA | Client campaign creative |
| Vendor banners | Tiny 96px strip, easy to miss | Full featured-shop carousel with banner, logo, products | Real shop brand assets |
| Products | Real listings, stock photos | Same | Client product photos |
| Brand | Generic “Marketplace” | Still generic until Carrie names it | Name, logo, colours, fonts |

## What is actually on the site (not fake)

- Real catalog from PostgreSQL (4 shops, published products, variants, stock, ratings)
- Real cart / checkout / sandbox payment / vendor fulfilment / admin
- Banners and photos today are **stock Unsplash images**, clearly temporary until client assets arrive
- No client brand assets exist in the onboarding questionnaire (it is blank)

## Scorecard (honest)

| Criterion | Score /10 | Notes |
| --- | --- | --- |
| First impression / WOW | 6 → targeting 8 after banner pass | Was ~3 with empty tiles and no banner |
| Visual hierarchy | 7 | Banner now leads; products second |
| Marketplace feel | 7 | Categories + featured shops + products visible |
| Brand identity | 2 | No client name, logo, or palette |
| Motion polish | 6 | Framer Motion on cards, cart, quick view, shop carousel |
| Mobile | 7 | Responsive; overflow matrix passed earlier |
| Commerce completeness | 9 | Backend and flows are strong |

## Why it still will not feel “finished” until Carrie replies

1. Marketplace name and logo are unknown.
2. No product photography from vendors.
3. No campaign / seasonal banners from the client.
4. Policies and brand colours are placeholders.

Until those arrive, the honest ceiling is a polished **demo storefront**, not Carrie’s brand site.

## Checks to run after every visual change

1. Homepage shows a full-bleed hero image (not empty cream).
2. Every category tile has a photo.
3. At least one promo banner has a photo + CTA.
4. Featured shops carousel shows a banner and products.
5. Product cards load real images (not “DEMO PLACEHOLDER”).
6. Quick view and bag drawer still work.
7. Checkout still uses server prices in USD.
