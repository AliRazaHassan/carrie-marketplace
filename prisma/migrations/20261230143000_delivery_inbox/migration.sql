BEGIN;
SET LOCAL lock_timeout = '15s';
ALTER TABLE "OutreachDraft" ADD COLUMN "transport" TEXT, ADD COLUMN "messageId" TEXT, ADD COLUMN "deliveryStatus" TEXT NOT NULL DEFAULT 'UNKNOWN', ADD COLUMN "deliveryUpdatedAt" TIMESTAMP(3);
CREATE INDEX "OutreachDraft_providerMessageId_idx" ON "OutreachDraft"("providerMessageId");
CREATE INDEX "OutreachDraft_messageId_idx" ON "OutreachDraft"("messageId");
CREATE INDEX "OutreachDraft_deliveryStatus_sentAt_idx" ON "OutreachDraft"("deliveryStatus", "sentAt");
CREATE TABLE "MailEvent" ("id" TEXT NOT NULL, "draftId" TEXT NOT NULL, "type" TEXT NOT NULL, "occurredAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "MailEvent_pkey" PRIMARY KEY ("id"));
CREATE INDEX "MailEvent_draftId_occurredAt_idx" ON "MailEvent"("draftId", "occurredAt");
ALTER TABLE "MailEvent" ADD CONSTRAINT "MailEvent_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "OutreachDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "InboundMessage" ("id" TEXT NOT NULL, "providerEmailId" TEXT NOT NULL, "leadId" TEXT, "fromEmail" TEXT NOT NULL, "subject" TEXT NOT NULL, "body" TEXT NOT NULL, "authenticated" BOOLEAN NOT NULL DEFAULT false, "matchedBy" TEXT, "classification" TEXT NOT NULL DEFAULT 'UNCLEAR', "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING', "reviewedAt" TIMESTAMP(3), "reviewedById" TEXT, "receivedAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "InboundMessage_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "InboundMessage_providerEmailId_key" ON "InboundMessage"("providerEmailId");
CREATE INDEX "InboundMessage_reviewStatus_receivedAt_idx" ON "InboundMessage"("reviewStatus", "receivedAt");
CREATE INDEX "InboundMessage_leadId_receivedAt_idx" ON "InboundMessage"("leadId", "receivedAt");
ALTER TABLE "InboundMessage" ADD CONSTRAINT "InboundMessage_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VendorOnboarding" ADD COLUMN "marketplaceVerifiedAt" TIMESTAMP(3), ADD COLUMN "marketplaceVerifiedById" TEXT, ADD COLUMN "marketplaceVerificationNote" TEXT;
COMMIT;
