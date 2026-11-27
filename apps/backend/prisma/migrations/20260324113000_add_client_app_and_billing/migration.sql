ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'CORPORATE_ACCOUNT';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InvoiceStatus') THEN
    CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "clients" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "phone" VARCHAR(20) NOT NULL,
  "name" VARCHAR(120),
  "email" VARCHAR(255),
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "corporate_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(255) NOT NULL,
  "vat_number" VARCHAR(50) NOT NULL,
  "address" TEXT NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "invoice_email" VARCHAR(255) NOT NULL,
  "payment_terms" INTEGER NOT NULL DEFAULT 30,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "corporate_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "invoices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "invoice_number" VARCHAR(50) NOT NULL,
  "client_id" UUID,
  "corporate_account_id" UUID,
  "subtotal" DECIMAL(10,2) NOT NULL,
  "vat_amount" DECIMAL(10,2) NOT NULL,
  "total" DECIMAL(10,2) NOT NULL,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'RON',
  "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  "issued_at" TIMESTAMPTZ,
  "due_at" TIMESTAMPTZ,
  "paid_at" TIMESTAMPTZ,
  "pdf_url" TEXT,
  "smartbill_id" VARCHAR(100),
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "rides"
  ADD COLUMN IF NOT EXISTS "client_id" UUID,
  ADD COLUMN IF NOT EXISTS "corporate_account_id" UUID,
  ADD COLUMN IF NOT EXISTS "invoice_id" UUID,
  ADD COLUMN IF NOT EXISTS "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH';

CREATE UNIQUE INDEX IF NOT EXISTS "clients_phone_organization_id_key" ON "clients" ("phone", "organization_id");
CREATE INDEX IF NOT EXISTS "clients_organization_id_idx" ON "clients" ("organization_id");

CREATE UNIQUE INDEX IF NOT EXISTS "corporate_accounts_vat_number_organization_id_key"
  ON "corporate_accounts" ("vat_number", "organization_id");
CREATE INDEX IF NOT EXISTS "corporate_accounts_organization_id_idx" ON "corporate_accounts" ("organization_id");

CREATE UNIQUE INDEX IF NOT EXISTS "invoices_invoice_number_organization_id_key"
  ON "invoices" ("invoice_number", "organization_id");
CREATE INDEX IF NOT EXISTS "invoices_organization_id_idx" ON "invoices" ("organization_id");
CREATE INDEX IF NOT EXISTS "invoices_client_id_idx" ON "invoices" ("client_id");
CREATE INDEX IF NOT EXISTS "invoices_corporate_account_id_idx" ON "invoices" ("corporate_account_id");

CREATE INDEX IF NOT EXISTS "rides_client_id_created_at_idx" ON "rides" ("client_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "rides_corporate_account_id_idx" ON "rides" ("corporate_account_id");
CREATE INDEX IF NOT EXISTS "rides_invoice_id_idx" ON "rides" ("invoice_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'clients_organization_id_fkey'
  ) THEN
    ALTER TABLE "clients"
      ADD CONSTRAINT "clients_organization_id_fkey"
      FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'corporate_accounts_organization_id_fkey'
  ) THEN
    ALTER TABLE "corporate_accounts"
      ADD CONSTRAINT "corporate_accounts_organization_id_fkey"
      FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_organization_id_fkey'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_organization_id_fkey"
      FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_client_id_fkey'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_client_id_fkey"
      FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_corporate_account_id_fkey'
  ) THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_corporate_account_id_fkey"
      FOREIGN KEY ("corporate_account_id") REFERENCES "corporate_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rides_client_id_fkey'
  ) THEN
    ALTER TABLE "rides"
      ADD CONSTRAINT "rides_client_id_fkey"
      FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rides_corporate_account_id_fkey'
  ) THEN
    ALTER TABLE "rides"
      ADD CONSTRAINT "rides_corporate_account_id_fkey"
      FOREIGN KEY ("corporate_account_id") REFERENCES "corporate_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rides_invoice_id_fkey'
  ) THEN
    ALTER TABLE "rides"
      ADD CONSTRAINT "rides_invoice_id_fkey"
      FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
