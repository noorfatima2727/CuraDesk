-- btrim() removes only spaces, so tabs, newlines and Unicode characters slipped past.
-- Allow-list the key format instead of trying to strip every unwanted character.
ALTER TABLE "roles" ADD CONSTRAINT "roles_key_format_check"
  CHECK (("key" COLLATE "C") ~ '^[A-Z][A-Z0-9_]*$');

ALTER TABLE "roles" DROP CONSTRAINT "roles_reserved_system_key_check";
ALTER TABLE "roles" ADD CONSTRAINT "roles_reserved_system_key_check" CHECK (
  "organization_id" IS NULL
  OR "key" NOT IN ('OWNER', 'MANAGER', 'RECEPTIONIST', 'DOCTOR_STAFF')
);
