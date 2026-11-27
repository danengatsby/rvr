-- AlterTable
ALTER TABLE "rides"
ADD COLUMN "cancelled_at" TIMESTAMPTZ,
ADD COLUMN "cancelled_by" UUID;
