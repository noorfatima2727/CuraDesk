-- Restricted application role. No password here: see src/set-app-password.ts.
DO $$
BEGIN
  CREATE ROLE clinic_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;

-- Refuse to continue if a pre-existing clinic_app is too powerful.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_roles r WHERE r.rolname = 'clinic_app'
    AND (r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication
         OR EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid))
  ) THEN
    RAISE EXCEPTION 'Role clinic_app has unsafe attributes or memberships';
  END IF;
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
END $$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO clinic_app;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, clinic_app;

CREATE FUNCTION app_current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE
  RETURN NULLIF(current_setting('app.tenant_id', true), '')::uuid;

-- Least privilege. Creating clinics, users and memberships is added in Phase 2.
GRANT SELECT, UPDATE (name, slug, settings, updated_at) ON organizations TO clinic_app;
GRANT SELECT (id, email, name, email_verified_at, created_at, updated_at) ON users TO clinic_app;
GRANT SELECT, INSERT, DELETE,
  UPDATE (name, address, phone, timezone, is_active, updated_at) ON locations TO clinic_app;
GRANT SELECT, DELETE, UPDATE (role_scope_id, role_id, status, updated_at) ON memberships TO clinic_app;
GRANT SELECT, INSERT, DELETE ON membership_locations TO clinic_app;
GRANT SELECT, INSERT, DELETE, UPDATE (key, name, updated_at) ON roles TO clinic_app;
GRANT SELECT, INSERT, DELETE ON role_permissions TO clinic_app;
GRANT SELECT ON permissions TO clinic_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['organizations','users','roles','permissions','role_permissions',
                           'memberships','locations','membership_locations'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

CREATE POLICY tenant_isolation ON organizations TO clinic_app
  USING (id = app_current_tenant_id()) WITH CHECK (id = app_current_tenant_id());
CREATE POLICY tenant_isolation ON locations TO clinic_app
  USING (organization_id = app_current_tenant_id())
  WITH CHECK (organization_id = app_current_tenant_id());
CREATE POLICY tenant_isolation ON memberships TO clinic_app
  USING (organization_id = app_current_tenant_id())
  WITH CHECK (organization_id = app_current_tenant_id());
CREATE POLICY tenant_isolation ON membership_locations TO clinic_app
  USING (organization_id = app_current_tenant_id())
  WITH CHECK (organization_id = app_current_tenant_id());

CREATE POLICY members_of_tenant ON users FOR SELECT TO clinic_app
  USING (EXISTS (SELECT 1 FROM memberships m
    WHERE m.user_id = users.id AND m.organization_id = app_current_tenant_id()));

CREATE POLICY catalog_read ON permissions FOR SELECT TO clinic_app
  USING (app_current_tenant_id() IS NOT NULL);

CREATE POLICY roles_read ON roles FOR SELECT TO clinic_app
  USING (organization_id = app_current_tenant_id()
    OR (organization_id IS NULL AND app_current_tenant_id() IS NOT NULL));
CREATE POLICY roles_insert ON roles FOR INSERT TO clinic_app
  WITH CHECK (organization_id = app_current_tenant_id());
CREATE POLICY roles_update ON roles FOR UPDATE TO clinic_app
  USING (organization_id = app_current_tenant_id())
  WITH CHECK (organization_id = app_current_tenant_id());
CREATE POLICY roles_delete ON roles FOR DELETE TO clinic_app
  USING (organization_id = app_current_tenant_id());

CREATE POLICY role_permissions_read ON role_permissions FOR SELECT TO clinic_app
  USING (EXISTS (SELECT 1 FROM roles r WHERE r.id = role_id));
CREATE POLICY role_permissions_insert ON role_permissions FOR INSERT TO clinic_app
  WITH CHECK (EXISTS (SELECT 1 FROM roles r
    WHERE r.id = role_id AND r.organization_id = app_current_tenant_id()));
CREATE POLICY role_permissions_delete ON role_permissions FOR DELETE TO clinic_app
  USING (EXISTS (SELECT 1 FROM roles r
    WHERE r.id = role_id AND r.organization_id = app_current_tenant_id()));
