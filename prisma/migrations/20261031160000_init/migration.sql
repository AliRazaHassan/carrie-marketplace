-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('DISCOVERED', 'RESEARCHING', 'QUALIFIED', 'OUTREACH_ELIGIBLE', 'CONTACTED', 'REPLIED', 'INTERESTED', 'NEGOTIATING', 'CATALOG_REQUESTED', 'CATALOG_RECEIVED', 'VERIFICATION', 'AGREEMENT_PENDING', 'APPROVED', 'ONBOARDING', 'ACTIVE', 'REJECTED', 'DO_NOT_CONTACT');

-- CreateEnum
CREATE TYPE "LeadSegment" AS ENUM ('TIER_A', 'TIER_B', 'TIER_C', 'TIER_D', 'DISQUALIFIED');

-- CreateEnum
CREATE TYPE "PartnershipModel" AS ENUM ('MARKETPLACE_SELLER', 'SUPPLIER_FULFILLED', 'UNDECIDED');

-- CreateEnum
CREATE TYPE "ConsentChannel" AS ENUM ('EMAIL', 'WHATSAPP', 'PHONE', 'SMS', 'OTHER');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'LIVE', 'PAUSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "DiscoveryJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AgentJobKind" AS ENUM ('DISCOVERY', 'RESEARCH', 'QUALIFICATION', 'CAMPAIGN', 'CONVERSATION', 'CATALOG', 'ONBOARDING', 'PERFORMANCE');

-- CreateEnum
CREATE TYPE "AgentJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'AWAITING_APPROVAL');

-- CreateEnum
CREATE TYPE "CatalogImportStatus" AS ENUM ('UPLOADED', 'PARSING', 'NEEDS_REVIEW', 'APPROVED', 'REJECTED', 'IMPORTED', 'FAILED');

-- CreateEnum
CREATE TYPE "OnboardingStepKey" AS ENUM ('ACCOUNT_CREATED', 'EMAIL_VERIFIED', 'BUSINESS_IDENTITY_REVIEWED', 'BUSINESS_INFO_COMPLETED', 'SELLER_AGREEMENT_ACCEPTED', 'PAYOUT_CONFIGURED', 'FULFILLMENT_SETTINGS', 'RETURN_POLICY_ACCEPTED', 'CATALOG_IMPORTED', 'PRODUCTS_REVIEWED', 'TEST_ORDER', 'VENDOR_ACTIVATED');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('ATTRIBUTED', 'QUALIFIED', 'REWARDED', 'REJECTED', 'FRAUD_HOLD');

