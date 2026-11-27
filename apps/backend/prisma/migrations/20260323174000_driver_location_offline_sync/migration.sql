CREATE TYPE "DriverLocationSource" AS ENUM ('LIVE', 'OFFLINE_BUFFER');

ALTER TABLE "drivers"
  ADD COLUMN "last_lat" DECIMAL(10, 8),
  ADD COLUMN "last_lng" DECIMAL(11, 8),
  ADD COLUMN "last_seen_at" TIMESTAMPTZ;

ALTER TABLE "driver_locations"
  ADD COLUMN "source" "DriverLocationSource" NOT NULL DEFAULT 'LIVE',
  ADD COLUMN "synced_at" TIMESTAMPTZ;
