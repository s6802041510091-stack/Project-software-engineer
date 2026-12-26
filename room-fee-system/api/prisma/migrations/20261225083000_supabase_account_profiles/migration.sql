ALTER TABLE "app_user"
    ADD COLUMN IF NOT EXISTS "authUserId" UUID,
    ADD COLUMN IF NOT EXISTS "contactEmail" TEXT,
    ADD COLUMN IF NOT EXISTS "contactPosition" TEXT,
    ADD COLUMN IF NOT EXISTS "affiliation" TEXT,
    ADD COLUMN IF NOT EXISTS "requesterType" "CustomerType",
    ADD COLUMN IF NOT EXISTS "requesterOrganization" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "app_user_authUserId_key" ON "app_user" ("authUserId");
