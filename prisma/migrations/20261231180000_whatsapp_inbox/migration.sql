BEGIN;
CREATE TABLE "WhatsAppConversation" (
  "id" TEXT PRIMARY KEY,
  "phoneNumberId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "leadId" TEXT REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "lastInboundAt" TIMESTAMP(3),
  "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "WhatsAppConversation_phoneNumberId_recipient_key" ON "WhatsAppConversation"("phoneNumberId","recipient");
CREATE INDEX "WhatsAppConversation_lastActivityAt_idx" ON "WhatsAppConversation"("lastActivityAt");
CREATE INDEX "WhatsAppConversation_leadId_idx" ON "WhatsAppConversation"("leadId");
CREATE TABLE "WhatsAppMessage" (
  "id" TEXT PRIMARY KEY,
  "conversationId" TEXT NOT NULL REFERENCES "WhatsAppConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "direction" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'text',
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "providerId" TEXT,
  "dedupeKey" TEXT,
  "templateName" TEXT,
  "templateLanguage" TEXT,
  "templateId" TEXT,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "attemptedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "eventAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "WhatsAppMessage_providerId_key" ON "WhatsAppMessage"("providerId");
CREATE UNIQUE INDEX "WhatsAppMessage_dedupeKey_key" ON "WhatsAppMessage"("dedupeKey");
CREATE INDEX "WhatsAppMessage_conversationId_createdAt_idx" ON "WhatsAppMessage"("conversationId","createdAt");
CREATE INDEX "WhatsAppMessage_attemptedAt_idx" ON "WhatsAppMessage"("attemptedAt");
CREATE TABLE "WhatsAppStatusEvent" (
  "id" TEXT PRIMARY KEY,
  "providerId" TEXT NOT NULL,
  "phoneNumberId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "eventAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "WhatsAppStatusEvent_providerId_idx" ON "WhatsAppStatusEvent"("providerId");
COMMIT;
