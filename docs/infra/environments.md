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

| Purpose | prod | staging | local |
|---|---|---|---|
| Public API | `https://api.paisaroll.com` | `https://api.staging.paisaroll.com` (**Proposed**) | `http://localhost:8080` |
| Admin console and admin API | `https://admin.paisaroll.com` (`/admin/*` → admin-api, **Proposed**) | `https://admin.staging.paisaroll.com` (**Proposed**) | admin-web `http://localhost:8082`, admin-api `http://localhost:8081` |
| Statement parser | Internal only | Internal only | `http://localhost:8083` |
| Postgres | Private IP only | Private IP only | `localhost:54320` (`PG_PORT` changes it) |

DNS isn't in Terraform until the DNS host is known (Q7). WS4 lists the A records (both hosts point at the environment's load balancer IP) and the conditional CAA record in `infra/README.md`. Certificates are Google-managed and turn active 15–60 minutes after DNS points at the load balancer (WS4).

Every HTTP service listens on `$PORT` (8080 in Cloud Run) and answers `GET /health` (orchestrator ruling, 2026-12-05; WS4 on `ws4/infra`).

## 3. What differs between staging and prod

Everything is the same Terraform (`envs/*/main.tf` is identical); only `env.tf` differs (WS4):

| Setting | staging | prod |
|---|---|---|
| Cloud SQL | `db-custom-1-3840` (1 vCPU / 3.75 GB), no HA, 20 GB | `db-custom-2-8192` (2 vCPU / 8 GB), **HA**, 50 GB |
| `api` | min 0, max 5, concurrency 20, 1 GiB, pool 5 ([why](#staging-api-sizing)) | min 2, max 30, concurrency 80, 1 GiB, pool 2 |
| `admin-api` | max 2 | max 3 |
| `worker` | max 3, concurrency 10 | max 10, concurrency 10 |
| `admin-web` | max 2 | max 3 |
| `statement-parser` | max 2, concurrency 2, 2 GiB | max 5, concurrency 2, 2 GiB (WS5's suggestion, **Proposed**, Q10) |
| Cloud Armor WAF | Preview (logs only), to tune false positives | Enforced |
| Monthly budget alert | ₹10,000 (**Proposed**) | ₹40,000 (**Proposed**) |

Both environments have PITR, 30 daily backups in `asia-south2`, deletion protection, 400-day India log buckets, the same scheduled jobs and the same Cloud Tasks queues (WS4).

### Staging api sizing

Measured on 2026-12-24 with one api container, Postgres 17, 10,000 members with history and the k6 mix (`load/scenarios/steady.js`): two runs of 40 s each, averaged. About 1 ms was added to each database answer, because Cloud SQL is across a network and the local database isn't.

| Requests a second | Pool of 2 (before) | Pool of 5 | Pool of 10 |
|---|---|---|---|
| 50 | p95 58 ms, 25% of a core | 53 ms, 24% | 54 ms, 25% |
| 100 | **p95 15.2 s, 39%** | 55 ms, 37% | 55 ms, 37% |
| 150 | p95 28.4 s, 42% | 67 ms, 52% | 56 ms, 51% |
| 230 | p95 34.4 s, 44% | **p95 13.6 s, 74%** | 58 ms, 67% |

- **The pool was the limit, not the CPU.** With 2 connections, requests queued for seconds while more than half the core sat idle. With 10, one instance reached 230 a second at 67% of a core.
- **CPU: 1, unchanged.** The api runs its JavaScript on one thread, so a second CPU would sit mostly idle.
- **Concurrency 20:** Cloud Run adds an instance at 60% of the CPU or of the concurrency, whichever comes first ([autoscaling](https://docs.cloud.google.com/run/docs/about-instance-autoscaling)). At 80 that is 48 requests at once, a long queue for a few connections; at 20 it is 12.
- **At most 5 instances with a pool of 5:** 25 connections of the 100 this database allows, so that a deployment, which can double them while old and new instances overlap, still fits beside the jobs ([connection-budget.md](connection-budget.md)). [Why 5 × 5](#sharing-out-25-connections). The expected peak of 50 requests a second (architecture.md §7) needs one instance, at about 25% of a core here, so staging reaches 70% only in a load test.
- **The worker stays at max 3, concurrency 10.** It only answers `/health` today, so there is nothing to measure. Size it when it gets its first task.

#### Sharing out 25 connections

Until 2026-12-25 the maximum was 4 instances with a pool of 10, and staging could open 118 connections. About 25 is what fits. Three ways to share them out, each instance carrying its part of the load test's 500 requests a second (2026-12-25, another box of the same size, a warmed-up api, two runs of 40 s each):

| Instances × pool | Requests a second each | p95 | p99 | CPU |
|---|---|---|---|---|
| **5 × 5 (now)** | 100 | 70 and 72 ms | 105 and 123 ms | 43% |
| 4 × 6 | 125 | 82 and 150 ms | 229 and 381 ms | 56 to 62% |
| 3 × 8 | 167 | 117 and 148 ms | 428 and 592 ms | 64 to 66% |
| 4 × 10 (before) | 125 | 72 and 82 ms | 113 and 171 ms | 52 to 61% |

**More load than that queues.** With a pool of 6, an instance at 150 a second had a p95 of 620 and 890 ms, and at 230 a second 16 s. So the load test's 500 a second is the most that staging should be asked for. A pool of 10 did 150 a second at 75 to 86 ms.

**Still to check on staging:** a Cloud Run CPU may be slower than this box, and the one-CPU database may give out first: Postgres used about 60% of a core at 225 a second. **Prod still has a pool of 2** and queues the same way between 50 and 100 requests a second on one instance. Proposed for prod before launch: max 6, concurrency 20, pool 10, the same 60 connections as today.

## 4. Configuration

Configuration reaches services as environment variables set by Terraform. The api image reads all of its settings in `apps/api/src/core/env.ts` and stops at start-up, naming what is wrong, if one is missing or malformed. Runtime switches that staff change live in the `app_config` table, served by `/config` (ADR 0011).

These tables list every variable the code under `apps/` reads. `node e2e/sweeps/env-docs.mjs` fails when one is missing here, or when a row names a variable nothing reads. "Default" is what the code does when the variable is unset; "required" means the service won't start without it. "Every Node service" is api, admin-api, worker and the jobs. Where Terraform sets each one: [env-crosscheck.md](env-crosscheck.md). The app's own variables are in §7.

### 4.1 Every Node service

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `APP_ENV` | Every Node service | Which environment this is: `local`, `test`, `staging` or `prod` | Required |
| `GCP_PROJECT_ID` | Every Node service | Links each log line to its Cloud Trace trace | No trace links in logs |
| `LOG_LEVEL` | Every Node service | Lowest level logged: `trace`, `debug`, `info`, `warn`, `error` or `fatal` | `info` |
| `K_REVISION` | Every Node service | Build version in logs. Cloud Run sets it | No version in logs |
| `PORT` | api, admin-api, worker, statement-parser | Port to listen on. Cloud Run sets it to 8080 | `8080` |
| `SENTRY_DSN` | Every Node service | Where errors are reported (secret) | Sentry off; required in prod |

### 4.2 Database: api, admin-api, jobs, migrate

The worker gets none of these until it needs the database (W-6).

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `DB_HOST` | See above | Postgres host. In the cloud, the instance's private IP | Required |
| `DB_PORT` | See above | Postgres port | `5432` |
| `DB_NAME` | See above | Database name; `paisaroll` everywhere | Required |
| `DB_USER` | See above | Database user. The `privacy-requests` job signs in as `paisaroll_privacy` | Required |
| `DB_PASSWORD` | See above | That user's password (secret) | Required |
| `DB_SSL` | See above | `verify-full`, or `disable` for local Compose (ADR 0201) | `verify-full` |
| `DB_CA_CERT` | See above | The instance's server CAs in PEM (public) | Required with `verify-full` |
| `DB_SSL_SERVERNAME` | See above | The name the server certificate must carry: the instance's DNS name, as services connect to its IP | The host in `DB_HOST` |
| `DB_POOL_MAX` | See above | Most connections one instance opens (1 to 50), from the [connection budget](connection-budget.md). Terraform sets 2 for each service, and 5 for the staging api ([why](#staging-api-sizing)) | `5` |
| `FIRST_ADMIN_EMAIL` | `dist/bootstrap-admin.js` only | Google account email of the first admin | Required |

### 4.3 Keys (secrets)

Each is at least 32 characters.

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `JWT_SIGNING_KEY` | api | Signs access tokens | Required |
| `JWT_SIGNING_KEY_PREVIOUS` | api | The old signing key, while it is being rotated ([secret-rotation](runbooks/secret-rotation.md)) | Only the current key is accepted |
| `OTP_HMAC_KEY` | api | Hashes one-time codes | Required |
| `PHONE_HMAC_KEY` | api, admin-api, jobs | Hashes phone numbers so they can be looked up | Required |
| `PHONE_ENCRYPTION_KEY` | api, admin-api, jobs | Encrypts stored phone numbers | Required |
| `PHONE_ENCRYPTION_KEY_PREVIOUS` | api, jobs | The previous phone encryption key until `rekey-phones` has run (ADR 0201, [secret-rotation](runbooks/secret-rotation.md)). Decrypts only | Only the current key is used |

### 4.4 Services and storage

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `TASKS_LOCATION` | api | Region of the Cloud Tasks queues. Read, but nothing in the api enqueues tasks yet | None |
| `TASKS_WORKER_URL` | worker; api as above | The worker's URL, which a Cloud Tasks token must name as its audience | Required in the worker |
| `TASKS_INVOKER_SA` | worker; api as above | Email of the `tasks-invoker` service account, which a Cloud Tasks token must carry | Required in the worker |
| `STATEMENT_PARSER_URL` | api | The parser's URL, also the ID-token audience; `run-api` holds `run.invoker` on the parser | Uploads answer 503 `statement_parser_unavailable` |
| `EXPORTS_BUCKET` | api, jobs, admin-api | `<project>-exports`: India only, private, objects deleted after 8 days. `run-privacy` and `run-admin-api` (A-05 retry, CL 107 H3) create and delete objects through the custom role `exportsObjectWriter` (`storage.objects.create` and `storage.objects.delete` only, on this bucket); `run-api` reads them and signs V4 URLs as itself (WS2 request W3) | Exports stay queued |
| `IAP_AUDIENCE` | admin-api | `/projects/<number>/global/backendServices/<id>` ([auth-sessions §8](../engineering/auth-sessions.md#8-admin-sign-in-iap)) | Required |

### 4.5 Third parties

The IDs come from `local.sms` and `local.provider_ids` in each env's `env.tf` and are empty until the owner has them. A secret still at the placeholder `UNSET` counts as unset.

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `MSG91_AUTH_KEY` | api, jobs | MSG91 API key (secret) | No SMS can be sent; required in prod |
| `MSG91_TEMPLATE_ID` | api | DLT template ID of the OTP message | No OTP by SMS; required in prod |
| `MSG91_TEMPLATE_N05` | api, jobs | DLT template ID of N05, the deletion notice (notifications.md §2.1) | N05 isn't sent; required in prod |
| `SMS_APP_HASH` | api | Android SMS Retriever hash of the release signing key, sent in the OTP message | The message has no hash, so Android can't fill the code in; required in prod |
| `WHATSAPP_TOKEN` | api | WhatsApp Cloud API token (secret) | No OTP by WhatsApp |
| `WHATSAPP_PHONE_NUMBER_ID` | api | ID of the WhatsApp sending number | No OTP by WhatsApp |
| `WHATSAPP_TEMPLATE_NAME` | api | Name of the approved WhatsApp OTP template | No OTP by WhatsApp |
| `APPLE_TEAM_ID` | api | Apple developer team ID, part of App Attest's app ID | App Attest results aren't checked |
| `REVENUECAT_WEBHOOK_SECRET` | api | Shared secret RevenueCat sends with each event (secret) | Every event is refused with 401 |
| `EXPO_ACCESS_TOKEN` | jobs | Expo access token for sending push (secret) | Push is sent without a token |
| `POSTHOG_PERSONAL_API_KEY` | jobs | PostHog key with `person:write`, for deleting a member's analytics at erasure (CL 107 E38; secret) | PostHog deletion is off |
| `POSTHOG_PROJECT_ID` | jobs | PostHog Cloud EU project ID, used with that key | PostHog deletion is off |
| `POSTHOG_HOST` | jobs | PostHog's address | `https://eu.posthog.com` |

### 4.6 Tests and local work only

Test adapters, test numbers and the test clock are refused when `APP_ENV` is `staging` or `prod`, so Terraform sets none of these.

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `EXTERNAL_PROVIDERS` | api, jobs | `test` uses test adapters, `live` the real providers | `test` in `local` and `test`, otherwise `live` |
| `OTP_TEST_NUMBERS` | api | Comma-separated `+91` numbers that get a fixed code. Needs `OTP_TEST_CODE` | No test numbers |
| `OTP_TEST_CODE` | api | That 6-digit code. Needs `OTP_TEST_NUMBERS` | No test numbers |
| `TEST_CLOCK_OFFSET_DAYS` | api, jobs | Whole days (0 to 366) added to the time the api and jobs see | Real time |

### 4.7 Statement parser

It reads only these and `PORT`.

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `PARSER_MAX_UPLOAD_BYTES` | statement-parser | Largest PDF accepted | `10485760` (10 MB) |
| `PARSER_MAX_PAGES` | statement-parser | Most pages accepted (**Proposed**) | `50` |
| `PARSER_TIMEOUT_SECONDS` | statement-parser | A parse is stopped after this long (**Proposed**) | `20` |
| `PARSER_MAX_MEMORY_BYTES` | statement-parser | Memory one parse may use, on Linux (**Proposed**) | `1073741824` (1 GiB) |
| `CATEGORIES_PATH` | statement-parser | Path of the category dictionary. The Dockerfile sets it | `data/categories/v1/categories.json` in the repo |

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
- Public build-time values (API base URL, Sentry DSN, PostHog project key, environment name) are EAS environment variables per profile; nothing secret is bundled in the app. They are listed below. `EXPO_PUBLIC_APP_ENV=prod` at prebuild also makes the iOS build refuse plain HTTP to local addresses (`apps/mobile/plugins/with-store-ats.js`; conflict-log 107, M8); check the built app with `node e2e/sweeps/ios-info-plist.mjs <Info.plist as XML> --store`.
- An EAS Update reaches only builds whose native fingerprint matches, so a JavaScript update can't land on an incompatible binary ([cicd §6](cicd.md#6-mobileyml)).

Variables the app reads when it is built or when Metro starts:

| Variable | Services | Meaning | Default |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | mobile | Base URL of the api | `https://api.paisaroll.com` |
| `EXPO_PUBLIC_APP_ENV` | mobile | `local`, `staging` or `prod`: the environment Sentry and PostHog report, and whether iOS refuses plain HTTP. `local` also writes the app's log unmasked, so use it only with made-up accounts | Treated as not prod; Sentry reports `local` |
| `EXPO_PUBLIC_SENTRY_DSN` | mobile | Where the app reports crashes | Sentry off |
| `EXPO_PUBLIC_POSTHOG_KEY` | mobile | PostHog project key | PostHog off |
| `EXPO_PUBLIC_STORYBOOK_ENABLED` | mobile | `true` adds the component gallery (`pnpm --filter @paisaroll/mobile storybook`) | No gallery |
| `E2E_CLEARTEXT` | mobile | `1` at prebuild lets an Android end-to-end build use plain HTTP to the local stack. Never set it for a store build | HTTPS only |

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

The Compose stack in `infra/docker/compose.yml`:

| Service | Image | Notes |
|---|---|---|
| `postgres` | Postgres 17 | Volume for data; port 54320 on your computer |
| `migrate` | `api` image, `dist/migrate.js` | Runs once, then exits |
| `api` | `api` image | Test adapters on |
| `admin-api` | `api` image, `dist/admin.js` | There is no IAP locally, so every `/admin/*` call answers 401. To use the console, run `pnpm --filter @paisaroll/api exec tsx test/support/admin-dev.ts` instead: it serves the admin routes with made-up users and a stand-in for IAP |
| `admin-web` | `admin-web` image | |
| `statement-parser` | `statement-parser` image | Runs with `--read-only` like in the cloud (WS5) |

Commands:

```bash
docker compose -f infra/docker/compose.yml up -d --build --wait   # whole stack
pnpm dev:api | pnpm dev:admin | pnpm dev:mobile                   # live reload; see the README for the settings each needs
```

## 11. Open points

| Point | Owner |
|---|---|
| Project IDs and staging hostnames (Q11) | Owner |
| DNS host (Q7) | Owner |
| Admin sign-in mode (Q12) and the local admin identity stub | Owner, WS10 |
| Suffixed app IDs for non-store builds (§7) | WS3 |
| Parser sizing (Q10) | Owner, WS5 |
