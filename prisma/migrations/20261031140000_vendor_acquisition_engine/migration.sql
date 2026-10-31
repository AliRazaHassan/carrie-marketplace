-- Vendor Acquisition Engine: expand lead pipeline + supporting tables

-- Expand LeadStatus enum (PostgreSQL ADD VALUE cannot run in a transaction block on older versions;
-- Prisma wraps migrations in a transaction; ADD VALUE IF NOT EXISTS is supported on PG 9.1+ with COMMIT issues.
-- We recreate the enum safely.)

ALTER TYPE "LeadStatus" RENAME TO "LeadStatus_old";

CREATE TYPE "LeadStatus" AS ENUM (
  'DISCOVERED',
  'RESEARCHING',
  'QUALIFIED',
  'OUTREACH_ELIGIBLE',
  'CONTACTED',
  'REPLIED',
  'INTERESTED',
  'NEGOTIATING',
  'CATALOG_REQUESTED',
  'CATALOG_RECEIVED',
  'VERIFICATION',
  'AGREEMENT_PENDING',
  'APPROVED',
  'ONBOARDING',
  'ACTIVE',
  'REJECTED',
  'DO_NOT_CONTACT',
  'NEW',
  'CONVERTED'
);

ALTER TABLE "VendorLead" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "VendorLead"
  ALTER COLUMN "status" TYPE "LeadStatus"
  USING (
    CASE ("status"::text)
      WHEN 'NEW' THEN 'DISCOVERED'::"LeadStatus"
      WHEN 'CONVERTED' THEN 'ACTIVE'::"LeadStatus"
      WHEN 'QUALIFIED' THEN 'QUALIFIED'::"LeadStatus"
      WHEN 'REJECTED' THEN 'REJECTED'::"LeadStatus"
      WHEN 'CONTACTED' THEN 'CONTACTED'::"LeadStatus"
      WHEN 'REPLIED' THEN 'REPLIED'::"LeadStatus"
      WHEN 'ONBOARDING' THEN 'ONBOARDING'::"LeadStatus"
      ELSE 'DISCOVERED'::"LeadStatus"
    END
  );
ALTER TABLE "VendorLead" ALTER COLUMN "status" SET DEFAULT 'DISCOVERED'::"LeadStatus";
DROP TYPE "LeadStatus_old";

CREATE TYPE "LeadSegment" AS ENUM ('TIER_A', 'TIER_B', 'TIER_C', 'TIER_D', 'DISQUALIFIED');
CREATE TYPE "PartnershipModel" AS ENUM ('MARKETPLACE_SELLER', 'SUPPLIER_FULFILLED', 'UNDECIDED');
CREATE TYPE "ConsentChannel" AS ENUM ('EMAIL', 'WHATSAPP', 'PHONE', 'SMS', 'OTHER');
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'LIVE', 'PAUSED', 'CLOSED');
CREATE TYPE "DiscoveryJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE "AgentJobKind" AS ENUM ('DISCOVERY', 'RESEARCH', 'QUALIFICATION', 'CAMPAIGN', 'CONVERSATION', 'CATALOG', 'ONBOARDING', 'PERFORMANCE');
CREATE TYPE "AgentJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'AWAITING_APPROVAL');
CREATE TYPE "CatalogImportStatus" AS ENUM ('UPLOADED', 'PARSING', 'NEEDS_REVIEW', 'APPROVED', 'REJECTED', 'IMPORTED', 'FAILED');
CREATE TYPE "OnboardingStepKey" AS ENUM (
  'ACCOUNT_CREATED',
  'EMAIL_VERIFIED',
  'BUSINESS_IDENTITY_REVIEWED',
  'BUSINESS_INFO_COMPLETED',
  'SELLER_AGREEMENT_ACCEPTED',
  'PAYOUT_CONFIGURED',
  'FULFILLMENT_SETTINGS',
  'RETURN_POLICY_ACCEPTED',
  'CATALOG_IMPORTED',
  'PRODUCTS_REVIEWED',
  'TEST_ORDER',
  'VENDOR_ACTIVATED'
);
CREATE TYPE "ReferralStatus" AS ENUM ('ATTRIBUTED', 'QUALIFIED', 'REWARDED', 'REJECTED', 'FRAUD_HOLD');

