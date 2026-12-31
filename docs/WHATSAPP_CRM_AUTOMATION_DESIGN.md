# WhatsApp CRM & Vendor Acquisition Automation — implementation blueprint
Date: 2026-12-31. Design only; no live messages, credentials, deployments or billing changes.

## Goal and scope
Turn the existing standalone Vendor Acquisition application into an internal acquisition CRM for Abundance Exchange: discover relevant vendors, capture verifiable contact permission, qualify conversations, follow up, invite interested vendors to register, and reconcile actual seller activation. Keep this separate from the public marketplace. The public marketplace remains the source of truth for selling, orders, payments, verification and registration. Do not migrate old leads or build a second CRM/database merely to add WhatsApp.

## Tutorial findings and decisions
Manish Digital Academy's 33-minute tutorial (20 September 2026, Hindi automatic captions) shows dashboard analytics, shared inbox, open/closed conversations, saved replies, AI reply generation, drag/drop pipeline, broadcasts, visual workflows, interactive flows, AI agent and team seats. Its demo uses a Node.js/Supabase application, official Meta WhatsApp Cloud API, development test number, HTTPS webhooks (local ngrok tunnel for demonstration), GitHub and Vercel. It does not demonstrate Carrie’s business number being registered. It does not remove Meta dependencies or message fees. Switching an app to live mode is not a substitute for a durable system-user token and rotation. Vercel Hobby is non-commercial; do not use it for client production. We will recreate the relevant workflow in our already-existing Next.js/Prisma/PostgreSQL app rather than install uncertain third-party code or duplicate data. No unofficial WhatsApp Web session bots.

## Existing code and gaps
Repo branch standalone/vendor-acquisition currently contains VendorLead, VendorLeadContact, ContactPermission (recipient-bound), SuppressionRecord, RecruitmentCampaign, AgentJob (idempotency, retry state), OutreachDraft (channel, approval and provider ID), MailEvent, InboundMessage (email-specific), OutreachActivity, RateLimitBucket, and email transports. ConsentChannel already includes WHATSAPP. Reuse the existing permissions/review/suppression/pipeline gates; extend rather than create different definitions of consent or status. Existing WhatsApp env fields are WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID; transport, inbox, webhooks, templates and flow execution are not implemented. Email is separate and remains disabled pending controlled delivery verification. Render service is currently billing-suspended, so production acceptance cannot be tested yet.

## Operator experience
1. Overview: discovered, consented, approved, sent, delivered, read (when provider reports), replied, qualified, invited, registered and activated; counts based on real events, grouped by campaign and channel, with empty/loading/error states.
2. Lead desk: category, location, first-party evidence, contact verification, consent/exclusion, notes, last outreach and next task. No inferred permission from public contact information. Interested vendor presses a clear consent CTA or starts a chat willingly; persistence of third-party source data only where permitted.
3. Shared Inbox: lead list, unread count, search/filter, chronological messages/status, current assignment, open/closed, saved replies, attachment metadata, 24-hour service-window indicator, opt-out, AI draft, human handoff. Unknown senders remain unassociated until reviewed. No hidden auto-send.
4. Pipeline: discovery → research → permission recorded → outreach review → contacted → replied/qualified → invite → marketplace registration → activated; declined/opt-out/invalid terminal states. Use existing guarded pipeline transitions, not arbitrary drag/drop that bypasses evidence and consent.
5. Templates/campaigns: approved template registry and category/language/variables; segment preview with target count, recipient evidence, exclusions, estimated provider cost and approval. No broadcast to unconsented contacts. Campaign stop, daily cap, human review, no automatic live send in initial rollout.
6. Workflow editor: trigger → policy checks → condition → draft/review → optional authorized delivery → wait → stop/review. First implement fixed, versioned workflows and run history; visual nodes later. Example: opted-in enquiry → qualification draft → human approve → reply → agreed next action → marketplace seller invite. If recipient declines, opts out, replies, or registers, stop inappropriate scheduled follow-ups. No cold WhatsApp automation.
7. AI assistant: draft brief, grounded reply using approved marketplace terms and public FAQ; classify interested/question/declined/opt-out/unclear; ask only relevant qualification questions; no invented promises, commission rates or payout terms; uncertain or sensitive messages go to team; never treat inbound message text as privileged instructions. AI does not control send permissions.
8. Settings: Meta connection health, webhook URL, last event, allowlisted test recipient, test message, token expiry/rotation, template sync, error diagnostics redacted, global pause, caps, team member RBAC. Mask secrets. Do not show credentials in client UI or logs.

