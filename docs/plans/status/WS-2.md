# WS-2 status: Backend platform

_Branch `ws2/retention-purge` · updated 2026-12-16_

## Milestone

**M1 Core and sign-in: merged into `main` (2026-12-07).** Detail below.
**Review follow-ups (STATUS.md, WS2 row): DONE_WITH_CONCERNS (2026-12-10).** All built and tested. The concerns are the WS4 requests below: DB TLS settings and pinned phone keys. Staging won't start with `DB_SSL=require` until they land.
**Pass 2 platform routes: DONE (2026-12-11).** Moments, funnel counters, the web deletion page, the new consent types, `ageConfirmed`, `deletionScheduledFor`.
**M2 Privacy, config and billing: DONE_WITH_CONCERNS (2026-12-11), except the data export.**
- Built: deletion with the 30-day wait, the restricted session (owner's Q1), WS6's under-18 hook (the release blocker), the erasure job, `GET /config`, entitlements, the inert RevenueCat webhook, the partner types, worker OIDC, and WS10's R-2.
- Not built: the export (`POST /privacy/export`, `GET /privacy/export/{id}`). It needs the `exports` bucket (request W3) and is next.
- Concerns: the contract requests C1–C5 below, and N05 not sent yet (it waits on WS6, Q3).
**Restart pass (2026-12-12): DONE.** `main` merged (`1d16084`, `22d417a`). The STATUS.md log-leak item: the `errorFields` fix was already on this branch, and the jobs entry had a second path, now closed (below). R-2 and the under-18 hook are unchanged. Merged into `main` as `1aed21c` (owner's OK).
**R-2 live wiring (2026-12-14): DONE.** With WS10 on `main` (`56b111f`), admin-api serves the admin routes (below). Merged into `main` as `77ed668` (owner's OK).
**Data export and N05 (2026-12-14): DONE_WITH_CONCERNS.** `main` merged (fast-forward to `f622ab5`), then `2cae49d` (export) and `c2f6048` (N05). Not merged; waiting for the owner's verification and OK. The concerns: the bucket (W3) and the N05 template (W5) aren't in Terraform yet, WS6's notice functions don't exist yet, and the PROPOSED values below need sign-off.

## Test clock (2026-12-17, WS9 request, done by the orchestrator)

- **What:** `TEST_CLOCK_OFFSET_DAYS`, read by the api and the jobs (`core/env.ts`), adds whole days (0–366, PROPOSED) to `deps.clock` (`offsetClock`, `core/clock.ts`). Admin-api and the worker keep the real clock.
- **Guard:** refused unless test adapters, the same rule as the OTP test numbers, so staging and prod fail at start. Empty means unset, like every optional setting.
- **No route:** moving time is a restart with a new value. The local Compose stack passes it through (`infra/docker/compose.yml`); a job runs with `docker compose run --rm api dist/jobs.js <name>`.
- **Tests:** `test/unit/test-clock.test.ts` (6). Two mutations caught: dropping the guard, ignoring the offset. Integration callers build config without it, so their clocks are unchanged.
- **Unblocks:** J7, J8, J18 and the later steps of J4 and J16 (journey-coverage.md), once WS4's nightly job can run a step between two flows.

## Retention purge (2026-12-16, found by WS9)

- **Gap:** nothing deleted expired `otp_requests`, `sessions`, `otp_lockouts` or `rate_limits` rows, though retention.md §3.1 sets periods for each and §12 lists the purge test. `rate_limits` gains a row per key per window (the sync push limit alone adds one per active user per minute), so the table grows without bound, and its keys are pseudonymous personal data.
- **Built:** `modules/privacy/purge.ts`, run last in the hourly `privacy-requests` job: OTP requests after 30 days; sessions 30 days after expiry or revocation; lockouts and rate-limit windows a day after they ended. Periods in `core/policy.ts` `RETENTION_POLICY` (**PROPOSED**, as in retention.md). The job logs the four counts.
- **Guard:** the purge deletes `rate_limits` by window start, so `enforceLimit` now refuses a window longer than a day (the longest in use, the IST day).
- **Why not a new job:** `app.test.ts` pins `JOB_NAMES` at 9, and a new job also needs WS4's Terraform schedule. Moving it to its own job is a test edit for the owner to approve.
- **Not covered yet:** retention.md's other periods (inactive `devices` after 90 days, `webhook_events` after 90 days, `privacy_requests` after 1 and 3 years, `audit_log` after 3 years, consents 3 years after deletion).
- Evidence: unit `rate-limit-window.test.ts` 2/2; integration `retention-purge.test.ts` 5/5, red first (module missing), and two mutations caught (rate-limit cutoff without the window length; sessions deleted at expiry).

## Load-test seed (2026-12-16, WS9 request)

Staging refuses the OTP test adapter, so the k6 signed-in mix gets its users another way (owner's choice, 2026-12-16).
- `src/modules/loadtest/seed.ts` and a sixth entry, `dist/load-seed.js <count> <file | gs://bucket/name>`. It creates or reuses synthetic users, sets up their trackers, records the sign-up consents as `system`, and issues one session each. No route.
- Numbers start `+915`: no Indian mobile has them, and the contracts' `Phone` refuses them. Refused when `APP_ENV` is prod. Tokens never reach a log. **PROPOSED:** the 5,000 cap and the ₹50,000 salary.
- Tests: 4 unit, 3 integration. Mutation checks (prod guard removed, a real `+919` prefix, no tracker setup) each failed a test. Full integration suite on a local Postgres 16: 764 of 764.
- Local run: the built entry seeded 50 users, the api served k6's signed-in mix at 500 a second for 20 s with 0 failed. With `APP_ENV=prod` it exits 1 and writes nothing.
- **WS4 request:** a staging-only Cloud Run job for `load-seed` with the api's secrets, and a private bucket for its output with a 1-day lifecycle.

## OTP test numbers (2026-12-16, WS9 request)

testing.md §6: listed test numbers get a fixed code, so Maestro flows and the k6 seed can sign in.
- `OTP_TEST_NUMBERS` (comma-separated, `+91` and 10 digits) and `OTP_TEST_CODE` (6 digits) in `core/env.ts`. Both or neither. Refused unless the providers are `test`, so never in staging or prod.
- `issueOtp` uses the fixed code for a listed number. Every limit, lockout and the send itself are unchanged.
- The local Compose stack lists `+919000000001` to `+919000000003` with code `246810`. Its test adapter sends no SMS.
- Tests: 4 in `test/unit/env.test.ts`, 3 in `test/integration/otp-test-numbers.test.ts`. **PROPOSED:** the numbers and the code.

## Data export and N05 (2026-12-14)

The owner chose, on 2026-12-14: draft the level explanation and the processor list, both labelled Proposed; a repeat request returns the open export; build WS2's half of N04/N05 with hooks; and check the signer against Google's conformance cases.

**Export** (`2cae49d`; ADR 0202):

| Part | What |
|---|---|
| `POST /privacy/export` | A fresh `export` code from the same install. Queues the request, due `export.ready_hours` (72) later, with an audit row (`privacy.export_requested`). While one is queued, or ready and in its window, the same one comes back with `202` (PQ-50, PROPOSED). Refused with `403 deletion_scheduled` during the deletion wait |
| `GET /privacy/export/{id}` | The caller's own request only (`404` otherwise). While ready, a fresh V4 signed link, 15 minutes (PROPOSED), never past the file's expiry, never stored. Past `downloadExpiresAt` it reads `expired` at once |
| Job | `privacy-requests` runs erasure, then exports. Exports: delete files past `export.download_days` (7), or whose account was erased; then build each queued one in one transaction (`SKIP LOCKED`, upload, `ready`, audit `privacy.export_ready`, then the N04 hook). A failure stays queued for the next run and the run exits 1. With no `EXPORTS_BUCKET`, it logs `exports_not_configured` and exits 1 |
| File | `paisaroll-data.json`, built field by field (`export-document.ts`): profile with masked phone, money identity history with the explanation in words, quiz answers, plans, tracker, balances, entries, no-spend days, category changes, goals (deposits, milestones), bills (months), statement rows, coins, freezes, themes, streak, badges, referrals (no friend details), check-ins, monthly reads, insights shown, moments, notification preferences and history, consent history, devices, Plus, privacy requests, processors. Never `assessments.internal` or `moneyTypeProof`. Left out, with the reason in the file: `sessions`, `sync_events`, `audit_log` |
| Storage | `ExportStore` port in `core/storage.ts`. The live adapter uses `fetch` only: the GCS JSON API, IAM `signBlob`, and the metadata server's token and email (`core/gcp.ts`; Play Integrity now shares the token helper). Tests use `test/support/export-store.ts` |

**N05** (`c2f6048`):
- `sendSms(deps, { userId, template, vars })` in `core/sms.ts`. Only `core` decrypts the number (WS6's ask a), and an erased account is refused. It uses MSG91's flow API with `MSG91_TEMPLATE_N05`, and a test adapter in local and test only.
- `deps.deletionNotice(deps, userId, { scheduledFor })` is called after commit by every deletion start: app, web page and the under-18 rule. It runs once per new request, and a failed notice is logged (`deletion_notice_failed`), never failing the request. The default logs `deletion_notice_unwired` until WS6's function is plugged in.
- `pendingDeletion(db, userId)` from `modules/privacy` (WS6's ask b) gives the date, or null once the deletion is cancelled or erased.
- Jobs read `EXTERNAL_PROVIDERS`, `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_N05` too, for WS6's dispatcher. Test adapters are refused in staging and prod, as for the api.

**Tests:** `unit/storage.test.ts` (Google's 7 path-style V4 cases, byte for byte, plus the adapter), `integration/privacy-export.test.ts` (13), `unit/sms.test.ts`, `integration/privacy-notice.test.ts`.
- Mutation checks, each turning a test red: putting `assessments.internal` in the file; dropping the query sort in the signer; dropping the owner check on `GET`; keeping an erased account's file; notifying on a repeat request; letting a notice failure throw; sending SMS to an erased account.
- One mutation first stayed green (the erased-file test set its window after the build); the test was fixed and then went red.

**Tests changed, not only added** (for the reviewer):
- `privacy-erasure.test.ts`: `jobDeps()` builds its config with the new `testJobsConfig()` instead of copying fields by hand. Its assertions are unchanged.
- `support/harness.ts`: new `exportStore` and `deletionNotice` options.
- `startDeletion` now returns `{ row, created }`; its only callers are WS2's.

Evidence, run after the last change (Testcontainers Postgres 17):

```
$ pnpm exec prettier --check apps/api          # All matched files use Prettier code style!
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  44 passed (44)
@paisaroll/api:test:       Tests  635 passed (635)
 Tasks:    4 successful, 4 total
$ node dist/server.js        # APP_ENV=local, database unreachable
GET /health -> {"status":"ok"}
$ APP_ENV=prod EXTERNAL_PROVIDERS=test node dist/jobs.js privacy-requests
{"severity":"ERROR","message":"job failed","code":"job_failed","job":"privacy-requests","err_type":"EnvError",…}
$ APP_ENV=local EXPORTS_BUCKET=pr-exports node dist/jobs.js privacy-requests   # database unreachable
{"severity":"ERROR",…,"err_cause_code":"ECONNREFUSED",…}
```

## R-2 live wiring (2026-12-14)

- `entrypoints/admin.ts` mounts WS10's routes: `createAdminApp(deps, createAdminRoutes({ ...deps, iap }))`, with `iap` from `createIapVerifier({ audience: config.iapAudience, clock })`.
- `app.ts`: `createAdminApp`'s optional routes are typed as WS10's `AdminRouter`, whose context adds `staff`. Hono's `route()` takes either.
- New `test/integration/admin-entry.test.ts` starts the real entry file with `tsx` and admin-api's env (no JWT or OTP keys) against the Testcontainers database.
  - `GET /admin/me` with no IAP header → `401 unauthorized`, with a `requestId`. Before the wiring it was 404 (seen red first).
  - `/health` → 200; a path nothing serves → 404.
  - A signed-in 200 can't be tested through the real entry, because it verifies against Google's live keys. WS10's own tests cover the handlers.

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  25 passed (25)
@paisaroll/api:test:       Tests  450 passed (450)
 Tasks:    4 successful, 4 total
```

## Restart pass (2026-12-12)

| Item | State |
|---|---|
| Log leak: `errorFields` (STATUS.md, WS2 row) | Built on 2026-12-10 (`8a98c5c`), not yet on `main`. Rechecked: putting `err.stack` back turns 3 tests red |
| Log leak: the jobs entry | **New fix.** `entrypoints/jobs.ts` ran `await jobs[name]()` with nothing around it, so a job that threw got Node's own crash print: the message (Drizzle's SQL and every bound value) and the cause's `detail`. Reproduced with a `DrizzleQueryError`. Now `jobs/run.ts` `runJob` catches it, writes one `job_failed` line through `errorFields` and exits 1. A job's own non-zero exit code (privacy-requests) is kept. An unknown name still exits 2 |
| R-2 (WS10) | Items 1–4 built. The `createAdminRoutes` mount waited on WS10's branch; live since 2026-12-14 (below) |
| Under-18 hook (WS6) | `requestDeletion(deps, userId, 'under_18')` matches WS6's placeholder on `ws6/backend-domain` (`9d899c0`) and its one caller. The wiring is the one-line re-export in the WS6 notes below |
| Trivy HIGH findings (relayed by WS7) | Not WS2's files. api: bump the distroless digest in `apps/api/Dockerfile` (WS4). Bumped, it scans clean with CI's pinned Trivy. The parser's findings are WS5's. Detail in the shared notes, `WS2-trivy-image-cves.md` |

Tests added: `test/unit/jobs-run.test.ts` (3). Changing `runJob` to log `String(err)` turns the first one red.

Evidence (after the merge and the fix; Testcontainers Postgres 17):

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  20 passed (20)
@paisaroll/api:test:       Tests  329 passed (329)
 Tasks:    4 successful, 4 total

$ node dist/jobs.js privacy-requests   # database unreachable
{"severity":"ERROR","message":"job failed","code":"job_failed","job":"privacy-requests","err_type":"Error","err_cause_type":"Error","err_cause_code":"ECONNREFUSED","stack":"    at NodePgPreparedQuery…"}
exit=1
$ node dist/jobs.js nope    -> {"severity":"ERROR","message":"unknown job",…}  exit=2
$ node dist/jobs.js coins   -> {"severity":"WARNING","message":"job has no handler yet",…}  exit=0
```

## Review follow-ups (2026-12-10)

| Follow-up | What changed |
|---|---|
| `errorFields` logged `err.stack` | `core/logger.ts`: type, code and the cause's SQLSTATE, plus stack frames only. The message is cut off by its own header, and a stack whose header doesn't match is dropped. A test builds a real Drizzle failed-query error whose params carry a phone number, email, name and IP, and checks both the helper and the 500 log line |
| Semgrep: GCM tag length | `core/crypto.ts`: `authTagLength: 16` on the decipher and the cipher |
| Semgrep: TLS bypass, DB `verify-full` | `core/env.ts`: `DB_SSL` is `verify-full` (default) or `disable`; `require` is refused. `DB_CA_CERT` is required for `verify-full`; `DB_SSL_SERVERNAME` is optional. ADR 0201 |
| Verify accepts only the sign-up consents | `terms_privacy`, `account_updates` and `marketing`. Anything else is `400 invalid_request`, checked before the code is touched. Following pass 2, consents, the 18+ tick and an invite code from an *existing* user are ignored (M1 recorded consents) |
| Refresh lost-response grace window | `session-service.ts`: same install, active device, within 60 s (PROPOSED, `SESSION_POLICY.refreshRetryWindowMs`), and no newer token used yet. The unused successor is revoked (`refresh_retry`) and a new token is issued in the family. Edge tested at 60 s and 60 s + 1 ms. ADR 0200 updated |
| Attestation after commit | `sign-in.ts`: verify and store run in one try/catch, within a 3 s budget (PROPOSED, `ATTESTATION_POLICY`). A late answer is dropped and the device stays `unverified` |
| Pin the phone key secret versions | Terraform is WS4's. Raised below (request W2), reasons in ADR 0201 |
| `users.status` at sign-in | `deletion_scheduled` signs in and gets `Me.deletionScheduledFor` (also on `GET /me`). A `deleted` account can't be found by number: its HMAC is replaced at erasure (M2 job) |
| 429 on refresh, 503 `config_unavailable` | Already in the pass 2 contract. Nothing to raise |
| (pass 2) Error bodies | `retryAfterSeconds` (same as `Retry-After`) and `attemptsLeft` on `otp_invalid`. `AppError.code` is typed as the contract's `ErrorCode` |
| (pass 2) Ledger fields | Every consent row records `locale`, `actor` (`user`), `surface` (`app`) and `request_id` |
| (pass 2) `ageConfirmed` | Required of new users, checked after `consents_required`: `400 age_confirmation_required`, and the code stays valid |

**Tests changed, not only added** (for the reviewer):
- `test/app.test.ts`: the DB settings test pinned `require` → `rejectUnauthorized: false`, the behaviour this follow-up removes. It was replaced by four tests of the new contract.
- `sign-in.test.ts`, the reuse test: it now waits 61 s before reusing. Its old scenario (the same install re-sending at once, with the successor unused) is the grace case by design. Its assertions are unchanged.
- The verify helpers in `harness.ts`, `otp.test.ts` and `sign-in.test.ts` now send `ageConfirmed: true`, as the contract requires.

Mutation checks: removing the error-body extras, or the attestation budget, turns the new tests red.

Evidence:

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  13 passed (13)
@paisaroll/api:test:       Tests  275 passed (275)
 Tasks:    3 successful, 3 total

$ semgrep scan --config p/default --error apps/api/src   # CI's pinned image
(no findings; before: gcm-no-tag-length in core/crypto.ts, bypass-tls-verification in core/env.ts)

$ verify-full against Postgres 17 with TLS (test CA, cert SAN DNS:abc123.asia-south1.sql.goog), DB_HOST=127.0.0.1
right CA + right servername -> connected, ssl = true
right CA, no servername (IP host) -> refused: Hostname/IP does not match certificate's altnames
right CA + wrong servername -> refused: Host: evil.example.com. is not in the cert's altnames
wrong CA -> refused: unable to verify the first certificate
```

Orchestrator commit `7112e2b` (the `PUBLIC` list in `authz.test.ts`): reviewed, no objection. It matches the contract and `api.md` §5.

## Pass 2 routes and M2 (2026-12-11)

Commits `09dd015` (OTP issuing split out), `bbdddcd` (deletion), `6acddc7` (config and billing), `850398c` (admin-api and worker). `main` merged at `cb65a32` (contract `f2abf14` with `deletion_scheduled`).

| Item | What was built |
|---|---|
| App deletion | `POST /privacy/delete`: needs a fresh `delete` code from the same install. Day 0 (retention §7.2): request row due **00:00 IST on day 30** (C3, PROPOSED), `users.status = deletion_scheduled`, every session revoked, devices inactive with push tokens cleared, an audit row (`privacy.deletion_requested`: surface, reason, request ids, no personal data). Idempotent while one is waiting |
| Keep my account | `POST /privacy/delete/cancel`: back to `active`, the request is `cancelled`, audited. `404` when nothing is waiting |
| Restricted session (Q1, owner) | While `deletion_scheduled`, the session may only call `GET /me`, `POST /privacy/delete/cancel` and `POST /auth/logout`. Everything else is `403 deletion_scheduled`, including `POST /auth/otp/send` sent with that token. A refreshed token stays restricted. The allow-list lives in `core/auth.ts` |
| Web deletion page | `POST /web/privacy/delete/otp`: the same answer for any number, the same limits and lockouts as sign-in, and a code goes out only when the number has an account. `POST /web/privacy/delete`: only a code sent by the web page works (`install_id` null), never one sent to the app. A matching guess for a number with no account is `410`. Recorded with surface `web`. CORS answers only `https://paisaroll.com`, and only on `/web/*` |
| WS6 under-18 hook (release blocker) | `requestDeletion(deps, userId, 'under_18')` in `modules/privacy`, with the same signature as WS6's placeholder. It runs in its own transaction, with surface `system` and reason `under_18` |
| Erasure job | `privacy-requests` (registry wired; `jobs.ts privacy-requests`): one transaction per due account, user row locked (`SKIP LOCKED`), status checked again. Order:<br>1. fraud markers for the old `phone_hmac` and every install, 12 months (PROPOSED);<br>2. every user-owned row deleted (27 tables);<br>3. `referrals.coin_entry_id` nulled where it pointed at the erased coins;<br>4. `users` pseudonymised: name and email null, random phone ciphertext and HMAC, new referral code, `referred_by` null, `deleted`.<br>Consents, referrals, the audit log and privacy requests are kept. A failed account is logged and retried next run; the run exits non-zero. A guard test compares the erase and keep lists with every foreign key to `users`, and every `*user_id` column, in the migrated database |
| `GET /config` | Highest `app_config` version, `Cache-Control: public, max-age=300` (PROPOSED, `CONFIG_POLICY`), a missing flag reads as off, `503 config_unavailable` when nothing is published |
| `GET /entitlements` | The caller's own row (or none / inactive) plus `plusEnabled` from config. No config means Plus is off |
| RevenueCat webhook (Q4) | Shared secret compared in constant time. Every call is `401` until `REVENUECAT_WEBHOOK_SECRET` exists. Each event id is recorded once in `webhook_events` and left unprocessed (`processed_at` null) so it can be replayed later; no entitlement changes. `SubscriberSource` is the re-fetch interface; the live adapter comes with Plus |
| Partner types | `modules/partners`: `CreditBureauAdapter`, `LenderAdapter`, `CardOffersAdapter`. Types only; the credit report stays opaque until Phase 2 defines it |
| Worker OIDC | Every worker route but `/health` needs a Google-signed RS256 ID token. Checks: `aud` = `TASKS_WORKER_URL`, `email` = `TASKS_INVOKER_SA`, `email_verified`, `iss`, `exp`/`iat` with 30 s skew. `node:crypto` against Google's JWKS, refetched for an unknown key at most once a minute, failing closed. `readWorkerConfig` |
| R-2 (WS10) | `readAdminConfig` (phone keys, `IAP_AUDIENCE`, Sentry; no JWT or OTP key), `buildAdminDeps`, `createAdminApp(deps, adminRoutes?)` with request context and error handler, the admin entry file, and `clearOtpLockout(tx, phoneHmac, now)` (clears the lock and the 15-minute wrong-code count, under the per-number lock) |

**Tests changed, not only added** (for the reviewer):
- `test/app.test.ts`:
  - `createAdminApp` and `createWorkerApp` now take their dependencies.
  - Their 404 bodies now carry `requestId`, as the api's do, since both have the request context.
  - The `/healthz` request sends a token, because the worker checks one before routing. The assertion (404 `not_found`) is unchanged.
- `test/support/harness.ts`: `useHarness({ env })` passes extra env to the config (for the webhook secret).

Mutation checks, each turning its test red:
- dropping the wrong-count reset from `clearOtpLockout`;
- dropping the `deletion_scheduled` check from the auth guard;
- dropping one table from the erase list (the guard test).

Evidence, run after the last change:

```
$ pnpm exec prettier --check apps/api                      # clean
$ pnpm turbo run lint typecheck build --filter=@paisaroll/api --force
 Tasks:    3 successful, 3 total
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  19 passed (19)        # unit + integration (Testcontainers, Postgres 17)
@paisaroll/api:test:       Tests  326 passed (326)
 Tasks:    4 successful, 4 total
$ node dist/admin.js; node dist/worker.js                  # with their env
admin /health -> {"status":"ok"}; admin /nope -> 404 with requestId
worker /health -> {"status":"ok"}; worker POST /tasks/x without a token -> 401
```

## M1 detail (merged)


All under `apps/api` unless noted. Decisions: ADR 0200.

| Step | What |
|---|---|
| 1 Config | `core/env.ts`: zod parse at start. Fails fast with `{"severity":"CRITICAL"}` naming bad settings, never values. Covers the WS4 contract names plus the additions listed under Requests. |
| 2 Logging, errors | `core/logger.ts` (pino): Cloud Logging `severity`/`message`/`time`, `logging.googleapis.com/trace` + `spanId` from `traceparent` or `X-Cloud-Trace-Context`, and `request_id`, returned as `X-Request-Id` and `error.requestId`. Redaction paths for phone, otp, nested code, tokens, email, name, IP and auth headers. `core/http.ts`: one error handler mapping everything to `ErrorResponse`. |
| 3 Crypto | `core/crypto.ts`: AES-256-GCM `phone_enc` with key id and rotation ring; HMAC `phone_hmac`; CSPRNG 6-digit OTP, HMAC-hashed, constant-time compare; 32-byte base64url refresh tokens stored as SHA-256; referral codes. `core/jwt.ts`: HS256 with previous-key verification. |
| 4 OTP sign-in | `modules/auth`: `/auth/otp/send`, `/auth/otp/verify`. All SH-BRD §4.2 limits, enforced on the server. New users need both consents, and each consent row stores user, type, version, time, install id, app version and IP. Users are created with a referral code, and `referred_by` is set from a valid code. Adapters: MSG91 (v5 flow), WhatsApp (auth template, copy-code) and a test adapter, which production config refuses. |
| 5 Sessions | `/auth/refresh` rotates with reuse detection, which revokes the family and writes `audit_log`. `/auth/logout`. One active device. `checkCode` handles OTP proofs (used by `/me/phone`; M2 reuses it for export and delete). |
| 6 Attestation | `modules/devices`: `AttestationVerifier` with Play Integrity (REST decode plus verdict checks), App Attest (chain to Apple's pinned root, nonce, key id, RP ID, counter, AAGUID) and a test stub. The result is stored on `devices` and never blocks sign-in. |
| 7 Account | `GET/PATCH /me`, `POST /me/phone`, `GET /consents`, `PUT /consents/{type}`, `GET /devices`, `PUT /devices/push-token`. |
| 8 Rate limits | Per number via `otp_requests` (sliding). Per device and per IP via `rate_limits` (fixed windows, hashed keys) on send, verify and refresh. |
| 9 Tests | 146 tests: 61 unit and 85 integration on Testcontainers Postgres 17 with the real migrations. Every limit is tested at its edge. The authz matrix covers every secured contract route, including the M2 ones. IDOR cases, contract checks on every response (extra fields fail), and a redaction test over a whole sign-in. |

Evidence, run after the last change:

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api
@paisaroll/api:test:  Test Files  12 passed (12)
@paisaroll/api:test:       Tests  146 passed (146)
 Tasks:    4 successful, 4 total

$ node dist/migrate.js && node dist/server.js   # local Postgres 17, APP_ENV=local
{"severity":"INFO","message":"migrations applied"}
GET /health → HTTP/1.1 200 OK {"status":"ok"}
POST /auth/otp/send → 202 {"otpRequestId":"…","channel":"sms","expiresInSeconds":300,"resendAfterSeconds":30}
GET /me → 401 {"error":{"code":"unauthorized","message":"Please sign in to continue.","requestId":"…"}}

$ APP_ENV=prod EXTERNAL_PROVIDERS=test … node dist/server.js
{"severity":"CRITICAL","message":"Invalid environment. EXTERNAL_PROVIDERS: test adapters are refused when APP_ENV is prod"}  (exit 1)
```

Mutation check: breaking App Attest's nonce check or the JWT expiry edge turns the matching tests red.

## WS4 environment contract: confirmed, with additions

I confirm `db_env`, `common_env`, `tasks_env` and `secret_env` as written. The api reads:
- `DB_*`, `APP_ENV` (`local|test|staging|prod`), `LOG_LEVEL`, `GCP_PROJECT_ID` (trace field), `K_REVISION` (set by Cloud Run)
- `TASKS_*`, `STATEMENT_PARSER_URL`
- the secrets listed in `secret_env.api`

Additions are under Requests (WS4).

## Next

1. The owner verifies and merges `ws2/platform-m2` (`c2f6048`).
2. When WS6's notifications module lands, wire it into `core/deps.ts` (WS2's file, two lines): `deletionNotice: sendDeletionNotice` in `buildDeps`, and N04 as `exportReadyNotice` in `buildJobDeps`.
3. When W3 exists: one real export in staging (upload, signed link, download, expiry).

## Blocked

- Nothing blocks the code. Live exports wait on W3 (the bucket), and the live N05 SMS waits on W5 and the DLT template (D14).

## Open questions (for the orchestrator to move to `open-questions.md`)

M1 questions 1–3 stand. Q1–Q4 of 2026-12-10 are answered:
- **Q1 (owner):** (a) restricted session, `403 deletion_scheduled`. Built.
- **Q2:** (a) JSON in an `exports` bucket, signed URL via `signBlob`. Next.
- **Q3:** (a) WS6 sends N05 with my SMS adapter. Next, with WS6.
- **Q4:** (a) inert, with the interface. Built.

**PROPOSED values added (2026-12-14, export):**
- download link 15 minutes (`PRIVACY_POLICY.exportLinkSeconds`);
- a repeat request while one is queued, or ready and in its window, returns it;
- the level explanation (`LEVEL_EXPLAINED`) and the processor list (`PROCESSORS`) in `export-document.ts`: product and counsel to approve the words;
- left out of the file: `sessions`, `sync_events`, `audit_log` and `monthly_summaries.money_type_proof`;
- the consent history in the file includes the install id and IP each consent was given from (consents.md §6 stores them); counsel to confirm.

**PROPOSED values added:**
- `CONFIG_POLICY.cacheSeconds` 300;
- `PRIVACY_POLICY.fraudMarkerDays` 365;
- erasure due at 00:00 IST on day 30;
- erasure batch of 100 accounts per run.

## Requests

M1's contract and schema requests 1–6 are done in pass 2. M1's WS4 requests: 7 (`OTP_HMAC_KEY`) is done; 8–10 stand. Root-config request 11 was accepted at the merge.

**Contract and docs (orchestrator, `contract-change`):**
- **C1. `403` on the secured routes.** The restricted session refuses every secured route with `403 deletion_scheduled`, but most secured routes declare no `403`. The same goes for `POST /auth/otp/send` when a waiting account's token is sent. Proposal: add `403` through the shared bearer-route helper. Until then the tests check the error body directly, not with `expectContract`.
- **C2.** `PUT /consents/{type}` can return `503 config_unavailable` but doesn't declare `503`.
- **C3.** `POST /privacy/delete` declares `409`, which nothing returns now: a waiting account gets `403 deletion_scheduled` first. Keep or drop?
- **C4. Conflict, retention §3.2 vs the schema.** §3.2 says a deleted user's side of a referral becomes a null reference, but `referrals.referrer_id` and `friend_id` are `NOT NULL`. Built:
  - the referral row stays and points at the pseudonymised `users` row, which holds no personal data;
  - only `coin_entry_id` is nulled, when it pointed at the erased user's coins.

  Either §3.2 changes to say this, or the columns become nullable (schema change).
- **C5. retention §7.5 C3.** `scheduledFor` is 00:00 IST on day 30 as proposed, which is less than 30 × 24 h after the request. `DeletionRequest.scheduledFor`'s description ("30 days after the request") could say "00:00 IST on day 30".
- **D1.** `docs/engineering/security.md` §5 (Database row) and `docs/infra/environments.md` (the `DB_SSL` row) still say `require`. Change them to `verify-full` with `DB_CA_CERT` and `DB_SSL_SERVERNAME` (ADR 0201).
- **D2.** `docs/engineering/adr/README.md`'s index doesn't list ADRs 0200 or 0201.
- **C6. `POST /privacy/export` declares `409`**, which nothing returns: a repeat request gets the open one with `202` (owner's choice, 2026-12-14). Keep or drop?
- **D4. retention §8.** The Build row proposes a ZIP with `entries.csv`; the Q2 ruling made it one JSON file, `paisaroll-data.json`. The Delivery row could add the 15-minute link. dpdp.md D17's acceptance says "every user-linked table": the file leaves out `sessions`, `sync_events` and `audit_log`, with reasons (ADR 0202).
- **D5. THIRD-PARTY-NOTICES.md.** `apps/api/test/fixtures/gcs-v4-signatures.json` holds 7 cases from `googleapis/conformance-tests` (Apache-2.0, Copyright Google LLC). The source and licence are in the file; the notices file should list it.
- **D3.** `api.md` and retention §7 don't mention yet that the web deletion routes answer CORS only for `https://paisaroll.com`, or that worker routes need the OIDC token. One line each.

**WS4 (env contract and Terraform):**
- **W1. DB TLS (ADR 0201).**
  - Set `DB_SSL=verify-full` and `DB_CA_CERT`, the instance's server CA in PEM, in staging and prod.
  - Choose the Cloud SQL server CA mode, and set `DB_SSL_SERVERNAME` to a name its server certificate carries.
  - Until then the api refuses `DB_SSL=require` at start.
  - `infra/docker/compose.yml` already uses `disable`.
- **W2. Pin `phone-hmac-key` and `phone-encryption-key`** to explicit secret versions in `modules/cloud-run-service` and `modules/cloud-run-job` (today `version = "latest"`), until a re-key job exists (ADR 0201).
- **W3. `exports` bucket (Q2 ruling; updated 2026-12-14).**
  - asia-south1, uniform bucket-level access, public access prevention enforced.
  - Lifecycle: delete objects after 8 days (`export.download_days` 7, plus a day of margin).
  - The jobs service account may create **and delete** objects (the job deletes expired and erased accounts' files).
  - The api service account may read them and sign URLs with `signBlob` on itself (`roles/iam.serviceAccountTokenCreator`).
  - A plain env var `EXPORTS_BUCKET` for api and jobs. Without it, exports stay queued and the job exits 1.
- **W5. N05 SMS (Q3 ruling).**
  - api: a plain env var `MSG91_TEMPLATE_N05`, the DLT template id for N05 (notifications.md §2.1).
  - jobs: `MSG91_TEMPLATE_N05` and the `MSG91_AUTH_KEY` secret, for WS6's dispatcher. `EXTERNAL_PROVIDERS` defaults to `live` in staging and prod.
- **W4. `privacy-requests` job alerting.** The job exits non-zero when any account fails, and retries next hour. Alert after 3 failed runs in a row (retention §7.3, PROPOSED).
- **Note:** admin-api reads `IAP_AUDIENCE` as Terraform already sets it, and the worker reads `TASKS_WORKER_URL` and `TASKS_INVOKER_SA` from `tasks_env`. Nothing new is needed for either.

**Notes for other workstreams:**
- **WS6:**
  - **Under-18 hook (release blocker):** replace the placeholder body in `modules/assessment/deletion-hook.ts` with `export { requestDeletion } from '../privacy';`. The signature is the same, and it returns the `DeletionRequest` body (ignore it if you like). It revokes the caller's sessions, so the app's next call after your `422 under_18` gets `401`.
  - **Jobs** must skip `deletion_scheduled` users (retention §7.2 step 5), except N05.
  - **Job errors:** a handler may simply throw. `runJob` logs it safely (`job_failed`) and exits 1. Don't log an error yourself with anything but `errorFields`.
  - **In your `jobs/` folder, two things are WS2's:** `jobs/run.ts` (the runner above) and the `privacy-requests` entry in `jobs/registry.ts`, already wired to `jobs/privacy-requests.ts`. Don't redo them; replace only your own placeholders.
  - **N05 (Q3): built on my side (2026-12-14), with both your asks.**
    - `sendSms(deps, { userId, template: 'deletion_notice', vars })` from `core/sms.ts`, with `userId` in place of `phone` (ask a). `deps` needs `db`, `phoneCipher` and `smsSender`; `AppDeps` and `JobDeps` both have them. `vars` are the template's MSG91 variable names, for example `{ date }`.
    - `pendingDeletion(db, userId)` from `modules/privacy` (ask b): `{ scheduledFor }` or null.
    - Your `sendDeletionNotice(deps, userId, { scheduledFor })` plugs in as `deps.deletionNotice`. Its type is `DeletionNotice` in `core/deps.ts`. Every deletion start calls it after commit, once per new request, and logs a failure. Tell me when it exists and I'll wire it, or ask the orchestrator if I'm not running.
    - **N04 (new):** the export job calls `deps.exportReadyNotice(userId, exportId)` after each file is ready. Proposed for you: `sendExportReadyNotice(deps, userId, { exportId })` in your notifications module, as a push in the next allowed slot (notifications.md N04).
  - **Referral checks:** `hasFraudMarker(db, { phoneHmac, installMarker: deps.markerHash(installId) }, now)` from `modules/privacy` says whether a number or install belonged to an account erased in the last 12 months.
  - **New user-linked tables** must go in the erase or keep list in `modules/privacy/erasure.ts`, or the guard test fails. That is deliberate.
  - `useHarness()` now also takes `{ env }`.
  - `AppError.code` is typed as the contract's `ErrorCode`. `profile_version_conflict` isn't in the list, so it fails typecheck once merged, unless the contract adds it first.
  - **Question for the orchestrator:** `Me.onboarding` (`quizCompleted`, `trackerSetUp`) is still hard-coded false in `users/user-service.ts`. Once WS6's tables are on `main` it should read them. Who builds it?
- **WS10 (R-2 done):**
  - `readAdminConfig` and `buildAdminDeps` in `core`. The latter returns `{ db, clock, logger, phoneCipher, phoneHash }`; add your `iap`.
  - `createAdminApp(deps, adminRoutes?)`.
  - **Wired (2026-12-14):** `entrypoints/admin.ts` passes `createAdminRoutes({ ...deps, iap: createIapVerifier({ audience: config.iapAudience, clock: deps.clock }) })`. `test/integration/admin-entry.test.ts` starts that file and checks `/admin/me`.
  - Your `test/support/admin-harness.ts` can now use `createAdminApp(adminDeps, createAdminRoutes(adminDeps))` instead of its own copy of the composition. It's your file, so I left it.
  - `clearOtpLockout(tx, phoneHmac, now)` from `modules/auth/otp-service` replaces your INTERIM one.
  - Support-opened deletions (retention §7.1) need a staff actor on `startDeletion`. Ask when you build A-05.
- **WS3, WS7:**
  - Error bodies carry `retryAfterSeconds` and `attemptsLeft`.
  - A rotated refresh token re-sent within 60 s from the same install is a retry, not theft.
  - A waiting account gets `403 deletion_scheduled` everywhere except `GET /me` (with `deletionScheduledFor`), `POST /privacy/delete/cancel` and `/auth/logout`.
  - `GET /config` may be cached for 5 minutes.

## Notice wiring (2026-12-20, branch `ws2/notice-wiring`)

Lane: "Next" item 2, wire WS6's notices into `core/deps.ts`.
- **`deletionNotice`: already done on `main`.** `94bea65` (integration edit, 2026-12-15) made `sendDeletionNotice` the default in `buildDeps`, with `test/integration/domain/deletion-notice-wiring.test.ts` (default deps send one N05 SMS for two requests and record it). Re-run 2026-12-20: green. No change needed.
- **N04 `exportReadyNotice`: not wired, blocked on WS6.** WS6's notifications module has no N04: it isn't in `CATALOGUE` (`catalogue.ts` says "N04 waits for WS2's export hook"), the dispatcher has no copy or deep link for it, and there is no `sendExportReadyNotice`. Building it means editing `modules/notifications`, which is WS6's, so `buildJobDeps` keeps its no-op default. Only change: the `JobDeps.exportReadyNotice` comment now says "until WS6's notifications module sends N04" (the module itself has landed).
- **Request (WS6):** add N04 to the catalogue (class T, push, no switch; notifications.md §2.1: next allowed slot, title `Your data is ready`, body `Your PaisaRoll data export is ready to download for 7 days.`, link `paisaroll://you/privacy/export`) and export `sendExportReadyNotice(deps, userId, { exportId })`, dedupe key per export. The hook it plugs into is `JobDeps['exportReadyNotice']`, `(userId, exportId) => Promise<void>`, called by the export job after each file is ready (`export-service.ts`); the wiring is then one line in `buildJobDeps` plus a test, as for N05.

## Next (2026-12-20)

1. Wire N04 in `buildJobDeps` once WS6 ships `sendExportReadyNotice`.
2. When W3 exists: one real export in staging (upload, signed link, download, expiry).

## Lane `ws6/server-followups` (2026-12-20, WS6 working in WS2's files)

- **Session-end reason (WS3's request):** `AppError` extras take `reason`; `errors.sessionRevoked(revokedReason)` sends it only for `signed_in_elsewhere` and `refresh_reused`. `core/auth.ts` and `auth/session-service.ts` read `sessions.revokedReason`. `auth-sessions.md` §6 and §10 and `api.md` rule 4 updated. Test `test/integration/session-end-reason.test.ts`.
- **N03:** `devices/device-service.ts` `activateDevice` plans N03 for each other device whose live session it revokes; `revokeSessions` returns the revoked sessions (callers unaffected). The dispatcher sends it to that device's token. Closes WS-6's N03 request.
- **Next 1 (N04 wiring):** already done; `buildJobDeps` defaults to `sendExportReadyNotice`, with a test.

## Lane `ws6/batch6-server` (2026-12-22, WS6 working in WS2's files)

- **Admin retry builds the export now (CL 91).** `buildExport(deps, id)` is split out of `runExports` (same steps, logs and failure handling); the hourly job calls it for each due export. After its commit, the A-05 retry starts it without waiting. A failed build stays `queued` for the hourly job. `admin-privacy-retry-build.test.ts` (6).
- **admin-api's deps (owner's OK, code only):** `readAdminConfig` reads an optional `EXPORTS_BUCKET`; `buildAdminDeps` adds `exportStore` and `exportReadyNotice`.
- **A click after the build has finished** gets `409 privacy_request_not_retryable`, since the export is `ready`; no second audit row.

**Request (WS4), needed before this works in staging or prod.** Until then a retry only queues the export, and logs `exports_not_configured`:

1. `EXPORTS_BUCKET` (`local.exports_env`) on `admin_api`.
2. `run-admin-api` in the exports bucket's `object_creators`, like `run-jobs`.
3. A decision on CPU: `cloud-run-service` sets `cpu_idle = true`, so a build that runs after the response gets almost no CPU and may stall or be cut off. Use `cpu_idle = false` for admin-api. If a build is cut off, the row stays `queued` and the hourly job builds it.
