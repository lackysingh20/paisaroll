-- Seed data needed before the first sign-up (contracts and schema pass 2).
--
-- app_config version 1: every flag off (C5, C6); the published notice version of each V1 consent
-- type, as MAJOR.MINOR (consents.md §5); the sync epoch (offline-sync.md §13). Without a live row,
-- sign-up answers 503 config_unavailable. Later versions are published from the admin console.
INSERT INTO "app_config" ("version", "flags", "values", "min_android_version", "min_ios_version", "published_by", "reason")
VALUES (
  1,
  '{"plusEnabled": false, "partnerProductsEnabled": false}'::jsonb,
  '{
    "consent.terms_privacy.version": "1.0",
    "consent.account_updates.version": "1.0",
    "consent.marketing.version": "1.0",
    "consent.reminders.version": "1.0",
    "consent.analytics.version": "1.0",
    "consent.parser_improvement.version": "1.0",
    "consent.statement_processing.version": "1.0",
    "sync_epoch": 1
  }'::jsonb,
  '0.0.0',
  '0.0.0',
  'migration',
  'Initial config: flags off, consent notice versions 1.0, sync epoch 1'
)
ON CONFLICT ("version") DO NOTHING;
--> statement-breakpoint
-- The benchmark data the engine ships with (data/benchmarks/v1/rules.json).
INSERT INTO "benchmark_versions" ("version", "source_sha256")
VALUES ('v1', '07d6e20a1bb962da23d6f19b45e2c44197a616f9079e756454439bfd945dbac0')
ON CONFLICT ("version") DO NOTHING;