ALTER TABLE "MarketplaceSettings" ADD COLUMN IF NOT EXISTS "acquisitionConfig" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "OutreachDraft" ADD COLUMN IF NOT EXISTS "channel" "ConsentChannel" NOT NULL DEFAULT 'EMAIL';
ALTER TABLE "OutreachDraft" ADD COLUMN IF NOT EXISTS "templateId" TEXT;
ALTER TABLE "OutreachDraft" ADD COLUMN IF NOT EXISTS "replyClass" TEXT;

ALTER TABLE "OutreachActivity" ADD COLUMN IF NOT EXISTS "metadata" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "VendorLead"
  ADD COLUMN IF NOT EXISTS "country" VARCHAR(2),
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "scoreOverride" INTEGER,
  ADD COLUMN IF NOT EXISTS "scoreOverrideNote" TEXT,
  ADD COLUMN IF NOT EXISTS "segment" "LeadSegment" NOT NULL DEFAULT 'TIER_C',
  ADD COLUMN IF NOT EXISTS "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS "confidenceLevel" TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN IF NOT EXISTS "outreachEligible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "operationalReady" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "partnershipModel" "PartnershipModel" NOT NULL DEFAULT 'UNDECIDED',
  ADD COLUMN IF NOT EXISTS "intelligence" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "ownerId" TEXT,
  ADD COLUMN IF NOT EXISTS "campaignId" TEXT,
  ADD COLUMN IF NOT EXISTS "lastVerifiedAt" TIMESTAMP(3);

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
  "allowedCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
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
CREATE UNIQUE INDEX "RecruitmentCampaign_slug_key" ON "RecruitmentCampaign"("slug");
CREATE INDEX "RecruitmentCampaign_status_idx" ON "RecruitmentCampaign"("status");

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
CREATE INDEX "VendorLeadContact_leadId_idx" ON "VendorLeadContact"("leadId");
CREATE INDEX "VendorLeadContact_value_idx" ON "VendorLeadContact"("value");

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
CREATE UNIQUE INDEX "ContactPermission_leadId_channel_key" ON "ContactPermission"("leadId", "channel");
CREATE INDEX "ContactPermission_channel_granted_idx" ON "ContactPermission"("channel", "granted");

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
CREATE UNIQUE INDEX "SuppressionRecord_channel_value_key" ON "SuppressionRecord"("channel", "value");
CREATE INDEX "SuppressionRecord_value_idx" ON "SuppressionRecord"("value");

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
CREATE INDEX "SellerApplication_campaignId_createdAt_idx" ON "SellerApplication"("campaignId", "createdAt");
CREATE INDEX "SellerApplication_contactEmail_idx" ON "SellerApplication"("contactEmail");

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
CREATE INDEX "DiscoveryJob_status_createdAt_idx" ON "DiscoveryJob"("status", "createdAt");
CREATE INDEX "DiscoveryJob_source_idx" ON "DiscoveryJob"("source");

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
CREATE INDEX "DiscoveryResult_jobId_idx" ON "DiscoveryResult"("jobId");
CREATE UNIQUE INDEX "DiscoveryResult_jobId_externalKey_key" ON "DiscoveryResult"("jobId", "externalKey");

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
CREATE INDEX "LeadTask_leadId_completedAt_idx" ON "LeadTask"("leadId", "completedAt");
CREATE INDEX "LeadTask_dueAt_idx" ON "LeadTask"("dueAt");

CREATE TABLE "LeadAttachment" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "storagePath" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeadAttachment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadAttachment_leadId_idx" ON "LeadAttachment"("leadId");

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
CREATE INDEX "ScoreAudit_leadId_createdAt_idx" ON "ScoreAudit"("leadId", "createdAt");

