-- AlterTable
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;

-- CreateEnum
CREATE TYPE "IntegrationStatus" AS ENUM ('NOT_CONFIGURED', 'CONFIGURED', 'VERIFICATION_FAILED', 'CONNECTED', 'DISABLED', 'DEGRADED');

-- CreateTable
CREATE TABLE "IntegrationSetting" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" "IntegrationStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "publicConfig" JSONB NOT NULL DEFAULT '{}',
    "secretCiphertext" TEXT,
    "secretNonce" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomepageSection" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT,
    "ctaLabel" TEXT,
    "ctaUrl" TEXT,
    "imageUrl" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "config" JSONB NOT NULL DEFAULT '{}',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomepageSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HeroSlide" (
    "id" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "subheadline" TEXT,
    "ctaLabel" TEXT,
    "ctaUrl" TEXT,
    "desktopImageUrl" TEXT,
    "mobileImageUrl" TEXT,
    "overlayIntensity" INTEGER NOT NULL DEFAULT 50,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HeroSlide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "altText" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OAuthAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationSetting_provider_key" ON "IntegrationSetting"("provider");
CREATE INDEX "IntegrationSetting_status_idx" ON "IntegrationSetting"("status");
CREATE UNIQUE INDEX "HomepageSection_key_key" ON "HomepageSection"("key");
CREATE INDEX "HomepageSection_enabled_sortOrder_idx" ON "HomepageSection"("enabled", "sortOrder");
CREATE INDEX "HeroSlide_enabled_sortOrder_idx" ON "HeroSlide"("enabled", "sortOrder");
CREATE INDEX "MediaAsset_createdAt_idx" ON "MediaAsset"("createdAt");
CREATE UNIQUE INDEX "OAuthAccount_provider_providerAccountId_key" ON "OAuthAccount"("provider", "providerAccountId");
CREATE INDEX "OAuthAccount_userId_idx" ON "OAuthAccount"("userId");

-- AddForeignKey
ALTER TABLE "OAuthAccount" ADD CONSTRAINT "OAuthAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default homepage sections (disabled until admin configures)
INSERT INTO "HomepageSection" ("id", "key", "title", "subtitle", "enabled", "sortOrder", "config", "createdAt", "updatedAt") VALUES
('hps_hero', 'hero', 'Hero', 'Primary banner', true, 0, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_categories', 'categories', 'Shop by focus', NULL, true, 1, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_bestsellers', 'bestsellers', 'Best sellers', NULL, true, 2, '{"source":"featured","limit":8}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_newest', 'newest', 'New arrivals', NULL, true, 3, '{"source":"newest","limit":8}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_fitness', 'fitness', 'Home fitness', NULL, true, 4, '{"category":"fitness-equipment","limit":4}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_wellness', 'wellness', 'Daily wellness', NULL, true, 5, '{"query":"wellness","limit":4}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_nutrition', 'nutrition', 'Fuel & hydration', NULL, true, 6, '{"category":"supplements-nutrition","limit":4}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_recovery', 'recovery', 'Recover better', NULL, true, 7, '{"category":"recovery-self-care","limit":4}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_promos', 'promos', 'This season', NULL, true, 8, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_vendors', 'vendors', 'Featured shops', NULL, true, 9, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_testimonials', 'testimonials', 'What shoppers say', NULL, true, 10, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_blog', 'blog', 'From the journal', NULL, true, 11, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_chat_cta', 'chat_cta', 'Need a product recommendation?', NULL, true, 12, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('hps_sell_cta', 'sell_cta', 'Sell on Abundance Exchange', NULL, true, 13, '{}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
