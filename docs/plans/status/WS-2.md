# WS-2 status: Backend platform

_Branch `ws2/platform-m2` · worktree `../paisaroll-ws2-m2` · updated 2026-12-10_

## Milestone

**M1 Core and sign-in: merged into `main` (2026-12-07).** Detail below.
**Review follow-ups (STATUS.md, WS2 row): DONE_WITH_CONCERNS (2026-12-10).** All built and tested. The concerns are the WS4 requests below: DB TLS settings and pinned phone keys. Staging won't start with `DB_SSL=require` until they land.
**Pass 2 platform routes: in progress.**
**M2 Privacy, config and billing: not started.**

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

1. Pass 2 platform routes: `/me/moments` and `/metrics/funnel` (WS7 is waiting), then the web deletion routes and the new consent types on `PUT /consents/{type}`.
2. M2: privacy export and deletion with the `privacy-requests` job (pseudonymise `users`), `GET /config`, entitlements and the inert RevenueCat webhook, the partner types and worker OIDC. Wire WS6's `requestDeletion` hook to the deletion start.

## Blocked

- Nothing for the follow-ups or the pass 2 routes.
- M2 export storage waits on question Q2 below.

## Open questions (for the orchestrator to move to `open-questions.md`)

M1 questions 1–3 stand (PROPOSED limits, the reading of SH-BRD §4.2, and the grace window, now built as PROPOSED 60 s). Question 4, DB CA verification, is answered: `verify-full`, ADR 0201.

New:

- **Q1. Restricted session while deletion is scheduled** (retention §7.5, "Proposed (WS2)"). Should a session signed in during the 30-day wait be limited to `GET /me`, `/privacy/delete/cancel` and `/auth/logout`?
  - (a) **Recommended:** yes, `403` with a new code `deletion_scheduled`. This is a contract change: the code goes in `ErrorCode`, and `403` goes on the secured routes.
  - (b) No limit.

  Built as (b) until decided.
- **Q2. Export storage and format.** There's no exports bucket in Terraform, and a ZIP needs a library or a hand-written writer.
  - (a) **Recommended:** WS4 adds a private `exports` bucket with a 7-day lifecycle. The job writes one `paisaroll-data.json` through the GCS JSON API. `downloadUrl` is a 15-minute V4 signed URL signed by IAM `signBlob`. No new dependency.
  - (b) As (a) plus a ZIP with `entries.csv`, using a hand-written store-only ZIP.
  - (c) `@google-cloud/storage` and a ZIP library, each with an ADR.
- **Q3. N05**, the day-0 SMS "Your data will be erased by {date}".
  - (a) **Recommended:** WS6's notifications module sends it.
  - (b) WS2 sends it through MSG91.
- **Q4. RevenueCat re-fetch** needs an API key that isn't in the env contract.
  - (a) **Recommended:** while Plus is off, record the event and stop. Add the client interface and a test adapter now, and the live adapter once the account exists (D14). WS4 adds `REVENUECAT_API_KEY` then.
  - (b) Build the live adapter now.
- **PROPOSED values added:** attestation budget 3 s (`ATTESTATION_POLICY`); refresh grace window 60 s (`SESSION_POLICY`).

## Requests

M1's contract and schema requests 1–6 are done in pass 2. M1's WS4 requests: 7 (`OTP_HMAC_KEY`) is done; 8–10 stand. Root-config request 11 was accepted at the merge.

**WS4 (env contract and Terraform):**
- **W1. DB TLS (ADR 0201).**
  - Set `DB_SSL=verify-full` and `DB_CA_CERT`, the instance's server CA in PEM, in staging and prod.
  - Choose the Cloud SQL server CA mode, and set `DB_SSL_SERVERNAME` to a name its server certificate carries.
  - Until then the api refuses `DB_SSL=require` at start.
  - `infra/docker/compose.yml` already uses `disable`.
- **W2. Pin `phone-hmac-key` and `phone-encryption-key`** to explicit secret versions in `modules/cloud-run-service` and `modules/cloud-run-job` (today `version = "latest"`), until a re-key job exists (ADR 0201).

**Orchestrator (docs):**
- **D1.** `docs/engineering/security.md` §5 (Database row) and `docs/infra/environments.md` (the `DB_SSL` row) still say `require`. Change them to `verify-full` with `DB_CA_CERT` and `DB_SSL_SERVERNAME` (ADR 0201).
- **D2.** `docs/engineering/adr/README.md`'s index doesn't list ADRs 0200 or 0201.

**Notes for other workstreams:**
- **WS6:**
  - `AppError.code` is now typed as the contract's `ErrorCode`. `profile_version_conflict` (`modules/assessment/errors.ts` on your branch) isn't in the list, so it fails typecheck once merged with this branch, unless the contract adds it first.
  - The harness's `useHarness()` now takes `{ attestation? }`.
  - `signIn` sends `ageConfirmed: true`.
- **WS3, WS7:**
  - Error bodies now carry `retryAfterSeconds` and `attemptsLeft`.
  - A rotated refresh token re-sent within 60 s from the same install is a retry, not theft.
