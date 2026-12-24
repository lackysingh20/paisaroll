# Environment variables: code against Terraform

_Lane W, 2026-12-23. Code: `apps/api/src/core/env.ts` (every `process.env` read in the api is there) and each entry point in `apps/api/src/entrypoints/`. Terraform: `infra/terraform/envs/{staging,prod}/main.tf` and `env.tf`, which set the same names in both environments. Re-check this table when either side changes._

**Result:** every setting a service needs to run in staging is set by Terraform. The gaps below were either fixed (branch `ws4/env-crosscheck`) or are listed with a recommendation.

## 1. What each service reads, and where Terraform sets it

`common` is `local.common_env` (`APP_ENV`, `GCP_PROJECT_ID`, `LOG_LEVEL`). `db` is `local.db_env` (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_SSL`, `DB_CA_CERT`, `DB_SSL_SERVERNAME`), plus `DB_POOL_MAX` per service and the `db-password` secret. `K_REVISION` and `PORT` are set by Cloud Run.

| Service (entry) | Reads | Set by Terraform |
|---|---|---|
| api (`server.ts`) | common; db; `JWT_SIGNING_KEY`, `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY`, `OTP_HMAC_KEY` | Yes: `local.secret_env.api` |
| | `MSG91_AUTH_KEY`, `WHATSAPP_TOKEN`, `SENTRY_DSN`, `REVENUECAT_WEBHOOK_SECRET` | Yes: secrets, `UNSET` until the owner adds them |
| | `MSG91_TEMPLATE_ID`, `SMS_APP_HASH`, `MSG91_TEMPLATE_N05` | Yes: `local.sms` (empty until the owner has them) |
| | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `APPLE_TEAM_ID` | **Fixed:** now `local.provider_ids` (empty until the owner has them). Before, nothing set them |
| | `TASKS_LOCATION`, `TASKS_WORKER_URL`, `TASKS_INVOKER_SA`, `STATEMENT_PARSER_URL`, `EXPORTS_BUCKET` | Yes |
| | `JWT_SIGNING_KEY_PREVIOUS` | Only during a key rotation: `jwt_previous_version` in `env.tf`, null otherwise (`docs/infra/runbooks/secret-rotation.md` §2) |
| | `EXTERNAL_PROVIDERS`, `OTP_TEST_NUMBERS`, `OTP_TEST_CODE`, `TEST_CLOCK_OFFSET_DAYS` | Not set, on purpose: test-only, and refused in staging and prod. Unset means live providers |
| admin-api (`admin.ts`) | common; db; `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY`, `IAP_AUDIENCE`, `SENTRY_DSN` | Yes |
| | `EXPORTS_BUCKET` | **Fixed** (owner's approval, conflict log 107 H3): `local.exports_env`, and `run-admin-api` is an object writer on the bucket |
| worker (`worker.ts`) | common; `TASKS_WORKER_URL`, `TASKS_INVOKER_SA`, `SENTRY_DSN` | Yes (`SENTRY_DSN` is read since branch `ws4/provider-settings`) |
| jobs (`jobs.ts`, 9 jobs) | common; db; `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY`, `EXPORTS_BUCKET`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_N05`, `SENTRY_DSN` | Yes |
| | `DB_USER`, `DB_PASSWORD` for `privacy-requests` | Yes, its own: `paisaroll_privacy` and the `db-privacy-password` secret, read only by `run-privacy` (`privacy-job-terraform.test.ts`) |
| | `EXPO_ACCESS_TOKEN` | **Fixed:** set before but never read; the jobs now read it and send it to Expo |
| | `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID` (`POSTHOG_HOST` optional) | Yes, since branch `ws2/posthog-erasure`: the `posthog-personal-api-key` secret and `local.provider_ids` (empty) |
| | `EXTERNAL_PROVIDERS`, `TEST_CLOCK_OFFSET_DAYS` | Not set, on purpose (as for the api) |
| migrate (`migrate.ts`) | db, as its own login (`paisaroll_migrate`, `db-migrate-password`) | Yes (`migrate-job-terraform.test.ts`) |
| load-seed (`load-seed.ts`) | as the api | Not deployed by Terraform: load tests only, refused in prod (WS-2 request to WS4) |

The api, admin-api and the scheduled jobs also read `PHONE_ENCRYPTION_KEY_PREVIOUS`, only while the phone encryption key is being rotated: `phone_encryption_previous_version` in `variables.tf`, null otherwise (`runbooks/secret-rotation.md` §6; `tests/phone_key_rotation.tftest.hcl` in both environments).

## 2. Set by Terraform but read by nothing

| Setting | Given to | Recommendation |
|---|---|---|
| `GCP_REGION` | none | **W-5, done:** removed; nothing read it (`TASKS_LOCATION` carries the region where it's needed). `worker-terraform.test.ts` checks that every setting Terraform gives the api image is read by `core/env.ts` |
| `EXPO_ACCESS_TOKEN` | worker | Nothing in the worker sends push yet (`app.ts`: "push fan-out" is planned). **W-6, done:** removed from the worker until it does, for least privilege |
| `db` settings, `db-password`, `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY` | worker | The worker connects to no database and reads no phone key today. **W-6, done:** removed, with the worker's access to those secrets (`worker-terraform.test.ts`) |
| `EXPO_ACCESS_TOKEN` | jobs | **Fixed** (read since this branch) |

The statement parser (Python, WS5) is outside this check. It gets no secret: `SENTRY_DSN` is removed until it has Sentry code (security.md §3).
