# Launch audit remediation

## Implemented in this change

- Blue page/band/border defaults; owner-managed logo and colors.
- Editable header/footer menus; safe local/HTTPS destinations.
- Homepage section creation/removal, copy, media, links, order and bounded product source filters.
- Published homepage/hero snapshot, admin-only preview and correct all-sections-hidden behavior.
- Existing hero editing, slide switching, desktop/mobile images and overlay strength.
- Removed hard-coded example AD placements; ordinary listings are not labelled paid advertisements.
- Promo images supported; seeded testimonials hidden by default until owner verifies them.
- Informational page drafts/publication and public URL redirects with loop validation; published pages join the sitemap.
- Email editors can send clearly labelled samples to an explicitly entered test mailbox; provider acceptance is not proof of inbox delivery.
- Seven policy editors with private drafts, explicit owner approval, publication and prior-version restore.
- Nineteen transactional email editors, placeholder validation, plain-text preview and published-only runtime overrides.
- Existing databases are not rewritten by redeploy seeding: vendor branding, catalog data and admin copy are preserved.
- Database-backed uploaded images and private attachments; existing disk assets remain readable.
- Vendor history pagination/date filters/CSV; admin history filters/pagination and separate Connect/bank exports.
- Quick-view hover/focus request sharing without long-lived stock caching.
- Placeholder support@example.com migrated to the authorized care@abundancexchange.com only; custom addresses preserved.

## Controls

Admin → Website customization: appearance, navigation, footer, policies, email templates.
Admin → Homepage: save draft edits, preview, then publish layout and hero together.
Admin → Content: campaigns, testimonials and journal. These edits retain their existing immediate-save/publish semantics.
Admin → Integrations: SMTP server, sending identity, keys, verification and automatic sending.
Vendor → Products / Store settings: product photos and shop logo/banner uploads.

## Verification and limits

Run typecheck, lint, unit/integration tests, build and desktop/mobile Playwright on the release candidate.
Existing tests cover vendor image upload and product moderation. New tests cover durable storage, private-file isolation, upload size/content/auth restrictions, CMS authorization/revision control, publish separation and email-template runtime.
Storage writes are now in MySQL, consuming existing database disk space. Existing local files already lost on an earlier deployment cannot be recovered by this change; re-upload originals. Legacy disk files are readable but not automatically copied until accessed (see storage code).

## External launch acceptance still required

- Owner-reviewed policy/business wording, authentic testimonials and real approved vendor/supplement inventory.
- Google account popup completion with the owner's authorized test identity.
- Real inbox delivery checks for transactional notifications (SMTP connection verification alone is not delivery).
- Stripe sandbox Connect activation, connected-account webhook, vendor onboarding/KYC and transfer/bank-payout lifecycle with failure/refund/retry cases.
- Tax/business rules for launch markets. This release does not invent jurisdiction-based tax settings or activate real money.

Do not mark these external acceptance items complete merely because the relevant code or settings exist.
