-- A role that is assigned can no longer change its scope through a cascade.
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_role_scope_id_role_id_fkey";
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_role_scope_id_role_id_fkey"
  FOREIGN KEY ("role_scope_id", "role_id") REFERENCES "roles"("scope_id", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Clinic roles may not use a system role key, in any letter case.
ALTER TABLE "roles" ADD CONSTRAINT "roles_reserved_system_key_check" CHECK (
  "organization_id" IS NULL
  OR upper(btrim("key")) NOT IN ('OWNER', 'MANAGER', 'RECEPTIONIST', 'DOCTOR_STAFF')
);