CREATE TABLE "CatalogImport" (
  "id" TEXT NOT NULL,
  "leadId" TEXT,
  "vendorId" TEXT,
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
  "importedProductIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "error" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CatalogImport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CatalogImport_leadId_status_idx" ON "CatalogImport"("leadId", "status");
CREATE INDEX "CatalogImport_vendorId_status_idx" ON "CatalogImport"("vendorId", "status");

CREATE TABLE "VendorOnboarding" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "vendorId" TEXT,
  "partnershipModel" "PartnershipModel" NOT NULL DEFAULT 'UNDECIDED',
  "checklistJson" JSONB NOT NULL DEFAULT '[]',
  "currentStep" "OnboardingStepKey" NOT NULL DEFAULT 'ACCOUNT_CREATED',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VendorOnboarding_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VendorOnboarding_leadId_key" ON "VendorOnboarding"("leadId");

CREATE TABLE "SupplierPartnership" (
  "id" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  "vendorId" TEXT,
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
CREATE UNIQUE INDEX "SupplierPartnership_leadId_key" ON "SupplierPartnership"("leadId");

CREATE TABLE "VendorReferral" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "referrerLeadId" TEXT,
  "referrerVendorId" TEXT,
  "referredLeadId" TEXT,
  "status" "ReferralStatus" NOT NULL DEFAULT 'ATTRIBUTED',
  "incentiveNote" TEXT,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VendorReferral_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VendorReferral_code_key" ON "VendorReferral"("code");
CREATE UNIQUE INDEX "VendorReferral_referredLeadId_key" ON "VendorReferral"("referredLeadId");
CREATE INDEX "VendorReferral_referrerVendorId_idx" ON "VendorReferral"("referrerVendorId");
CREATE INDEX "VendorReferral_code_idx" ON "VendorReferral"("code");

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
CREATE UNIQUE INDEX "AgentJob_idempotencyKey_key" ON "AgentJob"("idempotencyKey");
CREATE INDEX "AgentJob_status_nextAttemptAt_idx" ON "AgentJob"("status", "nextAttemptAt");
CREATE INDEX "AgentJob_kind_status_idx" ON "AgentJob"("kind", "status");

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
CREATE INDEX "AgentActionLog_jobId_createdAt_idx" ON "AgentActionLog"("jobId", "createdAt");
CREATE INDEX "AgentActionLog_agent_createdAt_idx" ON "AgentActionLog"("agent", "createdAt");

CREATE TABLE "OutreachTemplate" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "channel" "ConsentChannel" NOT NULL DEFAULT 'EMAIL',
  "subject" TEXT,
  "body" TEXT NOT NULL,
  "approved" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OutreachTemplate_pkey" PRIMARY KEY ("id")
);

-- Foreign keys
ALTER TABLE "VendorLead" ADD CONSTRAINT "VendorLead_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RecruitmentCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VendorLeadContact" ADD CONSTRAINT "VendorLeadContact_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContactPermission" ADD CONSTRAINT "ContactPermission_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SellerApplication" ADD CONSTRAINT "SellerApplication_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "RecruitmentCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DiscoveryResult" ADD CONSTRAINT "DiscoveryResult_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "DiscoveryJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DiscoveryResult" ADD CONSTRAINT "DiscoveryResult_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadTask" ADD CONSTRAINT "LeadTask_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadAttachment" ADD CONSTRAINT "LeadAttachment_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ScoreAudit" ADD CONSTRAINT "ScoreAudit_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CatalogImport" ADD CONSTRAINT "CatalogImport_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VendorOnboarding" ADD CONSTRAINT "VendorOnboarding_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierPartnership" ADD CONSTRAINT "SupplierPartnership_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "VendorLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorReferral" ADD CONSTRAINT "VendorReferral_referrerLeadId_fkey" FOREIGN KEY ("referrerLeadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VendorReferral" ADD CONSTRAINT "VendorReferral_referredLeadId_fkey" FOREIGN KEY ("referredLeadId") REFERENCES "VendorLead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgentActionLog" ADD CONSTRAINT "AgentActionLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AgentJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "VendorLead_campaignId_idx" ON "VendorLead"("campaignId");
CREATE INDEX "VendorLead_ownerId_idx" ON "VendorLead"("ownerId");
CREATE INDEX "VendorLead_segment_status_idx" ON "VendorLead"("segment", "status");
CREATE INDEX "VendorLead_sourceType_idx" ON "VendorLead"("sourceType");
CREATE INDEX "OutreachDraft_status_channel_idx" ON "OutreachDraft"("status", "channel");
