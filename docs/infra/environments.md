# Environments

> Status: v1 spec (2026-12-05). Owner: orchestrator → WS4 (updates this doc as `infra/docker/compose.yml` and the workflows land); WS3 for the mobile build profiles.
> Sources: plan §6, §7, §8; WS4 `infra/README.md`, `infra/terraform/envs/{staging,prod}/{env.tf,main.tf}` (branch `ws4/infra`); ADR 0005, 0014. Nothing has been applied yet: there is no GCP account (D14). Items marked **Proposed** need confirmation.
> Related: [terraform](terraform.md) · [cicd](cicd.md) · [architecture §6](../engineering/architecture.md#6-environments).

---

## 1. Summary

| | `local` | `staging` | `prod` |
|---|---|---|---|
| Runs on | Docker Compose on a laptop or CI runner | GCP project `paisaroll-staging` (**Proposed** ID), `asia-south1` | GCP project `paisaroll-prod` (**Proposed** ID), `asia-south1`; backups and DR in `asia-south2` |
| `APP_ENV` | `local` (`test` in CI test runs) | `staging` | `prod` |
| Data | Synthetic seeds | Synthetic only | Real users |
| External services | Test adapters (OTP, push, attestation, billing) | Real providers in test or sandbox modes (§8) | Real providers |
| Deployed by | Developer (`docker compose up`) | `deploy-services.yml` on every merge to `main` | Manual run of `deploy-services.yml` on `main` (prod's approval) |
| Infra changes | — | `infra.yml` on merge to `main` | Manual run of `infra.yml` on `main` |
| Mobile profile | `development` | `preview` | `production` |

Plan §7: "`local`: Docker Compose with Postgres, api, admin, parser. `staging` and `prod`: separate GCP projects in `asia-south1`; backups and DR in `asia-south2`."

A third project, `paisaroll-ops` (**Proposed** ID), holds Terraform state, GitHub Workload Identity Federation, the CI service accounts and the shared image registry; it runs no application code (WS4).

## 2. Hosts and URLs

| Purpose | prod | staging | local (**Proposed**, WS4 confirms in Compose) |
|---|---|---|---|
| Public API | `https://api.paisaroll.com` | `https://api.staging.paisaroll.com` (**Proposed**) | `http://localhost:8080` |
| Admin console and admin API | `https://admin.paisaroll.com` (`/admin/*` → admin-api, **Proposed**) | `https://admin.staging.paisaroll.com` (**Proposed**) | admin-web `http://localhost:8082`, admin-api `http://localhost:8081` |
| Statement parser | Internal only | Internal only | `http://localhost:8083` |
| Postgres | Private IP only | Private IP only | `localhost:54320` (`PG_PORT`; Compose file as on `ws4/infra`; lands on `main` with WS4's PR) |

DNS isn't in Terraform until the DNS host is known (Q7). WS4 lists the A records (both hosts point at the environment's load balancer IP) and the conditional CAA record in `infra/README.md`. Certificates are Google-managed and turn active 15–60 minutes after DNS points at the load balancer (WS4).

Every HTTP service listens on `$PORT` (8080 in Cloud Run) and answers `GET /health` (orchestrator ruling, 2026-12-05; WS4 on `ws4/infra`).

## 3. What differs between staging and prod

Everything is the same Terraform (`envs/*/main.tf` is identical); only `env.tf` differs (WS4):

| Setting | staging | prod |
|---|---|---|
| Cloud SQL | `db-custom-1-3840` (1 vCPU / 3.75 GB), no HA, 20 GB | `db-custom-2-8192` (2 vCPU / 8 GB), **HA**, 50 GB |
| `api` | min 0, max 5, concurrency 80, 1 GiB | min 2, max 30, concurrency 80, 1 GiB |
| `admin-api` | max 2 | max 3 |
| `worker` | max 3, concurrency 10 | max 10, concurrency 10 |
| `admin-web` | max 2 | max 3 |
| `statement-parser` | max 2, concurrency 2, 2 GiB | max 5, concurrency 2, 2 GiB (WS5's suggestion, **Proposed**, Q10) |
| Cloud Armor WAF | Preview (logs only), to tune false positives | Enforced |
| Monthly budget alert | ₹10,000 (**Proposed**) | ₹40,000 (**Proposed**) |

Both environments have PITR, 30 daily backups in `asia-south2`, deletion protection, 400-day India log buckets, the same scheduled jobs and the same Cloud Tasks queues (WS4).

## 4. Configuration

Configuration reaches services as environment variables set by Terraform (WS4 **Proposed** contract; WS2 confirms). Runtime switches that staff change live in the `app_config` table, served by `/config` (ADR 0011).

| Variable | Services | Value |
|---|---|---|
| `APP_ENV` | All | `local`, `test`, `staging`, `prod` |
| `GCP_PROJECT_ID` | All Node services and jobs | Project (no `GCP_REGION`: nothing read it, W-5) |
| `LOG_LEVEL` | All Node services and jobs | `info` in the cloud |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` | api, admin-api, jobs, migrate (not the worker until it needs the database, W-6) | Private IP, `5432`, `paisaroll`, app user. The `privacy-requests` job signs in as `paisaroll_privacy` |
| `DB_SSL`, `DB_CA_CERT`, `DB_SSL_SERVERNAME` | Same | `verify-full`; the instance's server CAs in PEM (public); the instance's DNS name, which its Google-managed CAS server certificate carries. Local Compose uses `disable` (ADR 0201) |
| `DB_POOL_MAX` | Same | Per service from the connection budget (api 2, admin-api 2, jobs 2, migrate 2) |
| `TASKS_LOCATION`, `TASKS_WORKER_URL`, `TASKS_INVOKER_SA` | api, worker | Queue region, worker URL, `tasks-invoker` email |
| `STATEMENT_PARSER_URL` | api | The parser's `https://` Cloud Run URL, also the ID-token audience; `run-api` holds `run.invoker` on the parser |
| `EXPORTS_BUCKET` | api, jobs, admin-api | `<project>-exports`: India only, private, objects deleted after 8 days; `run-privacy` and `run-admin-api` (A-05 retry, CL 107 H3) create and delete objects through the custom role `exportsObjectWriter` (`storage.objects.create` and `storage.objects.delete` only, on this bucket), `run-api` reads them and signs V4 URLs as itself (WS2 request W3) |
| `MSG91_TEMPLATE_ID`, `SMS_APP_HASH` | api | The DLT-registered OTP template ID and the Android SMS Retriever hash of the release signing key. From `local.sms` in each env's `env.tf`; empty until the owner has them |
| `MSG91_TEMPLATE_N05` | api, jobs | The DLT template ID of N05, the deletion notice (notifications.md §2.1). Same source |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `APPLE_TEAM_ID` | api | The WhatsApp Cloud API sending number's ID and approved OTP template name; the Apple developer team ID (App Attest). From `local.provider_ids` in each env's `env.tf`; empty until the owner has them |
| `POSTHOG_PROJECT_ID` | jobs | PostHog Cloud EU project ID, from `local.provider_ids`; with the `posthog-personal-api-key` secret it turns on analytics deletion at erasure (CL 107 E38). `POSTHOG_HOST` defaults to `https://eu.posthog.com` |
| `IAP_AUDIENCE` | admin-api | `/projects/<number>/global/backendServices/<id>` ([auth-sessions §8](../engineering/auth-sessions.md#8-admin-sign-in-iap)) |
| `PORT` | All HTTP services | Set by Cloud Run (8080) |

**Startup guard (Proposed, architecture §5):** with `APP_ENV` = `staging` or `prod`, a service refuses to start if any test adapter or fault-injection switch is enabled.

**Production settings guard:** with `APP_ENV` = `prod`, a service refuses to start, naming what is missing, until its third-party settings are set: `SENTRY_DSN` for api, admin-api, worker and jobs; also `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `SMS_APP_HASH` and `MSG91_TEMPLATE_N05` for the api, and `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_N05` for jobs. `UNSET` and an empty value count as missing. Staging starts without them (`checkProductionSettings`, `apps/api/src/core/env.ts`).

## 5. Secrets per environment

| Secret (Secret Manager name → env var) | local | staging | prod |
|---|---|---|---|
| `db-password` → `DB_PASSWORD` | Compose default for the local database | Generated by Terraform | Generated by Terraform |
| `db-privacy-password` → `DB_PASSWORD` (`privacy-requests` job only) | Not used: the job uses the local database's one user | Generated by Terraform | Generated by Terraform |
| `jwt-signing-key` → `JWT_SIGNING_KEY` | Fixed dev value in an uncommitted env file | Generated | Generated |
| `phone-hmac-key`, `phone-encryption-key` | Fixed dev values | Generated; services read **version 1**, pinned (ADR 0201) | Generated; version 1, pinned |
| `msg91-auth-key` → `MSG91_AUTH_KEY` (api, jobs) | Not used (test adapter) | Owner adds | Owner adds |
| `whatsapp-token` → `WHATSAPP_TOKEN` | Not used | Owner adds | Owner adds |
| `expo-access-token` → `EXPO_ACCESS_TOKEN` (jobs send it to Expo; the worker gets it once it sends push, W-6) | Not used | Owner adds | Owner adds |
| `sentry-dsn` → `SENTRY_DSN` | Empty (Sentry off) | Owner adds | Owner adds |
| `revenuecat-webhook-secret` | Not used | Owner adds | Owner adds |
| `posthog-personal-api-key` → `POSTHOG_PERSONAL_API_KEY` (jobs) | Not used | Owner adds (`person:write`) | Owner adds |
| `otp-hmac-key` | Fixed dev value | Generated | Generated |

- Owner-added secrets start as the placeholder `UNSET` after the first apply; real values are added as new versions with `gcloud secrets versions add`, and Terraform never reads them (WS4).
- Local env files are gitignored and never hold real provider keys (CLAUDE.md §9).
- Which service account can read which secret is in [security §3](../engineering/security.md#3-secrets).
- What each service reads against what Terraform sets, both ways: [env-crosscheck.md](env-crosscheck.md).

## 6. Scheduled work

Identical in both cloud environments (WS4; times Asia/Kolkata): `salary-credit` 00:05, `cycle-close` 00:10, `coins` 01:00, `coin-expiry` 02:00, `bill-reminders` 10:00, `nudges` every 15 minutes and `notifications-dispatch` every 5 minutes, `weekly-checkin` Sunday 19:00 (**Proposed**, Q3), `privacy-requests` hourly (**Proposed**). Locally, jobs run on demand (`node dist/jobs.js <job>` inside the api container, **Proposed**).

## 7. Mobile build profiles and update channels

Profiles come from plan §7 (`development`, `preview` with the staging API, `production`); channels from plan §7 (`preview`, `production`); runtime versions use the `fingerprint` policy (plan §6). **Proposed** `apps/mobile/eas.json` shape (WS3 owns the file):

| Profile | Distribution | API | EAS Update channel | Used for |
|---|---|---|---|---|
| `development` | Internal (development client) | Local Compose or staging | — | Daily development on emulators, simulators and devices |
| `preview` | Internal (Play internal testing, TestFlight internal) | Staging | `preview` | Release candidates, QA, Maestro |
| `production` | Stores | Prod | `production` | Closed beta and public releases |

- App ID `com.paisaroll.app` on both stores (D20). **Proposed:** `development` and `preview` builds use suffixed IDs (`.dev`, `.preview`) so they install beside the store app. Each variant then has its own SMS Retriever hash ([auth-sessions §2.6](../engineering/auth-sessions.md#26-the-sms-itself)) and its own App Attest app ID, and staging accepts non-Play builds' integrity verdicts ([auth-sessions §3.1](../engineering/auth-sessions.md#31-android-play-integrity)). WS3 decides.
- Public build-time values (API base URL, Sentry DSN, PostHog project key, environment name) are EAS environment variables per profile; nothing secret is bundled in the app. The app reads `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY` and `EXPO_PUBLIC_APP_ENV` (`local`, `staging`, `prod`). Without a DSN or key, Sentry or PostHog stays off. `EXPO_PUBLIC_APP_ENV=prod` at prebuild also makes the iOS build refuse plain HTTP to local addresses (`apps/mobile/plugins/with-store-ats.js`; conflict-log 107, M8); check the built app with `node e2e/sweeps/ios-info-plist.mjs <Info.plist as XML> --store`.
- An EAS Update reaches only builds whose native fingerprint matches, so a JavaScript update can't land on an incompatible binary ([cicd §6](cicd.md#6-mobileyml)).

## 8. Third-party services per environment

| Service | local / CI | staging | prod |
|---|---|---|---|
| MSG91 SMS OTP | Test adapter (fixed code for listed test numbers) | Real MSG91 and DLT template, used only by team phones (**Proposed**) | Real |
| WhatsApp authentication | Test adapter | Real template, team phones (**Proposed**) | Real |
| Expo Push | Test adapter | Real, to preview builds | Real |
| Play Integrity / App Attest | Test adapter | Real; non-Play builds accepted (**Proposed**) | Real; strict |
| Sentry | Off | Environment `staging` | Environment `prod` |
| PostHog | Off | Separate staging project (**Proposed**) | Prod project (EU) |
| RevenueCat | Off | Sandbox | Production, flag `plus_enabled = false` (C5) |

Accounts for all of these are being created by a teammate (D14; `docs/plans/accounts-checklist.md`).

## 9. Data rules

- **Prod data never leaves prod.** No copies to staging, CI or laptops; restore drills on prod backups stay inside the prod project ([testing §6](../engineering/testing.md#6-test-data-rules)).
- Staging and local use synthetic users, entries and statements only.
- All environments store money as integer paise and days as IST dates in UTC timestamps (plan §6).

## 10. Local development

The Compose stack is WS4's M2 and waits for the API and admin scaffold (WS4 status). **Proposed** shape, from plan §7 and the WS4 brief:

| Service | Image | Notes |
|---|---|---|
| `postgres` | Postgres 17 | Volume for data; port 5432 |
| `migrate` | `api` image, `dist/migrate.js` | Runs once, then exits |
| `api` | `api` image | Test adapters on |
| `admin-api` | `api` image, `dist/admin.js` | Local mode without IAP needs a dev-only identity stub, refused outside `local` (**Proposed**, WS10) |
| `admin-web` | `admin-web` image | |
| `statement-parser` | `statement-parser` image | Runs with `--read-only` like in the cloud (WS5) |

Commands:

```bash
docker compose -f infra/docker/compose.yml up      # whole stack (once WS4 M2 lands)
pnpm dev:api | pnpm dev:admin | pnpm dev:mobile    # hot reload against the stack
```

## 11. Open points

| Point | Owner |
|---|---|
| Project IDs and staging hostnames (Q11) | Owner |
| DNS host (Q7) | Owner |
| Admin sign-in mode (Q12) and the local admin identity stub | Owner, WS10 |
| Suffixed app IDs for non-store builds (§7) | WS3 |
| Parser sizing (Q10) | Owner, WS5 |
