# API surface and conventions

> Owner: orchestrator · Source of truth: `packages/contracts` · Generated: `packages/contracts/openapi/openapi.json` (app API) and `admin-openapi.json` (admin-api)

The contracts are zod schemas and `createRoute` definitions. Handlers in `apps/api` mount them with `@hono/zod-openapi`, so requests are validated against the same schemas that generate the OpenAPI 3.1 documents. The mobile client is generated from `openapi.json` (openapi-typescript + openapi-fetch, master plan §6). Only the orchestrator changes `packages/contracts`. Workstreams ask with a `contract-change` issue.

## Services

| Service | Host | Entry file | Auth | Contract |
|---|---|---|---|---|
| api | `api.paisaroll.com` (load balancer + Cloud Armor) | `dist/server.js` | Bearer JWT | `openapi.json` |
| admin-api | `admin.paisaroll.com` (load balancer + IAP) | `dist/admin.js` | IAP signed header `x-goog-iap-jwt-assertion` + staff role | `admin-openapi.json` |
| worker | internal (Cloud Tasks) | `dist/worker.js` | Cloud Tasks OIDC | none yet |
| migrate | Cloud Run job | `dist/migrate.js` | — | — |
| jobs | Cloud Run jobs, `node dist/jobs.js <name>` | `dist/jobs.js` | — | — |
| statement-parser | internal | Python (WS5) | Cloud Run IAM | FastAPI's own OpenAPI; mirrored in `@paisaroll/contracts/internal` |

All five Node entry files come from one image. `apps/api/scripts/build.mjs` bundles each with all of its dependencies, so the image needs Node and `dist/` only. `dist/migrations` holds the SQL from `packages/db/migrations`.

## Rules every route follows

1. **Health is `GET /health`** on every service, never `/healthz` (Cloud Run reserves some paths ending in `z`). It answers `{"status":"ok"}`.
2. **No score leaves the server** (product rule 1). A test walks both documents and fails on any property named like score, weight, threshold, rank or plank, or exactly `level`.
3. **Money is integer paise** (product rule 4). A test fails if any property ending in `paise` isn't an integer. Fields are named `…Paise` in the app API. The parser mirror keeps the parser's snake_case `…_paise`.
4. **Errors** use one shape: `{"error": {"code", "message", "requestId?"}}`. `code` is stable and machine-readable. `message` is plain, kind text that can be shown to the user. Request-validation failures return `400 invalid_request`. Unknown paths return `404 not_found`.
5. **Auth:** every app route needs a bearer token except `/health`, `/config`, `/auth/otp/send`, `/auth/otp/verify`, `/auth/refresh` and `/webhooks/revenuecat` (which uses a shared secret). Every admin route except `/health` needs IAP. Both rules are tests.
6. **Sensitive actions need a fresh OTP:** phone change, data export and account deletion (`OtpProof`).
7. **Times** are ISO 8601 with offset. Calendar dates are `YYYY-MM-DD` in Asia/Kolkata.

## App API (v0, platform)

| Area | Routes |
|---|---|
| Platform | `GET /health`, `GET /config` |
| Auth | `POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/refresh`, `POST /auth/logout` |
| Account | `GET/PATCH /me`, `POST /me/phone`, `GET /consents`, `PUT /consents/{type}`, `GET /devices`, `PUT /devices/push-token` |
| Privacy | `POST /privacy/export`, `GET /privacy/export/{id}`, `POST /privacy/delete`, `POST /privacy/delete/cancel` |
| Billing | `GET /entitlements`, `POST /webhooks/revenuecat` (inert while Plus is off) |

The OTP limits (SH-BRD §4.2) are in the route descriptions: valid 5 minutes; 3 sends per 10 minutes and 5 a day per number; 3 wrong codes lock the number for 15 minutes; WhatsApp after the second resend. Consent types are `terms_privacy` and `account_updates` (required at sign-up), `marketing` (optional), `statement_processing` (per upload) and the Phase 2 hooks `credit_bureau` and `lender_sharing`.

Domain routes (assessment, plan, tracker, entries, goals, bills, statements, insights, streak, coins, badges, themes, referrals, check-ins, notifications; master plan §6) come in contracts pass 2, before WS6 starts.

## admin-api (v0)

`GET /admin/me`; `GET /admin/users/search?phone=`; `GET /admin/users/{id}` (masked); `POST /admin/users/{id}/reveal`, `/sessions/revoke`, `/otp/unlock` (each needs a reason); `GET /admin/privacy/requests`; `POST /admin/coins/adjust`; `GET /admin/referrals/review`, `POST /admin/referrals/{id}/decision`; `GET/PUT /admin/config`; `GET /admin/content`, `PUT /admin/content/{key}`; `GET /admin/audit`. Roles are viewer, support and admin. Every write and every reveal goes to the audit log.

## Changing a contract

1. Edit `packages/contracts/src`.
2. Run `pnpm openapi`. The test `matches the committed file` fails until the generated JSON is committed.
3. Run `pnpm --filter @paisaroll/contracts test`.
4. Update this file if a rule or a route group changed.
