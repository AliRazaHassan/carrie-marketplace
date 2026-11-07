# Placeholder defaults that need a client decision

Nothing below was provided by the client, so each value is a clearly labeled, configurable default. Most can be changed
by an admin at **Admin → Settings** (stored in `MarketplaceSettings`); the rest are environment variables.

| Area | Current default | Where to change |
| --- | --- | --- |
| Marketplace name / brand | "Abundance Exchange" (Health + Wellness + Fitness niche), slate palette, no client logo yet | Admin → Settings (name, tagline, hero text); colours in `src/app/globals.css` |
| Categories | Fitness Equipment, Activewear, Supplements & Nutrition, Yoga & Mindfulness, Recovery & Self-Care, Wellness Essentials | Admin → Categories |
| Support email | support@example.com | Admin → Settings |
| Currency | USD | `MarketplaceSettings.currency` (single currency) |
| Default commission | 10% (demo category override: Jewelry 12%; demo vendor override: Northwind 8%) | Admin → Commissions / Categories / vendor page |
| Shipping | $5.99 flat per vendor; free when a vendor's subtotal ≥ $75 | Admin → Settings |
| Tax | 0% (no tax engine; jurisdiction unknown) | Admin → Settings (single flat rate). A real tax service is out of scope until jurisdiction is known. |
| Product moderation | On (new listings need admin approval) | Admin → Settings |
| Payout hold | 7 days after payment; minimum payout $25.00 | Admin → Settings |
| Stock reservation | 30 minutes during checkout | Admin → Settings |
| Return window | 30 days | Admin → Settings |
| Shipping / return policy text | Marked "PLACEHOLDER — pending client policy" | Admin → Settings |
| Terms, privacy, cookies, vendor terms, vendor returns | Draft template pages under `/policies/*` (accordion UI); still need counsel-approved text | Edit `src/lib/policies.ts`; shipping/returns body also via Admin → Settings |
| AI assistant | Enabled; 500 messages/day, 30 per client per hour; catalog-search mode until a model key is set | Admin → Settings; `AI_PROVIDER`, `OPENAI_*` |
| Recruitment scoring weights | product demand, margin potential, inventory/fulfillment, partnership readiness, catalog quality, digital distribution (legacy keys still accepted) | Admin → Settings; Acquisition → Settings |
| Google Places discovery | Off until key set | `GOOGLE_PLACES_API_KEY` |
| WhatsApp outreach | Stub / blocked | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` + approved templates + opt-in |
| Founding 50 campaign | Draft until commercial approval; landing at `/founding-sellers` | Admin → Acquisition → Campaigns |
| Payment gateway | Built-in sandbox (no money moves) | `PAYMENT_PROVIDER=stripe` + keys (see deployment.md) |
| Email delivery | `log` — notifications are queued, not delivered | `EMAIL_PROVIDER=resend` + `RESEND_API_KEY`, `EMAIL_FROM` |
| File storage | Local disk (`UPLOAD_DIR`) | Needs a persistent disk; object storage is not implemented |
