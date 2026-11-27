CREATE TABLE "ride_ratings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ride_id" UUID NOT NULL,
  "driver_id" UUID NOT NULL,
  "score" SMALLINT NOT NULL,
  "comment" TEXT,
  "rated_by" UUID,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ride_ratings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ride_ratings_ride_id_key" UNIQUE ("ride_id"),
  CONSTRAINT "ride_ratings_score_check" CHECK ("score" >= 1 AND "score" <= 5)
);

ALTER TABLE "ride_ratings"
  ADD CONSTRAINT "ride_ratings_ride_id_fkey"
    FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ride_ratings"
  ADD CONSTRAINT "ride_ratings_driver_id_fkey"
    FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ride_ratings"
  ADD CONSTRAINT "ride_ratings_rated_by_fkey"
    FOREIGN KEY ("rated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ride_ratings"
  ADD CONSTRAINT "ride_ratings_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ride_ratings_driver_id_created_at_idx" ON "ride_ratings"("driver_id", "created_at" DESC);
CREATE INDEX "ride_ratings_organization_id_idx" ON "ride_ratings"("organization_id");
CREATE INDEX "ride_ratings_score_idx" ON "ride_ratings"("score");