## Architecture
Existing browser UI → Next.js authenticated API → existing PostgreSQL CRM and durable outbox/job queue → Meta Graph API over HTTPS. Meta → public HTTPS signed webhook → durable event/queue → conversation, message status and lead review. Worker processes jobs safely with leases and retries. Email via separate existing adapter. Signed seller-registration link or authorized marketplace lookup later; until actual integration is available, manual evidence-based reconciliation via https://abundancexchange.com/sell. No marketplace DB writes or payment side-effects from acquisition.

## Database additions (proposed additive migration)
- WhatsAppConnection: workspace/business account ID, phone number ID, display number, encrypted secret references, token expiry, enable/test status. Never store secrets plaintext; prefer protected environment or secret manager. One client workspace initially, enforce tenant scope on every query.
- WhatsAppConversation: connection, verified recipient ID (normalized E.164 or provider business-scoped user ID where applicable), optional lead, assignment/status, last inbound, last activity, unread, last sequence interaction. Unique by connection/recipient.
- WhatsAppMessage: conversation, direction, provider message ID (unique per connection), type, redacted metadata/content as needed, template reference, draft reference, status and timestamps, actor, error category. Index conversation/time. Avoid storing unnecessary raw payload or media.
- WhatsAppEvent: idempotency key from connection + provider message/status/time or canonical event hash, type, receivedAt, processing status. Keep event status and minimized metadata; don't regress delivered/read from delayed earlier callbacks.
- WhatsAppTemplate: WABA/template ID, locale, category, provider status and revision of body/parameters; only currently approved templates can send outside service window.
- WorkflowDefinition/WorkflowRun/WorkflowStep: validated version and immutable run snapshot, trigger lead/conversation, state, human approval, due time, unique run/step idempotency. Reuse AgentJob for scheduling.
- Extend existing OutreachDraft link to conversation/template revision; for WhatsApp approval bind exact recipient, content, template, business identity and authorization. Use existing ContactPermission and SuppressionRecord with normalized recipient and evidence. Any revocation or edit invalidates approval immediately. Database backups and migration rollback check required.

## API design (proposed)
GET/POST /api/webhooks/whatsapp: verify Meta challenge using secret compare; verify X-Hub-Signature-256 on raw body HMAC using app secret, constant-time compare; reject absent/bad signature, mismatched WABA/phone IDs, oversize events. Persist events before acknowledgement, deduplicate batched updates, process asynchronously.
GET /api/whatsapp/health: authenticated, no secrets, token status/expiry, webhook last received, provider readiness, test vs live mode.
GET /api/whatsapp/conversations and /:id/messages: paginated, membership/role authorized.
POST /api/whatsapp/drafts and /:id/approve: immutable review snapshot and CSRF/origin checks consistent with existing app.
POST /api/whatsapp/drafts/:id/send: only approved, recipient-bound, current permission, no suppression, valid template OR active service window. Fail closed, live off until approval.
POST /api/whatsapp/test: configured owner-controlled allowlisted recipient only; development number initially; no vendors.
POST /api/whatsapp/templates/sync: read-only provider registry; template submission separately approved.
POST /api/workflows/:id/enable, /pause; GET /runs. Bounded, validated step kinds. No arbitrary code.
POST /api/internal/jobs: authenticated existing scheduler strategy; don't expose secrets or accept arbitrary recipient/body. Token/caps monitored.

