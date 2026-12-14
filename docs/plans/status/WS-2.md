# WS-2 status: Backend platform

_Branch `ws2/platform-m2` · worktree `../paisaroll-ws2-m2` · updated 2026-12-14_

## Milestone

**M1 Core and sign-in: merged into `main` (2026-12-07).** Detail below.
**Review follow-ups (STATUS.md, WS2 row): DONE_WITH_CONCERNS (2026-12-10).** All built and tested. The concerns are the WS4 requests below: DB TLS settings and pinned phone keys. Staging won't start with `DB_SSL=require` until they land.
**Pass 2 platform routes: DONE (2026-12-11).** Moments, funnel counters, the web deletion page, the new consent types, `ageConfirmed`, `deletionScheduledFor`.
**M2 Privacy, config and billing: DONE_WITH_CONCERNS (2026-12-11), except the data export.**
- Built: deletion with the 30-day wait, the restricted session (owner's Q1), WS6's under-18 hook (the release blocker), the erasure job, `GET /config`, entitlements, the inert RevenueCat webhook, the partner types, worker OIDC, and WS10's R-2.
- Not built: the export (`POST /privacy/export`, `GET /privacy/export/{id}`). It needs the `exports` bucket (request W3) and is next.
- Concerns: the contract requests C1–C5 below, and N05 not sent yet (it waits on WS6, Q3).
**Restart pass (2026-12-12): DONE.** `main` merged (`1d16084`, `22d417a`). The STATUS.md log-leak item: the `errorFields` fix was already on this branch, and the jobs entry had a second path, now closed (below). R-2 and the under-18 hook are unchanged. Merged into `main` as `1aed21c` (owner's OK).
**R-2 live wiring (2026-12-14): DONE.** With WS10 on `main` (`56b111f`), admin-api serves the admin routes (below). Merged into `main` as `77ed668` (owner's OK). Paused there, as the owner asked; the next steps are planned elsewhere.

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

1. **Data export** (Q2 ruling): `POST /privacy/export` (fresh `export` code), `GET /privacy/export/{id}`, the export built in the `privacy-requests` job as one JSON file (contents from retention §8), written through the GCS JSON API, and a short-lived V4 signed URL made with IAM `signBlob`. No new dependency. Needs W3.
2. **N05 with WS6** (Q3 ruling): a plain SMS send function in `core` on the MSG91 adapter, for WS6's notifications module. My deletion start calls WS6's N05 function after commit. The function names are agreed through the Requests below.

## Blocked

- Export waits on W3 (the bucket).

## Open questions (for the orchestrator to move to `open-questions.md`)

M1 questions 1–3 stand. Q1–Q4 of 2026-12-10 are answered:
- **Q1 (owner):** (a) restricted session, `403 deletion_scheduled`. Built.
- **Q2:** (a) JSON in an `exports` bucket, signed URL via `signBlob`. Next.
- **Q3:** (a) WS6 sends N05 with my SMS adapter. Next, with WS6.
- **Q4:** (a) inert, with the interface. Built.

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
- **D3.** `api.md` and retention §7 don't mention yet that the web deletion routes answer CORS only for `https://paisaroll.com`, or that worker routes need the OIDC token. One line each.

**WS4 (env contract and Terraform):**
- **W1. DB TLS (ADR 0201).**
  - Set `DB_SSL=verify-full` and `DB_CA_CERT`, the instance's server CA in PEM, in staging and prod.
  - Choose the Cloud SQL server CA mode, and set `DB_SSL_SERVERNAME` to a name its server certificate carries.
  - Until then the api refuses `DB_SSL=require` at start.
  - `infra/docker/compose.yml` already uses `disable`.
- **W2. Pin `phone-hmac-key` and `phone-encryption-key`** to explicit secret versions in `modules/cloud-run-service` and `modules/cloud-run-job` (today `version = "latest"`), until a re-key job exists (ADR 0201).
- **W3. `exports` bucket (Q2 ruling).**
  - asia-south1, uniform bucket-level access, public access prevention enforced.
  - Lifecycle: delete objects after 8 days (`export.download_days` 7, plus a day of margin).
  - The jobs service account may create objects.
  - The api service account may read them and sign URLs with `signBlob` on itself (`roles/iam.serviceAccountTokenCreator`).
  - A plain env var `EXPORTS_BUCKET` for api and jobs.
- **W4. `privacy-requests` job alerting.** The job exits non-zero when any account fails, and retries next hour. Alert after 3 failed runs in a row (retention §7.3, PROPOSED).
- **Note:** admin-api reads `IAP_AUDIENCE` as Terraform already sets it, and the worker reads `TASKS_WORKER_URL` and `TASKS_INVOKER_SA` from `tasks_env`. Nothing new is needed for either.

**Notes for other workstreams:**
- **WS6:**
  - **Under-18 hook (release blocker):** replace the placeholder body in `modules/assessment/deletion-hook.ts` with `export { requestDeletion } from '../privacy';`. The signature is the same, and it returns the `DeletionRequest` body (ignore it if you like). It revokes the caller's sessions, so the app's next call after your `422 under_18` gets `401`.
  - **Jobs** must skip `deletion_scheduled` users (retention §7.2 step 5), except N05.
  - **Job errors:** a handler may simply throw. `runJob` logs it safely (`job_failed`) and exits 1. Don't log an error yourself with anything but `errorFields`.
  - **In your `jobs/` folder, two things are WS2's:** `jobs/run.ts` (the runner above) and the `privacy-requests` entry in `jobs/registry.ts`, already wired to `jobs/privacy-requests.ts`. Don't redo them; replace only your own placeholders.
  - **N05 (Q3):** proposed names, to agree in both status files:
    - your `sendDeletionNotice(deps, userId, { scheduledFor: Date })`, exported from your notifications module. My deletion start calls it after commit, for every surface.
    - my `sendSms(deps, { phone, template, vars })` in `core`, for you to use. It needs an N05 MSG91 template id in the env (WS4).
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
