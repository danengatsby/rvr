-- Web push endpoints of client-app installs. New table only; existing data is untouched.
-- CreateTable
CREATE TABLE "client_push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "expiration_time" TIMESTAMPTZ,
    "user_agent" VARCHAR(255),
    "organization_id" UUID DEFAULT '00000000-0000-0000-0000-000000000010',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "client_push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "client_push_subscriptions_endpoint_key" ON "client_push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "client_push_subscriptions_client_id_updated_at_idx" ON "client_push_subscriptions"("client_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "client_push_subscriptions_organization_id_idx" ON "client_push_subscriptions"("organization_id");

-- AddForeignKey
ALTER TABLE "client_push_subscriptions" ADD CONSTRAINT "client_push_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_push_subscriptions" ADD CONSTRAINT "client_push_subscriptions_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