-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('DRAFT', 'APPROVED', 'SENT', 'REJECTED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'ADMIN',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "userAgent" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "marketplaceName" TEXT NOT NULL,
    "supportEmail" TEXT NOT NULL,
    "recruitmentCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recruitmentTargetLocation" TEXT,
    "recruitmentWeights" JSONB NOT NULL DEFAULT '{}',
    "acquisitionConfig" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorLead" (
    "id" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "websiteUrl" TEXT,
    "domain" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "category" TEXT,
    "location" TEXT,
    "country" VARCHAR(2),
    "city" TEXT,
    "contactEmail" TEXT,
    "contactPageUrl" TEXT,
    "phone" TEXT,
    "description" TEXT,
    "evidence" JSONB NOT NULL DEFAULT '[]',
    "score" INTEGER NOT NULL DEFAULT 0,
    "scoreBreakdown" JSONB NOT NULL DEFAULT '[]',
    "scoreOverride" INTEGER,
    "scoreOverrideNote" TEXT,
    "segment" "LeadSegment" NOT NULL DEFAULT 'TIER_C',
    "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "confidenceLevel" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "outreachEligible" BOOLEAN NOT NULL DEFAULT false,
    "operationalReady" BOOLEAN NOT NULL DEFAULT false,
    "partnershipModel" "PartnershipModel" NOT NULL DEFAULT 'UNDECIDED',
    "intelligence" JSONB NOT NULL DEFAULT '{}',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ownerId" TEXT,
    "campaignId" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'DISCOVERED',
    "notes" TEXT,
    "followUpAt" TIMESTAMP(3),
    "convertedVendorRef" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastVerifiedAt" TIMESTAMP(3),

    CONSTRAINT "VendorLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorInvite" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "leadId" TEXT,
    "createdById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorLeadContact" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorLeadContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactPermission" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "channel" "ConsentChannel" NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL,
    "evidenceNote" TEXT,
    "grantedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuppressionRecord" (
    "id" TEXT NOT NULL,
    "channel" "ConsentChannel" NOT NULL,
    "value" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "leadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SuppressionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruitmentCampaign" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "description" TEXT,
    "vendorFacingTerms" TEXT,
    "incentivesJson" JSONB NOT NULL DEFAULT '[]',
    "commissionRateBps" INTEGER,
    "promoDurationDays" INTEGER,
    "maxAcceptedVendors" INTEGER,
    "allowedCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "featuredPlacement" BOOLEAN NOT NULL DEFAULT false,
    "exclusivityRequired" BOOLEAN NOT NULL DEFAULT false,
    "commercialApproved" BOOLEAN NOT NULL DEFAULT false,
    "commercialApprovedById" TEXT,
    "commercialApprovedAt" TIMESTAMP(3),
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "landingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecruitmentCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerApplication" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "leadId" TEXT,
    "businessName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "websiteUrl" TEXT,
    "category" TEXT,
    "country" VARCHAR(2),
    "city" TEXT,
    "productSummary" TEXT NOT NULL,
    "fulfillmentModel" TEXT,
    "partnershipInterest" "PartnershipModel" NOT NULL DEFAULT 'UNDECIDED',
    "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
    "privacyAccepted" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "referralCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoveryJob" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" "DiscoveryJobStatus" NOT NULL DEFAULT 'QUEUED',
    "query" JSONB NOT NULL DEFAULT '{}',
    "progressJson" JSONB NOT NULL DEFAULT '{}',
    "error" TEXT,
    "createdById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoveryJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoveryResult" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "leadId" TEXT,
    "externalKey" TEXT,
    "businessName" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "duplicate" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DiscoveryResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadTask" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "assigneeId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreAudit" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "previous" INTEGER,
    "next" INTEGER NOT NULL,
    "breakdown" JSONB NOT NULL DEFAULT '[]',
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScoreAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogImport" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "vendorRef" TEXT,
    "status" "CatalogImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "sourceFormat" TEXT NOT NULL,
    "fileName" TEXT,
    "storagePath" TEXT,
    "rawRowCount" INTEGER NOT NULL DEFAULT 0,
    "parsedJson" JSONB NOT NULL DEFAULT '[]',
    "issuesJson" JSONB NOT NULL DEFAULT '[]',
    "permissionGranted" BOOLEAN NOT NULL DEFAULT false,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "importedProductIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "error" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorOnboarding" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "vendorRef" TEXT,
    "partnershipModel" "PartnershipModel" NOT NULL DEFAULT 'UNDECIDED',
    "checklistJson" JSONB NOT NULL DEFAULT '[]',
    "currentStep" "OnboardingStepKey" NOT NULL DEFAULT 'ACCOUNT_CREATED',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorOnboarding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierPartnership" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "vendorRef" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "contractAccepted" BOOLEAN NOT NULL DEFAULT false,
    "pricingAgreementJson" JSONB NOT NULL DEFAULT '{}',
    "minimumMarginBps" INTEGER,
    "orderAcceptHours" INTEGER,
    "shippingCostPolicy" TEXT,
    "handlingTimeHours" INTEGER,
    "inventoryUpdateHours" INTEGER,
    "returnPolicy" TEXT,
    "cancellationPolicy" TEXT,
    "damageResponsibility" TEXT,
    "refundAllocation" TEXT,
    "outOfStockPolicy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierPartnership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorReferral" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "referrerLeadId" TEXT,
    "referrerVendorRef" TEXT,
    "referredLeadId" TEXT,
    "status" "ReferralStatus" NOT NULL DEFAULT 'ATTRIBUTED',
    "incentiveNote" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorReferral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentJob" (
    "id" TEXT NOT NULL,
    "kind" "AgentJobKind" NOT NULL,
    "status" "AgentJobStatus" NOT NULL DEFAULT 'QUEUED',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB NOT NULL DEFAULT '{}',
    "error" TEXT,
    "idempotencyKey" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentActionLog" (
    "id" TEXT NOT NULL,
    "jobId" TEXT,
    "agent" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachDraft" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "channel" "ConsentChannel" NOT NULL DEFAULT 'EMAIL',
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "DraftStatus" NOT NULL DEFAULT 'DRAFT',
    "generatedBy" TEXT NOT NULL,
    "templateId" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "replyClass" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachActivity" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "VendorLead_domain_key" ON "VendorLead"("domain");

-- CreateIndex
CREATE INDEX "VendorLead_status_score_idx" ON "VendorLead"("status", "score");

-- CreateIndex
CREATE INDEX "VendorLead_campaignId_idx" ON "VendorLead"("campaignId");

-- CreateIndex
CREATE INDEX "VendorLead_sourceType_idx" ON "VendorLead"("sourceType");

-- CreateIndex
CREATE UNIQUE INDEX "VendorInvite_tokenHash_key" ON "VendorInvite"("tokenHash");

-- CreateIndex
CREATE INDEX "VendorLeadContact_leadId_idx" ON "VendorLeadContact"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactPermission_leadId_channel_key" ON "ContactPermission"("leadId", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "SuppressionRecord_channel_value_key" ON "SuppressionRecord"("channel", "value");

-- CreateIndex
CREATE UNIQUE INDEX "RecruitmentCampaign_slug_key" ON "RecruitmentCampaign"("slug");

-- CreateIndex
CREATE INDEX "SellerApplication_campaignId_createdAt_idx" ON "SellerApplication"("campaignId", "createdAt");

-- CreateIndex
CREATE INDEX "SellerApplication_contactEmail_idx" ON "SellerApplication"("contactEmail");

-- CreateIndex
CREATE INDEX "DiscoveryJob_status_createdAt_idx" ON "DiscoveryJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DiscoveryResult_jobId_idx" ON "DiscoveryResult"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoveryResult_jobId_externalKey_key" ON "DiscoveryResult"("jobId", "externalKey");

-- CreateIndex
CREATE INDEX "LeadTask_leadId_completedAt_idx" ON "LeadTask"("leadId", "completedAt");

-- CreateIndex
CREATE INDEX "ScoreAudit_leadId_createdAt_idx" ON "ScoreAudit"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "CatalogImport_leadId_status_idx" ON "CatalogImport"("leadId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VendorOnboarding_leadId_key" ON "VendorOnboarding"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPartnership_leadId_key" ON "SupplierPartnership"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReferral_code_key" ON "VendorReferral"("code");

-- CreateIndex
CREATE UNIQUE INDEX "VendorReferral_referredLeadId_key" ON "VendorReferral"("referredLeadId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentJob_idempotencyKey_key" ON "AgentJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AgentJob_status_nextAttemptAt_idx" ON "AgentJob"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "AgentActionLog_jobId_createdAt_idx" ON "AgentActionLog"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "OutreachDraft_leadId_idx" ON "OutreachDraft"("leadId");

-- CreateIndex
CREATE INDEX "OutreachActivity_leadId_createdAt_idx" ON "OutreachActivity"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorLead" ADD CONSTRAINT "VendorLead_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RecruitmentCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvite" ADD CONSTRAINT "VendorInvite_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorLeadContact" ADD CONSTRAINT "VendorLeadContact_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactPermission" ADD CONSTRAINT "ContactPermission_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerApplication" ADD CONSTRAINT "SellerApplication_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RecruitmentCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoveryResult" ADD CONSTRAINT "DiscoveryResult_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "DiscoveryJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoveryResult" ADD CONSTRAINT "DiscoveryResult_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadTask" ADD CONSTRAINT "LeadTask_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoreAudit" ADD CONSTRAINT "ScoreAudit_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogImport" ADD CONSTRAINT "CatalogImport_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorOnboarding" ADD CONSTRAINT "VendorOnboarding_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPartnership" ADD CONSTRAINT "SupplierPartnership_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReferral" ADD CONSTRAINT "VendorReferral_referrerLeadId_fkey" FOREIGN KEY ("referrerLeadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorReferral" ADD CONSTRAINT "VendorReferral_referredLeadId_fkey" FOREIGN KEY ("referredLeadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentActionLog" ADD CONSTRAINT "AgentActionLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AgentJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachDraft" ADD CONSTRAINT "OutreachDraft_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutreachActivity" ADD CONSTRAINT "OutreachActivity_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

