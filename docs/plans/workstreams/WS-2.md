# WS2: Backend platform

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 1 | `ws2/backend-platform` | `docs/plans/status/WS-2.md` | 0200–0299 |

## Goal

Build the platform half of `apps/api`: configuration, logging, errors, crypto, OTP sign-in, sessions, one active device, device attestation, the consent ledger, account routes, rate limits, privacy export and deletion, remote config, entitlements and the inert RevenueCat webhook. WS6 builds the domain modules on top of it, and WS10 builds admin-api on top of it.

## Read first

1. Rules: `CLAUDE.md`, `docs/plans/workstreams/README.md`.
2. Master plan: §3 rows B and J, §6 (Sessions, Auth, Device integrity, Cache / rate limits, Errors / telemetry rows), §8 security baseline and DPDP.
3. The contracts and schema you implement. Read the code, then the docs:
   - `packages/contracts/src`, generated `packages/contracts/openapi/openapi.json`, `docs/engineering/api.md`
   - `packages/db/src/schema`, `packages/db/migrations`, `docs/engineering/data-model.md`
4. Shugyo BRD (`docs/business/source/Shugyo-BRD.pdf`): §4.1–4.4 (OTP, consents, profile, sessions), §16 (data model), §17.2 (core app APIs), §18.2 (security, including rate limits). Where PaisaRoll docs differ, `docs/business/conflict-log.md` says which wins.
5. WS4's environment contract: `infra/terraform/envs/staging/main.tf` (`db_env`, `common_env`, `tasks_env`, `secret_env`). It is labelled PROPOSED until you confirm it in your status file.
6. These docs are being reviewed now. Merge `main` when the orchestrator says they've landed: `docs/engineering/{auth-sessions,security,observability,testing}.md`, `docs/compliance/{consents,retention,dpdp}.md`. If one disagrees with this brief, stop and ask.

## You own (exclusive)

- `apps/api/src/core/**`, `apps/api/src/app.ts`, `apps/api/src/entrypoints/**`, `apps/api/scripts/**`, `apps/api/test/**` (shared test setup), `apps/api/package.json`, `apps/api/turbo.json`, `apps/api/tsconfig.json`
- `apps/api/src/modules/{auth,users,consents,devices,config,privacy,entitlements,partners}/**`
- The `privacy-requests` job handler in `apps/api/src/jobs/`. The other scheduled jobs belong to WS6.
- `apps/api/CLAUDE.md`: delegated to you (package conventions only, under 60 lines). After review it becomes orchestrator-owned.
- `docs/engineering/adr/0200-…` to `0299-…`

**Not yours:** `packages/contracts` and `packages/db` (ask with a `contract-change` request in your status file); `apps/api/src/admin/**` (WS10); the domain modules and the other jobs (WS6); Dockerfiles (WS4 writes them; you review the api one).

## M1: Core and sign-in (start now)

1. **Config.** Parse the environment once at start with zod and fail fast with a clear message. Use the names in WS4's contract (`DB_*`, `DB_SSL`, `DB_POOL_MAX`, `APP_ENV`, `LOG_LEVEL`, `TASKS_*`, `STATEMENT_PARSER_URL`, `IAP_AUDIENCE`, and the secrets `JWT_SIGNING_KEY`, `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY`, `OTP_HMAC_KEY` (being added by WS4), `MSG91_AUTH_KEY`, `WHATSAPP_TOKEN`, `SENTRY_DSN`, `REVENUECAT_WEBHOOK_SECRET`). Extend the scaffold's `src/core/env.ts`.
2. **Logging and errors.**
   - Structured JSON for Cloud Logging: `severity`, `message`, trace correlation from `traceparent` / `X-Cloud-Trace-Context`, and a request id that is also returned as `requestId` in errors.
   - Redact phone numbers, OTPs, tokens, emails, names and IPs (master plan §8). A test proves a log line written during sign-in contains none of them.
   - Pino is named in master plan §8, so it's pre-approved.
   - One error handler that maps every failure to the contracts' `ErrorResponse` with a stable `code` and kind, plain `message`.
3. **Crypto helpers**, with tests:
   - Phone numbers: AES-256-GCM into `phone_enc`, with a key id so keys can rotate; HMAC-SHA256 into `phone_hmac` for lookups.
   - OTPs: 6 digits from a CSPRNG; stored as a keyed hash; constant-time comparison.
   - Refresh tokens: 32 random bytes, base64url; stored as SHA-256.
