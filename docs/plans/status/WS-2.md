# WS-2 status: Backend platform

_Branch `ws2/backend-platform` · worktree `../paisaroll-ws2` · updated 2026-12-06_

## Milestone

**M1 Core and sign-in: DONE_WITH_CONCERNS.** Everything in brief steps 1–9 is built and tested. The concerns are the requests below: contract and schema gaps, WS4 env additions, and one root-config line.
**M2 Privacy, config and billing: not started.**

## Done (with evidence)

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

- **M2:**
  - privacy export and delete, with the `privacy-requests` job
  - `GET /config`
  - entitlements and the inert RevenueCat webhook
  - the partner adapter types
  - worker OIDC verification
- Merge `main` once the auth-sessions, security, observability, testing, consents, retention and dpdp docs land, and reconcile with them.

## Blocked

- Nothing for M1. M2 privacy work needs `docs/compliance/retention.md` (not yet written) for the export contents and what deletion keeps.

## Open questions (for the orchestrator to move to `open-questions.md`)

1. **PROPOSED limits** (`core/policy.ts`); none come from a business document:
   - per device: 10 sends a day
   - per IP: 60 sends an hour
   - verify: per device 10, per IP 100 in 10 minutes
   - refresh: per device 20, per IP 600 in 10 minutes
   - Play Integrity verdict at most 2 minutes old
2. **PROPOSED reading of SH-BRD §4.2:**
   - "a day" is the IST calendar day
   - wrong codes count per number across fresh codes, within 15 minutes and since the last correct code
3. **Refresh lost-response grace window** (auth-sessions draft §6: 60 s, same device). Not built. Strict reuse detection follows the brief. Flaky mobile networks may sign some users out. Recommend adding it.
4. **Cloud SQL server CA verification (brief "ask" item 5).** Proposal: a new `DB_SSL=verify-full` mode with `DB_CA_CERT` (the instance's server CA PEM, from Terraform's `google_sql_database_instance.server_ca_cert`, not secret), giving `ssl: { ca, rejectUnauthorized: true }`. Cloud SQL server certs name the instance, not the private IP, so we'd also set `servername` from a `DB_SSL_SERVERNAME` var, or use `checkServerIdentity: () => undefined` with the CA pinned. Alternative: the Cloud SQL Node connector (a new dependency, needs an ADR). Awaiting the orchestrator's go; not built.

## Requests

**contract-change (`packages/contracts`):**
1. `sendOtp`: add `503` (`otp_send_failed`, provider down). The api already returns it; the contract doesn't list it.
2. `ErrorResponse`: optional `retryAfterSeconds` and `attemptsLeft`, so the app can show "N tries left" and a countdown. Today they're only in the `Retry-After` header.
3. Document the error codes the api returns: `otp_invalid`, `otp_expired`, `otp_locked`, `otp_rate_limited`, `otp_resend_too_soon`, `whatsapp_not_available`, `otp_send_failed`, `rate_limited`, `unauthorized`, `token_expired`, `session_revoked`, `refresh_invalid`, `refresh_reused`, `consents_required`, `consent_version_outdated`, `consent_not_changeable`, `phone_mismatch`, `same_phone`, `phone_in_use`, `config_unavailable`, `invalid_request`, `not_found`, `internal_error`.
4. `verifyOtp` lists 400/410/423/429. Missing consent versions return `503 config_unavailable`; consider adding 503.

**contract-change (`packages/db`):**
5. Seed migration for `app_config` version 1: flags off, `consent.terms_privacy.version` and `consent.account_updates.version` (PROPOSED `2026-12-01`). Without a row, sign-up returns `503 config_unavailable`.
6. App Attest assertions (needed later for referral claims) need the attested key per device: `devices.app_attest_key_id`, `app_attest_public_key`, `app_attest_counter`. Today only attestation is checked.

**WS4 (env contract):**
7. Add `OTP_HMAC_KEY` (generated, `run-api` only), as the brief says WS4 is doing.
8. When rotating the JWT key, map the previous version to `JWT_SIGNING_KEY_PREVIOUS`.
9. Non-secret vars for the live adapters:
   - `MSG91_TEMPLATE_ID`
   - `SMS_APP_HASH` (11 characters, from the Play app-signing certificate)
   - `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`
   - `APPLE_TEAM_ID`
   Optional `EXTERNAL_PROVIDERS` (defaults are right for staging and prod).
10. The `run-api` account needs Play Integrity access: link the GCP project in Play Console. The metadata token is requested with the `playintegrity` scope.

**Root config (orchestrator):**
11. `pnpm-workspace.yaml` denies `cpu-features`, `protobufjs` and `ssh2` builds (commit `f60e6e5`). Without the line, `pnpm install` fails once Testcontainers is installed. The owner approved this for my branch; it needs your review.

**Notes for other workstreams:**
- **WS3:**
  - Send the attestation token on verify, with challenge = `otpRequestId`: `requestHash` for Play Integrity, `SHA-256(otpRequestId)` as clientDataHash for App Attest.
  - Offer WhatsApp only at the 2nd resend; earlier sends get `400 whatsapp_not_available`.
  - Read `Retry-After` on 423/429.
- **WS6:**
  - `GET /me` onboarding flags return `false` until your tables exist.
  - `devices.attestation` is set on each sign-in, for the referral check.
  - Pruning old `rate_limits` and `otp_requests` rows needs a job owner (retention PROPOSED: 30 days for `otp_requests`).
- **Docs conflict:** the draft `docs/compliance/consents.md` uses purpose ids (`updates`, `statement`, `bureau`, `reminders`, `analytics`, `parser_improvement`) that differ from the contract and schema enum (`account_updates`, `statement_processing`, `credit_bureau`, …). The api follows the contract. This needs a conflict-log row.
