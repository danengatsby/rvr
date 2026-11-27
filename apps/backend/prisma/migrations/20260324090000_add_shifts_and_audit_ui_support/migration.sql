CREATE TYPE "ShiftStatus" AS ENUM ('SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

CREATE TABLE "shift_templates" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(140) NOT NULL,
  "start_hour" SMALLINT NOT NULL,
  "end_hour" SMALLINT NOT NULL,
  "days_of_week" INTEGER[] NOT NULL,
  "min_drivers" INTEGER NOT NULL DEFAULT 1,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shifts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "driver_id" UUID NOT NULL,
  "vehicle_id" UUID,
  "template_id" UUID,
  "start_time" TIMESTAMPTZ NOT NULL,
  "end_time" TIMESTAMPTZ NOT NULL,
  "actual_start" TIMESTAMPTZ,
  "actual_end" TIMESTAMPTZ,
  "status" "ShiftStatus" NOT NULL DEFAULT 'SCHEDULED',
  "notes" TEXT,
  "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "shift_templates"
  ADD CONSTRAINT "shift_templates_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "shifts"
  ADD CONSTRAINT "shifts_driver_id_fkey"
    FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "shifts_vehicle_id_fkey"
    FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "shifts_template_id_fkey"
    FOREIGN KEY ("template_id") REFERENCES "shift_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "shifts_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "shift_templates_organization_id_idx" ON "shift_templates"("organization_id");
CREATE INDEX "shift_templates_start_hour_end_hour_idx" ON "shift_templates"("start_hour", "end_hour");
CREATE INDEX "shifts_driver_id_start_time_idx" ON "shifts"("driver_id", "start_time" DESC);
CREATE INDEX "shifts_vehicle_id_start_time_idx" ON "shifts"("vehicle_id", "start_time" DESC);
CREATE INDEX "shifts_template_id_idx" ON "shifts"("template_id");
CREATE INDEX "shifts_status_start_time_idx" ON "shifts"("status", "start_time" DESC);
CREATE INDEX "shifts_organization_id_idx" ON "shifts"("organization_id");
