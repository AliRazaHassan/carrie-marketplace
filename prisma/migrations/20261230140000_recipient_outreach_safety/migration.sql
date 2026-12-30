ALTER TABLE "ContactPermission" ADD COLUMN "recipient" TEXT;
ALTER TABLE "OutreachDraft" ADD COLUMN "approvedRecipient" TEXT, ADD COLUMN "providerMessageId" TEXT;
-- Legacy grants cannot establish which recipient consented. Require review instead of guessing.
UPDATE "ContactPermission" SET "granted" = false, "revokedAt" = CURRENT_TIMESTAMP WHERE "granted" = true;
UPDATE "VendorLead" SET "outreachEligible" = false WHERE "outreachEligible" = true;
-- Do not reset in-flight claims; uncertain sends must be reconciled manually.
UPDATE "OutreachDraft" SET "status" = 'DRAFT', "approvedAt" = NULL, "approvedById" = NULL WHERE "status" = 'APPROVED' AND "sentAt" IS NULL;
