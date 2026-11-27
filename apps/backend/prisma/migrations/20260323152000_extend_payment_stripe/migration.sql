ALTER TABLE "payments"
  ADD COLUMN "stripe_payment_intent_id" VARCHAR(255),
  ADD COLUMN "stripe_client_secret" TEXT,
  ADD COLUMN "stripe_payment_method_id" VARCHAR(255),
  ADD COLUMN "stripe_refund_id" VARCHAR(255),
  ADD COLUMN "receipt_url" TEXT,
  ADD COLUMN "receipt_sent_at" TIMESTAMPTZ,
  ADD COLUMN "failure_reason" TEXT,
  ADD COLUMN "refunded_at" TIMESTAMPTZ,
  ADD COLUMN "refund_reason" TEXT;

CREATE UNIQUE INDEX "payments_stripe_payment_intent_id_key"
  ON "payments"("stripe_payment_intent_id");
