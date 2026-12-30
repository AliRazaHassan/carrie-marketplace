-- Preserve the exact fields affected by the approved reset before changing them.
-- This same-database recovery snapshot is deliberately outside the app's public schema.
-- A single transaction means a failed snapshot, lock, assertion or DDL rolls everything back.
BEGIN;
SET LOCAL lock_timeout = '15s';
LOCK TABLE "ContactPermission", "VendorLead", "OutreachDraft" IN ACCESS EXCLUSIVE MODE;
CREATE SCHEMA "acq_recovery_20261230";
REVOKE ALL ON SCHEMA "acq_recovery_20261230" FROM PUBLIC;
CREATE TABLE "acq_recovery_20261230"."ContactPermission" AS
  SELECT "id", "granted", "revokedAt", "updatedAt" FROM "ContactPermission" WHERE "granted" = true;
CREATE TABLE "acq_recovery_20261230"."VendorLead" AS
  SELECT "id", "outreachEligible", "updatedAt" FROM "VendorLead" WHERE "outreachEligible" = true;
CREATE TABLE "acq_recovery_20261230"."OutreachDraft" AS
  SELECT "id", "status", "approvedAt", "approvedById", "updatedAt" FROM "OutreachDraft"
  WHERE "status" = 'APPROVED' AND "sentAt" IS NULL;
CREATE TABLE "acq_recovery_20261230"."SnapshotSummary" AS
  SELECT CURRENT_TIMESTAMP AS "createdAt",
    (SELECT COUNT(*) FROM "acq_recovery_20261230"."ContactPermission") AS "permissionCount",
    (SELECT COUNT(*) FROM "acq_recovery_20261230"."VendorLead") AS "leadCount",
    (SELECT COUNT(*) FROM "acq_recovery_20261230"."OutreachDraft") AS "draftCount";
REVOKE ALL ON ALL TABLES IN SCHEMA "acq_recovery_20261230" FROM PUBLIC;

ALTER TABLE "ContactPermission" ADD COLUMN "recipient" TEXT;
ALTER TABLE "OutreachDraft" ADD COLUMN "approvedRecipient" TEXT, ADD COLUMN "providerMessageId" TEXT;

DO $$
DECLARE changed bigint;
BEGIN
  -- Legacy grants cannot establish which recipient consented. Require review instead of guessing.
  UPDATE "ContactPermission" SET "granted" = false, "revokedAt" = CURRENT_TIMESTAMP WHERE "granted" = true;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> (SELECT "permissionCount" FROM "acq_recovery_20261230"."SnapshotSummary") THEN
    RAISE EXCEPTION 'Permission recovery snapshot count mismatch';
  END IF;
  UPDATE "VendorLead" SET "outreachEligible" = false WHERE "outreachEligible" = true;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> (SELECT "leadCount" FROM "acq_recovery_20261230"."SnapshotSummary") THEN
    RAISE EXCEPTION 'Lead recovery snapshot count mismatch';
  END IF;
  -- Do not reset in-flight claims; uncertain sends must be reconciled manually.
  UPDATE "OutreachDraft" SET "status" = 'DRAFT', "approvedAt" = NULL, "approvedById" = NULL WHERE "status" = 'APPROVED' AND "sentAt" IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> (SELECT "draftCount" FROM "acq_recovery_20261230"."SnapshotSummary") THEN
    RAISE EXCEPTION 'Draft recovery snapshot count mismatch';
  END IF;
END $$;
COMMIT;
