-- Apply after setup.sql in the Roomly Supabase project.
BEGIN;

-- Keep these columns in sync with Prisma migration 20261225083000.
ALTER TABLE roomly.app_user
    ADD COLUMN IF NOT EXISTS "authUserId" UUID,
    ADD COLUMN IF NOT EXISTS "contactEmail" TEXT,
    ADD COLUMN IF NOT EXISTS "contactPosition" TEXT,
    ADD COLUMN IF NOT EXISTS "affiliation" TEXT,
    ADD COLUMN IF NOT EXISTS "requesterType" roomly."CustomerType",
    ADD COLUMN IF NOT EXISTS "requesterOrganization" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "app_user_authUserId_key" ON roomly.app_user ("authUserId");

CREATE OR REPLACE FUNCTION roomly.sync_auth_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $sync$
DECLARE
    profile jsonb := NEW.raw_user_meta_data -> 'roomly_profile';
    requester_type roomly."CustomerType";
BEGIN
    IF NEW.email IS NULL OR NOT COALESCE(NEW.raw_user_meta_data @> '{"roomly_signup": true}', false) THEN
        RETURN NEW;
    END IF;

    requester_type := CASE COALESCE(profile ->> 'requesterType', NEW.raw_user_meta_data ->> 'requester_type')
        WHEN 'internal' THEN 'INTERNAL'::roomly."CustomerType"
        WHEN 'external' THEN 'EXTERNAL'::roomly."CustomerType"
        ELSE NULL
    END;

    INSERT INTO roomly.app_user (
        "authUserId", "email", "fullName", "role", "requesterType", "phone", "contactPosition",
        "contactEmail", "affiliation", "requesterOrganization"
    ) VALUES (
        NEW.id,
        lower(NEW.email),
        left(COALESCE(nullif(btrim(profile ->> 'fullName'), ''),
                      nullif(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
                      split_part(NEW.email, '@', 1)), 120),
        'REQUESTER',
        requester_type,
        nullif(left(btrim(profile ->> 'phone'), 40), ''),
        nullif(left(btrim(profile ->> 'position'), 120), ''),
        nullif(left(btrim(profile ->> 'email'), 254), ''),
        nullif(left(btrim(profile ->> 'affiliation'), 180), ''),
        nullif(left(btrim(profile ->> 'requesterOrganization'), 180), '')
    )
    ON CONFLICT ("authUserId") DO UPDATE SET
        "email" = EXCLUDED."email",
        "fullName" = EXCLUDED."fullName",
        "requesterType" = EXCLUDED."requesterType",
        "phone" = EXCLUDED."phone",
        "contactPosition" = EXCLUDED."contactPosition",
        "contactEmail" = EXCLUDED."contactEmail",
        "affiliation" = EXCLUDED."affiliation",
        "requesterOrganization" = EXCLUDED."requesterOrganization";

    RETURN NEW;
END;
$sync$;

REVOKE ALL ON FUNCTION roomly.sync_auth_account() FROM PUBLIC;

CREATE OR REPLACE TRIGGER roomly_sync_auth_account
AFTER INSERT OR UPDATE OF raw_user_meta_data, email ON auth.users
FOR EACH ROW EXECUTE FUNCTION roomly.sync_auth_account();

COMMIT;

SELECT trigger_name, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'auth' AND event_object_table = 'users'
  AND trigger_name = 'roomly_sync_auth_account'
ORDER BY event_manipulation;
