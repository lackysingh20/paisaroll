-- PROPOSED (N126; security.md §8.1): migrations run as their own login, paisaroll_migrate, which
-- owns the tables. The app's login, paisaroll_app, gets the rows and nothing else: it can't create,
-- change or drop a table, or switch off the trigger that keeps consents append-only.
-- Apply Terraform first, then take cloudsqlsuperuser from both service logins
-- (docs/infra/runbooks/first-staging-deploy.md §3): Cloud SQL gives it to every login it makes, and it
-- owns the database. A superuser (local Compose, tests) needs none of this. A database migrated by
-- paisaroll_app itself keeps working as before; Terraform's tests hold the wiring.
DO $$
DECLARE
  service text;
BEGIN
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) OR current_user = 'paisaroll_app' THEN
    RETURN;
  END IF;
  FOREACH service IN ARRAY ARRAY['paisaroll_app', 'paisaroll_privacy'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = service) THEN
      RAISE EXCEPTION '% does not exist: apply Terraform first (it makes the service logins)', service;
    END IF;
    IF has_schema_privilege(service, 'public', 'CREATE')
      OR has_database_privilege(service, current_database(), 'CREATE') THEN
      RAISE EXCEPTION '% can still change the structure: take cloudsqlsuperuser from it first (first-staging-deploy.md section 3)', service;
    END IF;
  END LOOP;
  GRANT USAGE ON SCHEMA public TO paisaroll_app;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO paisaroll_app;
  GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO paisaroll_app;
  -- Tables a later migration adds.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO paisaroll_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO paisaroll_app;
  -- The two ledgers stay append-only for the app (migrations 0007 and 0009).
  REVOKE UPDATE, DELETE ON "consents", "audit_log" FROM paisaroll_app;
END
$$;
