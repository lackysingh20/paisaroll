# Conformance: consent and privacy

Lane R batch 3, 2026-12-23. Base `ws9/batch-9` at `8cbda8d`. Spec: `docs/compliance/consents.md`, `retention.md`, `dpdp.md`; `docs/engineering/auth-sessions.md`; `prd-v1.md` §10 (P-Consent, P-Privacy, export, delete); conflict log (CL) 37, 46, 59, 62, 64, 76, 77, 78, 88. Code: `apps/api/src/modules/consents`, `privacy`, `domain-privacy`, `config`, `metrics`, `core/auth.ts`, `jobs/privacy-requests.ts`, `admin/privacy.ts`; `apps/mobile/src/core/telemetry`, `features/you`, `features/intro`.

Status: **covered** · **added** (lane R) · **gap fixed** · **gap** · **open** (owner question).

## Consents

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| consents §5 | The live notice version per type is published in `GET /config` as `consent.<type>.version` | api `config/config-service.ts`; seed migration | api `config-billing.test.ts` | covered |
| consents §5 | Refuse a grant against an old **MAJOR** version; a MINOR change needs no re-consent; always accept a withdrawal | api `consents/consent-service.ts` refused any version but the exact live one | api `test/unit/consent-versions.test.ts` | **gap fixed** on `ws6/conf-consent` (MAJOR.MINOR versions; other formats still need an exact match) |
| consents §5 | A MAJOR bump shows the notice again at next open | not built (`WS-3.md` lists it) | — | gap (known) |
| consents §4.1, CL 37 | Sign-up needs `terms_privacy`, `account_updates` and the 18+ tick; `marketing` optional, never pre-ticked | api `auth/sign-in.ts` | api `sign-in.test.ts` | covered |
| consents §6 | Each ledger row stores type, version, install ID, app version, IP, time, locale, actor, surface, request ID | api `consents/consent-service.ts`, `consents/routes.ts` | api `sign-in.test.ts`, `account.test.ts` | covered |
| consents §6, §11 | Append-only: the app's database role may only INSERT into `consents` | No GRANT, REVOKE or trigger; one database user for api, admin and jobs | — | **gap**: question 2 |
| consents §1.5 | Each grant or withdrawal of an optional type is a new row | api `consents/routes.ts` | api `account.test.ts` | covered |
| consents §4.9, retention §7.1 | Withdrawing `account_updates` leads to deletion | api refuses only `terms_privacy`; admin refuses both; the app routes both to P-Delete | api `account.test.ts` (asserts 200 for `account_updates`) | open: question 3 (consents §2 says something else) |
| consents §7 | `reminders` off → no class N; service pushes continue | api `notifications/rules.ts` | api `notifications-dispatch.test.ts` (incl. batch 3 withdrawal test) | covered |
| consents §7, CL 78 | `analytics` off → PostHog opted out; no PostHog identity before opt-in; the user UUID is the only distinct ID | app `core/telemetry/TelemetryProvider.tsx`, `analytics.ts` | app `TelemetryProvider.test.tsx`, `analytics.test.ts` | covered |
| consents §7, retention §7.4 | The server deletes the PostHog person and events on withdrawal and at erasure | not built (nothing in the api calls PostHog) | — | **gap**: question 4 |
| CL 59 | Pre-sign-up counters hold the step and date only; no IP | api `metrics/routes.ts`; app telemetry | api `moments-funnel.test.ts`; app `TelemetryProvider.test.tsx` | covered |
| consents §4.4 | Parser corrections only with `parser_improvement`, with no user link | api `parser/routes.ts` | api `parser-corrections.test.ts` | covered |
| consents §4.5 | One `statement_processing` grant per upload, with the live version | api `statements/service.ts` | api `statements.test.ts` | covered |
| CL 64 | `marketing` sends nothing promotional | No sender reads `marketing`; the catalogue has no marketing kind | api `notifications-dispatch.test.ts` (unknown kinds fail) | covered |
| consents §8 | Staff record withdrawals only (`staff:<id>`), never grants | api `admin/privacy.ts` | api `admin-privacy-actions.test.ts` | covered |

