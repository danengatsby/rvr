-- CreateEnum
CREATE TYPE "DriverOnboardingStatus" AS ENUM (
  'PENDING_PERSONAL_DATA',
  'PENDING_DOCUMENTS',
  'PENDING_VEHICLE',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED'
);

-- CreateEnum
CREATE TYPE "DriverDocumentType" AS ENUM (
  'PERMIS_FATA',
  'PERMIS_VERSO',
  'BULETIN',
  'CAZIER',
  'CONTRACT',
  'ATESTAT',
  'FISA_MEDICALA',
  'ALTELE',
  'IDENTITY_CARD',
  'DRIVER_LICENSE',
  'TAXI_AUTHORIZATION',
  'MEDICAL_CERTIFICATE',
  'CRIMINAL_RECORD'
);

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

-- AlterTable
ALTER TABLE "drivers"
ADD COLUMN "activated_at" TIMESTAMPTZ,
ADD COLUMN "activated_by" UUID,
ADD COLUMN "onboarding_status" "DriverOnboardingStatus" NOT NULL DEFAULT 'PENDING_PERSONAL_DATA',
ADD COLUMN "onboarding_step" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "rejection_reason" TEXT;

-- CreateTable
CREATE TABLE "driver_documents" (
  "id" TEXT NOT NULL,
  "driver_id" UUID NOT NULL,
  "type" "DriverDocumentType" NOT NULL,
  "file_key" TEXT NOT NULL,
  "file_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER,
  "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMPTZ,
  "rejection_note" TEXT,
  "issued_at" DATE,
  "expires_at" DATE,
  "notes" TEXT,
  "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "driver_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "driver_documents_driver_id_uploaded_at_idx" ON "driver_documents"("driver_id", "uploaded_at" DESC);

-- CreateIndex
CREATE INDEX "driver_documents_driver_id_type_status_idx" ON "driver_documents"("driver_id", "type", "status");

-- CreateIndex
CREATE INDEX "drivers_onboarding_status_idx" ON "drivers"("onboarding_status");

-- AddForeignKey
ALTER TABLE "driver_documents"
ADD CONSTRAINT "driver_documents_driver_id_fkey"
FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
