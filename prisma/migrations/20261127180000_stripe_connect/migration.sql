-- AlterTable
ALTER TABLE `Vendor` ADD COLUMN `stripeAccountId` VARCHAR(191) NULL,
    ADD COLUMN `stripeConnectCheckedAt` DATETIME(3) NULL,
    ADD COLUMN `stripeConnectLive` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `stripePayoutsEnabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `stripeTransfersEnabled` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `Refund` ADD COLUMN `connectRecoveryPlanned` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `VendorLedgerEntry` ADD COLUMN `connectEligible` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `ConnectTransfer` (
    `id` VARCHAR(191) NOT NULL,
    `vendorId` VARCHAR(191) NOT NULL,
    `destination` VARCHAR(191) NOT NULL,
    `live` BOOLEAN NOT NULL,
    `amountCents` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `providerRef` VARCHAR(191) NULL,
    `attemptedAt` DATETIME(3) NULL,
    `lastError` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ConnectTransfer_providerRef_key`(`providerRef`),
    INDEX `ConnectTransfer_vendorId_status_idx`(`vendorId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ConnectRecovery` (
    `id` VARCHAR(191) NOT NULL,
    `vendorId` VARCHAR(191) NOT NULL,
    `refundId` VARCHAR(191) NOT NULL,
    `transferId` VARCHAR(191) NOT NULL,
    `amountCents` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `providerRef` VARCHAR(191) NULL,
    `attemptedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ConnectRecovery_providerRef_key`(`providerRef`),
    INDEX `ConnectRecovery_vendorId_status_idx`(`vendorId`, `status`),
    UNIQUE INDEX `ConnectRecovery_refundId_transferId_key`(`refundId`, `transferId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ConnectBankPayout` (
    `id` VARCHAR(191) NOT NULL,
    `vendorId` VARCHAR(191) NOT NULL,
    `accountId` VARCHAR(191) NOT NULL,
    `live` BOOLEAN NOT NULL,
    `amountCents` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `arrivalAt` DATETIME(3) NULL,
    `failureCode` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ConnectBankPayout_vendorId_updatedAt_idx`(`vendorId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `Vendor_stripeAccountId_key` ON `Vendor`(`stripeAccountId`);

