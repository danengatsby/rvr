-- When the driver reported arriving at the pickup point ("Am ajuns").
-- Nullable with no default: a metadata-only change, no table rewrite.
ALTER TABLE "rides" ADD COLUMN IF NOT EXISTS "arrived_at" TIMESTAMPTZ;
