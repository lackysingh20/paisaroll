-- P2 (lane W; orchestrator, 2026-12-24): the consent ledger is append-only (consents.md §6;
-- dpdp.md D6). Only a NOLOGIN purge role may delete rows, for the 3-year retention purge
-- (retention.md §3.1). The trigger binds the table's owner and superusers too, which a REVOKE alone
-- cannot. TRUNCATE fires no row trigger.
-- Needs CREATEROLE for the migrating user (Cloud SQL's built-in users have it through
-- cloudsqlsuperuser); the migration creates the role, so Terraform needs no change.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'paisaroll_consent_purge') THEN
    CREATE ROLE paisaroll_consent_purge NOLOGIN;
  END IF;
END
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO paisaroll_consent_purge;--> statement-breakpoint
GRANT SELECT, DELETE ON "consents" TO paisaroll_consent_purge;--> statement-breakpoint
-- The purge picks consents by their user's deletion date.
GRANT SELECT ON "users" TO paisaroll_consent_purge;--> statement-breakpoint
-- The migrating user is the app's role: it may switch to the purge role (SET LOCAL ROLE).
GRANT paisaroll_consent_purge TO CURRENT_USER;--> statement-breakpoint
REVOKE UPDATE, DELETE ON "consents" FROM CURRENT_USER;--> statement-breakpoint
CREATE OR REPLACE FUNCTION consents_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'paisaroll_consent_purge' THEN
    RAISE EXCEPTION 'consents are append-only: % is not allowed (consents.md §6; only the retention purge deletes, retention.md §3.1)', TG_OP
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'consents are append-only: UPDATE is not allowed (consents.md §6)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN OLD;
END
$$;--> statement-breakpoint
CREATE TRIGGER consents_append_only
  BEFORE UPDATE OR DELETE ON "consents"
  FOR EACH ROW EXECUTE FUNCTION consents_append_only();
