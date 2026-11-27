ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'ORG_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'FLEET_MANAGER';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'READ_ONLY';

CREATE TABLE "app_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(120) NOT NULL,
  "value" JSONB NOT NULL,
  "organization_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT "app_configs_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "app_configs"
  ADD CONSTRAINT "app_configs_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "app_configs_key_organization_id_key" ON "app_configs"("key", "organization_id");
CREATE INDEX "app_configs_organization_id_idx" ON "app_configs"("organization_id");

INSERT INTO "app_configs" ("key", "value", "organization_id")
VALUES
  ('BRANDING', '{"displayName":"Firma Taxi","primaryColor":"#1D9E75"}'::jsonb, '00000000-0000-0000-0000-000000000010'),
  ('FEATURE_FLAGS', '{"multiTenant":false,"clientApp":false,"smartbill":false}'::jsonb, '00000000-0000-0000-0000-000000000010'),
  ('MAP_CENTER', '{"lat":47.1585,"lng":27.6014}'::jsonb, '00000000-0000-0000-0000-000000000010'),
  ('MAP_DEFAULT_ZOOM', '13'::jsonb, '00000000-0000-0000-0000-000000000010'),
  ('DISPATCH_SETTINGS', '{"autoAssignEnabled":true,"rideOfferTimeoutMs":30000}'::jsonb, '00000000-0000-0000-0000-000000000010')
ON CONFLICT ("key", "organization_id") DO NOTHING;