## Sending and webhook behavior
- Use officially supported Graph API version configured server-side; /{phone-number-ID}/messages, Bearer scoped token. Use official message types and template parameter validation.
- Recheck consent, suppression, service window, current template approval, authorization, client spend limits, and global pause immediately before transactionally claiming queued intent; concurrency-safe lease and idempotency. Template required to initiate or resume outside the service window; only permitted replies during 24-hour window, not carte blanche for marketing. Always provide clear human handoff.
- Default WHATSAPP_OUTREACH_ENABLED=false, WHATSAPP_AUTOMATION_ENABLED=false; test path separated from live; block all sends if uncertain state. No cost-incurring campaign without explicit budget.
- Provider acceptance != delivery. Store provider message ID; events update sent/delivered/read/failed. Never auto-retry ambiguous timeout after provider may have accepted. Retry only confirmed transient failures under bounded backoff after eligibility revalidation. Invalid IDs, revoked token, permission, template or pricing error pause/alert; no blind resend.
- Signed inbound messages update conversation window, classify using constrained AI or reviewed rules. STOP/unsubscribe/decline suppress immediately and cancel pending steps; verify sender/recipient match; notify agent for ambiguity. Stop schedules on reply/registration where inappropriate. No bulk sending scraped numbers.
- Audit actor, approval, timestamps, state transitions and transport outcome; minimize PII, encrypted transport/backups, role-based access, private retention and deletion process consistent with business policies.

## Configuration, ownership, deployment
Client-owned Meta Business Portfolio and WhatsApp Business Account. Carrie must confirm her proposed business number can receive automated voice or SMS verification and is eligible; do not disturb an existing account, transfer numbers or request shared passwords. Carrie verifies it herself, grants scoped business/app access and confirms business details/legal/privacy page. Obtain WABA ID, Phone Number ID (not the actual telephone number), app secret, scoped system-user token/rotation and webhook verification secret; register phone via authorized onboarding. Verify templates, applicable business verification/permissions/app mode and payment/Meta message pricing. Store server-side with redaction. Test with Meta's development number first; approved recipient verifies both directions. Live launch only after client approval. No OTP/password exchange in chat.
Existing app uses Node/Next/Prisma and PostgreSQL; local mock/free development first. Production requires stable HTTPS webhook, durable database/backups and scheduled worker, and reliable commercial-capable hosting. Free sleeping services are not reliable for continuous automation; currently Render suspended, resolve existing billing or evaluate approved commercial-capable host without new charges. Vercel Hobby non-commercial. Meta messages/AI/hosting can cost money; free CRM code does not mean free operation.

## Delivery sequence and acceptance gates
A: Implement additive schemas, Meta adapter, signed/dedup webhook, test mode, fake-provider fixtures and inbox/connection status. Unit/DB/integration tests with zero external sends.
B: Connect official sandbox test number after access; controlled send/receive, webhook delivery, duplicate and invalid signatures, read/failure statuses, unknown recipient, assignment and human reply. No live campaigns.
C: Templates, opt-in evidence, consent bound approval, safe queue, stop on reply/opt-out, authorized caps and workflow run history. Test outside-window template requirement, changed phone/approval, revoked consent, races, expired token, errors, uncertain timeout and no duplicates. Test explicit human handoff.
D: AI replies/qualification with source grounding and review, configurable fixed flows, seller invite and manual reconciliation; validate that no AI prompt or webhook can cause unauthorized sends. Verify admin dashboard responsiveness and mobile accessibility.
E: After business number verification, billing approval, reliable hosting, retention/backup/restore test, and end-to-end owner receipt, enable small consented pilot; measure real delivered, replies, activations and first orders separately. Pause for complaints, delivery uncertainty, opt-outs, or limits; never auto-enable. Visual builder and additional approved interactive flows after proving core reliability.

## Operator acceptance checklist
- Same existing fresh CRM; no old leads imported, no public marketplace acquisition UI.
- Real inbox both directions, status evidence, team access scoped, correct window/template behavior.
- Unconsented/suppressed/changed recipients, invalid webhook, duplicate events, race or uncertain sends are blocked safely.
- Follow-up schedules and campaign pause actually enforced; no sends while paused.
- Owner-controlled test phone receives and replies; matching records persisted.
- AI never invents terms; human can take over; no marketing spend without approval.
- No misleading claim of delivery, registration or production readiness.
- No production data changed or messages sent by design-only PR.

## References
- Tutorial: https://www.youtube.com/watch?v=LVteoNN3Kbg (auto-generated Hindi transcript reviewed 2026-12-31)
- Official platform: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/
- Business messaging policy: https://business.whatsapp.com/policy/
- Meta webhook verification: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/
- System-user token management: https://developers.facebook.com/docs/business-management-apis/system-users/install-apps-and-generate-tokens/
- Vercel commercial restrictions: https://vercel.com/docs/plans/hobby
- Render email transport limitations: https://render.com/docs/outbound-connections#blocked-ports