4. **OTP sign-in** (`/auth/otp/send`, `/auth/otp/verify`), exactly as SH-BRD §4.2 and the contract describe:
   - Valid 5 minutes. 3 sends per 10 minutes and 5 a day per number. 3 wrong codes lock the number for 15 minutes (`otp_lockouts`). Resend after 30 s. WhatsApp offered after the second resend.
   - New users must grant `terms_privacy` and `account_updates`. Each consent row stores user, type, document version, time, install id, app version and IP.
   - `verifyOtp` creates the user on first sign-in, with a referral code, and records `referred_by` when a valid code is given. Referral rewards are WS6's.
   - Provider adapters behind one interface: MSG91 SMS, WhatsApp authentication template, and a **test adapter**. The test adapter works only when `APP_ENV` is `local` or `test`, and a test proves production config refuses it. The real accounts don't exist yet (D14), so the real adapters are built against the providers' published APIs and selected by config.
5. **Sessions** (`/auth/refresh`, `/auth/logout`):
   - JWT access token, 30 minutes. Refresh token, 30 days, rotated on every use. Presenting an already-rotated token revokes the whole family (RFC 9700).
   - One active device per user (SH-BRD §4.4): signing in on a new install marks the old device inactive and revokes its sessions.
   - Fresh-OTP proof for phone change, export and deletion (`OtpProof`).
6. **Device attestation** behind an interface: Play Integrity and App Attest verifiers plus a test stub. Store the result on `devices`. A failed attestation never blocks sign-in in V1. It feeds referral fraud checks (WS6) and SMS-pumping defence.
7. **Account routes:** `GET/PATCH /me`, `POST /me/phone`, `GET /consents`, `PUT /consents/{type}`, `GET /devices`, `PUT /devices/push-token`.
8. **Rate limits** on `rate_limits`: per phone (above), per device and per IP for the auth routes. Cloud Armor does the coarse per-IP limit (open question Q11).
9. **Tests:**
   - Unit tests for every helper and rule above, each limit tested at its edge.
   - Integration tests against real Postgres 17 with Testcontainers (master plan §6), running the real migrations.
   - Authorisation and IDOR tests: user A can never read or change user B's data on any route.
   - Contract tests: every response parses with its contract schema.

## M2: Privacy, config and billing

10. **Privacy:** `POST /privacy/export` (ready within 72 hours, short-lived download link), `GET /privacy/export/{id}`, `POST /privacy/delete` (runs after 30 days, cancellable), `POST /privacy/delete/cancel`, and the `privacy-requests` job that does the work. What the export contains, and what is kept after deletion for legal reasons (the audit log, the consent ledger), comes from `docs/compliance/retention.md`. If that doc doesn't say, ask.
11. **Remote config:** `GET /config` from `app_config` (the highest version is live), cacheable, with the flags `plusEnabled` and `partnerProductsEnabled` both off.
12. **Entitlements:** `GET /entitlements`, and the RevenueCat webhook. It is inert while Plus is off, authenticated by a shared secret, idempotent via `webhook_events`, and re-fetches the subscriber after each event.
13. **Partner interfaces (Phase 2, types only):** `CreditBureauAdapter`, `LenderAdapter`, `CardOffersAdapter` in `modules/partners`, with no implementation and no network calls (C6).
14. **Worker skeleton:** verify the Cloud Tasks OIDC token on every worker route.

## Ask, don't guess

These are not decided yet. Propose an answer in your status file and wait for the orchestrator's go:
- The JWT algorithm and key format behind `JWT_SIGNING_KEY` (for example ES256 with a PEM key, or HS256), and how keys rotate.
- Where consent document versions come from (`content` legal items or config).
- The referral code format.
- Server CA verification for Cloud SQL: the scaffold's `DB_SSL=require` encrypts without verifying the server certificate.
- SH-BRD §4.2 offers WhatsApp after the second resend, but that send would be the fourth in 10 minutes, over the 3-send limit. Propose how the two rules fit; the owner decides.

## Definition of done

The protocol's definition of done, plus: no PII in any log line (tested); every route in your modules matches its contract (tested); `pnpm turbo run lint typecheck test build --filter=@paisaroll/api` passes; the bundled `dist/server.js` answers `/health`.
