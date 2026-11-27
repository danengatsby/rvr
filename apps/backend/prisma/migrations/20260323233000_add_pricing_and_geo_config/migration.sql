CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
CREATE TYPE "PricingRuleType" AS ENUM ('PEAK_HOURS', 'NIGHT_SURCHARGE', 'ZONE_PREMIUM', 'SPECIAL_EVENT', 'FLAT_RATE');

ALTER TABLE "rides"
  ADD COLUMN "price_before_discount" DECIMAL(10, 2),
  ADD COLUMN "promo_discount" DECIMAL(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN "promo_code_id" UUID,
  ADD COLUMN "pricing_rule_snapshot" JSONB;

UPDATE "rides"
SET "price_before_discount" = "price"
WHERE "price" IS NOT NULL
  AND "price_before_discount" IS NULL;

ALTER TABLE "tariff_zones"
  ADD COLUMN "price_per_min" DECIMAL(6, 2) NOT NULL DEFAULT 0,
  ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "is_default" BOOLEAN NOT NULL DEFAULT false;

UPDATE "tariff_zones"
SET "is_default" = true
WHERE "id" IN (
  SELECT "id"
  FROM "tariff_zones"
  ORDER BY "created_at" ASC
  LIMIT 1
);

CREATE TABLE "pricing_rules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(140) NOT NULL,
  "type" "PricingRuleType" NOT NULL,
  "multiplier" DECIMAL(6, 2) NOT NULL DEFAULT 1.00,
  "flat_rate" DECIMAL(10, 2),
  "conditions" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pricing_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "promo_codes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL,
  "discount_type" "DiscountType" NOT NULL,
  "discount_value" DECIMAL(10, 2) NOT NULL,
  "min_ride_value" DECIMAL(10, 2),
  "max_uses" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "valid_from" TIMESTAMPTZ NOT NULL,
  "valid_until" TIMESTAMPTZ,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "promo_codes_code_organization_id_key" UNIQUE ("code", "organization_id")
);

ALTER TABLE "rides"
  ADD CONSTRAINT "rides_promo_code_id_fkey"
    FOREIGN KEY ("promo_code_id") REFERENCES "promo_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pricing_rules"
  ADD CONSTRAINT "pricing_rules_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "promo_codes"
  ADD CONSTRAINT "promo_codes_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "rides_promo_code_id_idx" ON "rides"("promo_code_id");
CREATE INDEX "tariff_zones_is_active_priority_idx" ON "tariff_zones"("is_active", "priority");
CREATE INDEX "tariff_zones_organization_id_is_default_idx" ON "tariff_zones"("organization_id", "is_default");
CREATE INDEX "pricing_rules_organization_id_idx" ON "pricing_rules"("organization_id");
CREATE INDEX "pricing_rules_is_active_priority_idx" ON "pricing_rules"("is_active", "priority");
CREATE INDEX "promo_codes_organization_id_idx" ON "promo_codes"("organization_id");
CREATE INDEX "promo_codes_is_active_valid_from_valid_until_idx" ON "promo_codes"("is_active", "valid_from", "valid_until");