## Deletion and the 30-day wait

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| CL 62, retention §7.2 | Day 0: switched off, sessions revoked, push tokens cleared; erasure due at 00:00 IST on day 30 | api `privacy/deletion-service.ts` | api `privacy-deletion.test.ts` | covered |
| retention §7.2 step 5 | Jobs and pushes skip a `deletion_scheduled` user, N05 aside | api `notifications/rules.ts`, producers | api `notifications-dispatch.test.ts` | covered |
| CL 76 | During the wait only `GET /me`, cancel and logout; everything else 403 `deletion_scheduled` | api `core/auth.ts`, `app.ts` | api `privacy-deletion.test.ts`, `privacy-export.test.ts` | covered |
| CL 62 | "Keep my account" cancels the deletion (api) | api `privacy/deletion-service.ts`, `privacy/routes.ts` | api `privacy-deletion.test.ts` | covered |
| CL 62, PRD §10 AC4, retention §7.5 | Signing in during the wait offers **Keep my account** / **Continue deleting** in the app | not built: nothing in the app calls `/privacy/delete/cancel` or handles `deletion_scheduled`; no screen is specified in `screens.md` | — | **gap**: question 1 |
| retention §7.3, CL 62 | Day-30 erasure: pseudonymised tombstone; the number is freed only then; fraud markers kept | api `privacy/erasure.ts`, `domain-privacy/erase.ts` | api `privacy-erasure.test.ts` | covered |
| retention §7.2, §7.3, §7.5 | The whole timeline: nothing changes during the wait, cancel on day 29, erased at 00:00 IST on day 30, markers go after 12 months, proof after 3 years | api `privacy/purge.ts` `purgeFraudMarkers` | api `deletion-timeline.test.ts` | **gap fixed**: markers were never deleted |
| retention §7.3 | Retried hourly; alert after 3 failures | api `jobs/privacy-requests.ts` exits non-zero on any failure; no failure count | — | open: question 6 |
| retention §10 | The phone's local database is wiped on day 0 | app `core/outbox/OutboxProvider.tsx` | — (no test for `account_deleted`) | covered in code; untested |

## Export

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| retention §8 | One export at a time; ready within 72 h; contents; no score fields | api `privacy/export-service.ts`, `export-document.ts` | api `privacy-export.test.ts` | covered |
| retention §8, CL 46 | Delivered in the app (N04); a fresh signed link of 15 minutes at most, never past expiry; file kept 7 days, then `expired` | api `privacy/export-service.ts`, `core/policy.ts` | api `privacy-export.test.ts`, `export-ready-notice.test.ts` | covered |
| CL 88 | Admin retry only for an export past due and still queued or processing | api `admin/privacy.ts` | api `admin-privacy-retry.test.ts` | covered |

## Retention

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| retention §3.1, §9 | OTP 30 days; sessions 30 days after they end; lockouts and rate limits 1 day | api `privacy/purge.ts`, `core/policy.ts` | api `retention-purge.test.ts` | covered |
| retention §3.1 | Devices 90 days; webhooks 90 days; export requests 1 year; deletion requests, audit and staff 3 years; consents 3 years after deletion | api `privacy/purge.ts` | api `retention-records.test.ts`, `staff-deactivated-at.test.ts` | covered |
| retention §3.2 | Notification log 90 days; entry tombstones purged after 90 days | not built (`retention.md` §12 says "Not yet") | — | gap (known) |
| CL 77 | Sentry from launch, scrubbed, no user ID before sign-in, IP not stored | app `core/telemetry/sentry.ts`, `scrub.ts` | app `scrub.test.ts`, `sentry.test.ts` | covered in the app; "IP not stored" also needs a Sentry project setting |
| CLAUDE.md §6.8 | No SMS, contacts or photo-library permission | app `app.json` requests none; `READ_MEDIA_IMAGES` blocked | — (no manifest guard; `READ_SMS` and `READ_CONTACTS` aren't in `blockedPermissions`) | covered; question 5 |

## Owner questions

1. **"Keep my account" in the app (high).** CL 62 and PRD §10 AC4 promise that signing in within 30 days offers Keep my account; the api is built (cancel, the CL 76 restricted session), but the app never offers it, and no screen for it is in `screens.md`. Today a user signing in during the wait hits 403 on every call. Recommendation: WS7/WS3 add the screen (retention §7.5's two buttons: Keep my account → `POST /privacy/delete/cancel`; Continue deleting → logout), with a `screens.md` entry first.
2. **Append-only consent ledger.** consents §6 says the app's database role may only INSERT into `consents`, but every service uses one database user, and the purge job must delete consents 3 years after deletion. Recommendation: a separate role for the purge job, and `REVOKE UPDATE, DELETE ON consents` from the app role (Terraform and a migration, orchestrator-owned), with the consents §11 test.
3. **Withdrawing `account_updates`.** consents §2 says withdrawing it "stops non-OTP SMS/WhatsApp" (Proposed); §4.9 and retention §7.1 say it leads to deletion. The app and admin follow §4.9; the user api accepts the withdrawal. Recommendation: follow §4.9 (it is a required consent), refuse the withdrawal in the api as for `terms_privacy`, and fix §2. This changes `account.test.ts`'s expectation, so it needs your OK.
4. **PostHog deletion.** Nothing deletes a user's PostHog person or events on withdrawal or at erasure (consents §7, retention §7.4). Recommendation: add a processor step to erasure and to the analytics withdrawal that calls PostHog's deletion API (needs a server key, which goes through the environment's secrets, not the repo).
5. **Permission guard.** Recommendation: add `READ_SMS`, `RECEIVE_SMS`, `READ_CONTACTS` and `READ_MEDIA_IMAGES` to `blockedPermissions`, with a test that reads `app.json`, so a library can't add them later.
6. **Erasure failures.** "Alert after 3 failures" has no mechanism; the job exits non-zero on any failure. Recommendation: count failures per request and alert on the third (or state that the Cloud Run job's failure alert is the mechanism).
