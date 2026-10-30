ALTER TABLE "Refund" ADD COLUMN "settlementPlan" JSONB, ADD COLUMN "processingToken" TEXT, ADD COLUMN "processingExpiresAt" TIMESTAMP(3), ADD COLUMN "providerAttemptedAt" TIMESTAMP(3);
CREATE INDEX "Refund_status_processingExpiresAt_idx" ON "Refund"("status", "processingExpiresAt");
UPDATE "Refund" SET "providerAttemptedAt" = COALESCE("decidedAt", "createdAt") WHERE "status" = 'APPROVED';
