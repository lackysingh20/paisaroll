-- Security.md §8.1, A6: only the privacy-requests job may delete consents and audit rows. It signs in
-- as its own database user, paisaroll_privacy, which Terraform makes (modules/cloudsql-postgres).
-- That user may switch to the purge role; the app's user no longer can, and loses update and delete
-- on the audit log.
-- Apply Terraform before this migration. A superuser (local Compose, tests) has no such login and
-- needs none: it can do all of this already.
DO $$
DECLARE
  has_login boolean := EXISTS (SELECT FROM pg_roles WHERE rolname = 'paisaroll_privacy');
BEGIN
  IF NOT has_login THEN
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
      RAISE EXCEPTION 'paisaroll_privacy does not exist: apply Terraform first (it makes the privacy job''s database user)';
    END IF;
    RETURN;
  END IF;
  GRANT USAGE ON SCHEMA public TO paisaroll_privacy;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO paisaroll_privacy;
  GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO paisaroll_privacy;
  -- Tables a later migration adds.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO paisaroll_privacy;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO paisaroll_privacy;
  -- The consent ledger stays append-only for this login too: it deletes only as the purge role.
  REVOKE UPDATE, DELETE ON "consents" FROM paisaroll_privacy;
  GRANT paisaroll_consent_purge TO paisaroll_privacy WITH INHERIT FALSE, SET TRUE;
END
$$;--> statement-breakpoint
REVOKE paisaroll_consent_purge FROM CURRENT_USER;--> statement-breakpoint
REVOKE UPDATE, DELETE ON "audit_log" FROM CURRENT_USER;
