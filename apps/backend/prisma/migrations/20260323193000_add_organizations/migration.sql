CREATE TYPE "PlanType" AS ENUM ('BASIC', 'PRO', 'ENTERPRISE');

CREATE TABLE "organizations" (
  "id" UUID NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "slug" VARCHAR(120) NOT NULL,
  "plan" "PlanType" NOT NULL DEFAULT 'PRO',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "settings" JSONB,
  "billing_email" VARCHAR(255),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

INSERT INTO "organizations" (
  "id",
  "name",
  "slug",
  "plan",
  "is_active",
  "settings",
  "billing_email"
)
VALUES (
  '00000000-0000-0000-0000-000000000010',
  'Firma Taxi',
  'default',
  'PRO',
  true,
  '{"branding":{"displayName":"Firma Taxi"},"features":{"multiTenant":false}}'::jsonb,
  'billing@taxi.local'
);

ALTER TABLE "users" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "drivers" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "driver_documents" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "vehicles" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "rides" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "chat_messages" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "payments" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "tariff_zones" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "driver_locations" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "audit_logs" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "notifications" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "push_subscriptions" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "report_exports" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';
ALTER TABLE "outbox_events" ADD COLUMN "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010';

UPDATE "users" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "drivers" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "driver_documents" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "vehicles" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "rides" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "chat_messages" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "payments" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "tariff_zones" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "driver_locations" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "audit_logs" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "notifications" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "push_subscriptions" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "report_exports" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;
UPDATE "outbox_events" SET "organization_id" = '00000000-0000-0000-0000-000000000010' WHERE "organization_id" IS NULL;

ALTER TABLE "users"
  ADD CONSTRAINT "users_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "drivers"
  ADD CONSTRAINT "drivers_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "driver_documents"
  ADD CONSTRAINT "driver_documents_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vehicles"
  ADD CONSTRAINT "vehicles_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rides"
  ADD CONSTRAINT "rides_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chat_messages"
  ADD CONSTRAINT "chat_messages_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariff_zones"
  ADD CONSTRAINT "tariff_zones_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "driver_locations"
  ADD CONSTRAINT "driver_locations_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "push_subscriptions"
  ADD CONSTRAINT "push_subscriptions_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "report_exports"
  ADD CONSTRAINT "report_exports_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "outbox_events"
  ADD CONSTRAINT "outbox_events_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "users_organization_id_idx" ON "users"("organization_id");
CREATE INDEX "drivers_organization_id_idx" ON "drivers"("organization_id");
CREATE INDEX "driver_documents_organization_id_idx" ON "driver_documents"("organization_id");
CREATE INDEX "vehicles_organization_id_idx" ON "vehicles"("organization_id");
CREATE INDEX "rides_organization_id_idx" ON "rides"("organization_id");
CREATE INDEX "chat_messages_organization_id_idx" ON "chat_messages"("organization_id");
CREATE INDEX "payments_organization_id_idx" ON "payments"("organization_id");
CREATE INDEX "tariff_zones_organization_id_idx" ON "tariff_zones"("organization_id");
CREATE INDEX "driver_locations_organization_id_idx" ON "driver_locations"("organization_id");
CREATE INDEX "audit_logs_organization_id_idx" ON "audit_logs"("organization_id");
CREATE INDEX "notifications_organization_id_idx" ON "notifications"("organization_id");
CREATE INDEX "push_subscriptions_organization_id_idx" ON "push_subscriptions"("organization_id");
CREATE INDEX "report_exports_organization_id_idx" ON "report_exports"("organization_id");
CREATE INDEX "outbox_events_organization_id_idx" ON "outbox_events"("organization_id");
