CREATE TYPE "RideCancelReason" AS ENUM (
  'CLIENT_REQUEST',
  'DRIVER_UNAVAILABLE',
  'NO_DRIVERS_AVAILABLE',
  'DUPLICATE',
  'DISPATCHER_DECISION',
  'TECHNICAL_ISSUE'
);

ALTER TABLE "rides"
ADD COLUMN "cancel_reason_next" "RideCancelReason";

UPDATE "rides"
SET "cancel_reason_next" = CASE
  WHEN "cancel_reason" IS NULL THEN NULL
  WHEN "cancel_reason" IN ('Client a anulat', 'Client nu răspunde') THEN 'CLIENT_REQUEST'::"RideCancelReason"
  WHEN "cancel_reason" = 'Niciun șofer disponibil' THEN 'NO_DRIVERS_AVAILABLE'::"RideCancelReason"
  WHEN "cancel_reason" = 'Problemă tehnică platformă' THEN 'TECHNICAL_ISSUE'::"RideCancelReason"
  WHEN "cancel_reason" = 'Cursă duplicat' THEN 'DUPLICATE'::"RideCancelReason"
  ELSE 'DISPATCHER_DECISION'::"RideCancelReason"
END;

ALTER TABLE "rides" DROP COLUMN "cancel_reason";
ALTER TABLE "rides" RENAME COLUMN "cancel_reason_next" TO "cancel_reason";
