-- AlterTable
ALTER TABLE `Product` ADD COLUMN `seoDescription` VARCHAR(180) NULL,
    ADD COLUMN `seoNoIndex` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `seoTitle` VARCHAR(100) NULL;

