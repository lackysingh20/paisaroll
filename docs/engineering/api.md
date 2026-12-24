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
2. **No score leaves the server** (product rule 1). A test walks both documents and fails on any property named like score, weight, threshold, rank, plank, points, anchors or components, or exactly `level` (the same list as the engine's guard, engine-spec.md §2.2).
3. **Money is integer paise** (product rule 4). A test fails if any property ending in `paise` isn't an integer. Fields are named `…Paise` in the app API. The parser mirror keeps the parser's snake_case `…_paise`.
4. **Errors** use one shape: `{"error": {"code", "message", "requestId?", "retryAfterSeconds?", "attemptsLeft?", "reason?"}}`. `code` is stable and machine-readable; the contract lists every code in `ErrorCode` (`packages/contracts/src/common.ts`). `message` is plain, kind text that can be shown to the user. Request-validation failures return `400 invalid_request`. Unknown paths return `404 not_found`. `retryAfterSeconds` comes with 423, 429 and some 503s (same as the `Retry-After` header); `attemptsLeft` comes with `otp_invalid`. `reason` comes with `session_revoked` when the session ended because the account was opened on another phone (`signed_in_elsewhere`) or because reuse detection revoked its refresh family (`refresh_reused`); it is absent for other revocations (logout, the same phone signing in again, support, account deletion), on both an api call and `POST /auth/refresh` ([auth-sessions §10](auth-sessions.md)).
   - **Clients tolerate unknown codes.** The schema types `code` as `ErrorCode` *or* any string, because older app builds will meet codes added later. An unknown code is treated as a general failure and its `message` is shown.
5. **Auth:** every app route needs a bearer token except `/health`, `/config`, `/auth/otp/send`, `/auth/otp/verify`, `/auth/refresh`, `/metrics/funnel` (anonymous counters), `/web/privacy/delete/otp` and `/web/privacy/delete` (the web deletion page Play requires), and `/webhooks/revenuecat` (which uses a shared secret). Every admin route except `/health` needs IAP. Both rules are tests, and the public list is mirrored in the app (`PUBLIC_ROUTES`) and the API authz test. The web deletion routes answer CORS only for `https://paisaroll.com`, and only on `/web/*`. Every worker route except `/health` needs a Google-signed OIDC ID token from Cloud Tasks (`aud` = `TASKS_WORKER_URL`, `email` = `TASKS_INVOKER_SA`).
6. **Sensitive actions need a fresh OTP:** phone change, data export and account deletion (`OtpProof`).
7. **Times** are ISO 8601 with offset. Calendar dates are `YYYY-MM-DD` in Asia/Kolkata.
8. **Coin and money actions carry an `Idempotency-Key` header** (one UUID per user action, reused on retries): `POST /streak/freezes`, `POST /themes/{theme}/purchase`, `POST /goals/{id}/deposits` and `POST /bills/{id}/paid`. A retry with the same key returns the first result; the same key with a different body is `409 idempotency_key_reused`. Offline entry events use their `eventId` as the key instead (`offline-sync.md`). A deposit may also carry `recordedAt` and `clientTime` (the device clock at save and at send; not part of the same-body check): one that arrives more than 5 minutes after it was recorded is a background deposit and plans N15 or N20 (conflict-log 95). A contract test requires the header on these four routes.
9. **Lists page by cursor:** `?cursor=&limit=` (1–100, default 50) unless a route says otherwise. Cycle-scoped reads take `?cycle=YYYY-MM-DD` (the cycle's start); without it they mean the current cycle.
10. **Limits:** every string, number and array in a request has a maximum in the contract, and a value over it is `400 invalid_request`. `packages/contracts/test/limits.test.ts` fails when a new field has none.

## App API (v0, platform)

| Area | Routes |
|---|---|
| Platform | `GET /health`, `GET /config` |
| Auth | `POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/refresh`, `POST /auth/logout` |
| Account | `GET/PATCH /me`, `POST /me/phone`, `GET /me/moments`, `PUT /me/moments/{moment}` (one-time "seen" flags), `GET /consents`, `PUT /consents/{type}`, `GET /devices`, `PUT /devices/push-token`, `GET/PUT /notification-prefs` |
| Privacy | `POST /privacy/export`, `GET /privacy/export/{id}`, `POST /privacy/delete`, `POST /privacy/delete/cancel`; web deletion `POST /web/privacy/delete/otp`, `POST /web/privacy/delete` (public; the same answer whether or not the number has an account) |
| Metrics | `POST /metrics/funnel` (public, anonymous `{step, day}` counters for the steps before sign-up; no device or user id) |
| Billing | `GET /entitlements`, `POST /webhooks/revenuecat` (inert while Plus is off) |

The OTP limits (SH-BRD §4.2) are in the route descriptions: valid 5 minutes; 3 sends per 10 minutes and 5 a day per number; 3 wrong codes lock the number for 15 minutes; WhatsApp after the second resend. Consent types are `terms_privacy` and `account_updates` (required at sign-up), `marketing`, `reminders`, `analytics` and `parser_improvement` (optional), `statement_processing` (per upload) and the Phase 2 hooks `credit_bureau` and `lender_sharing`. Each grant records the document version (`MAJOR.MINOR`, published in `/config` as `consent.<type>.version`) and the locale. New users send `ageConfirmed: true` with their consents; a new number without them gets `400 consents_required` or `age_confirmation_required` and the code stays valid for a second verify.

## App API (pass 2, domain)

Built by WS6 on `@paisaroll/engine`. Contract files are in `packages/contracts/src/routes/`.

| Area | Routes | File |
|---|---|---|
| Assessment and plan | `GET/PUT /profile/financial` (`baseVersion` guards against stale edits: `409`), `GET /assessment`, `GET /plan/current`, `GET /plan/history` | `assessment.ts` |
| Tracker (`TrackerProfile.salaryPaise` is the known monthly salary, from the quiz or setup, `null` when it is "Not sure"; it lets the quiz pre-fill the salary on the skip path, where `GET /profile/financial` is 404) | `GET/PUT /tracker/profile`, `GET /tracker/summary`, `PUT /tracker/balance`, `GET /cycles`, `GET/PUT /categories/map` | `tracker.ts` |
| Entries and sync | `POST /entries` (batch of up to 100 outbox events; per-event `applied`, `duplicate`, `rejected` or `gone`, plus the authoritative streak and coins), `GET /entries?cursor=` (changes since the cursor, tombstones included; `410 cursor_expired` means a full resync), `GET /cycles/{start}/entries`, `POST /parser/corrections` (needs the `parser_improvement` consent) | `entries.ts`, `extras.ts` |
| Goals | `GET/POST /goals`, `PATCH/DELETE /goals/{id}`, `GET/POST /goals/{id}/deposits` | `goals.ts` |
| Bills | `GET/POST /bills`, `PATCH/DELETE /bills/{id}`, `POST /bills/{id}/paid`, `POST /bills/{id}/skip` | `goals.ts` |
| Statements | `POST /statements` (multipart upload → preview), `POST /statements/{id}/apply`, `GET /statements`, `DELETE /statements/{id}/data` | `statements.ts` |
| Insights (`monthly-read` sends `coveredDays` only for a short first cycle, and `levelRiseAssessmentId`, the salary-day assessment behind the read's level rise, only when the level rose) | `GET /insights/summary`, `/insights/today`, `/insights/daymap`, `/insights/year`, `/insights/money-type`, `/insights/report-card`, `/insights/monthly-read`, `/insights/monthly-reads` | `insights.ts` |
| Habits and rewards | `GET /streak` (with `days`: the last 7 IST days, oldest first, each `logged`, `frozen`, `none` or `today`; today turns `logged` once something is), `POST /streak/freezes`, `GET /coins`, `GET /coins/history`, `GET /coins/pending`, `GET /badges`, `GET /themes`, `POST /themes/{theme}/purchase`, `PUT /themes/selected`, `GET /referrals`, `GET /checkins/current`, `POST /checkins/{id}/complete` | `rewards.ts` |

The assessment response carries the identity, caps as keys, the bridge as a stage key and obstacle, and the next milestone; never the score, weights or plank counts (rule 2). Streak, coins and referrals are server-authoritative.

## admin-api (v0)

`GET /admin/me`; `GET /admin/users/search?phone=`; `GET /admin/users/{id}` (masked); `POST /admin/users/{id}/reveal`, `/sessions/revoke`, `/otp/unlock` (each needs a reason); `GET /admin/privacy/requests`; `POST /admin/coins/adjust`; `GET /admin/referrals/review`, `POST /admin/referrals/{id}/decision`; `GET/PUT /admin/config`; `GET /admin/content`, `PUT /admin/content/{key}`; `GET /admin/audit`. Roles are viewer, support and admin. Every write and every reveal goes to the audit log.

Request checks on every `/admin/*` route (PROPOSED, lane W 2026-12-23):
- **Cross-site writes:** a `POST`, `PUT` or `PATCH` is `403 forbidden` when the browser's `Sec-Fetch-Site` is anything but `same-origin`, or, with no `Sec-Fetch-Site`, when its `Origin` names another host than `Host`. A request with neither header (not from a browser page) is still guarded by IAP. Reads aren't checked.
- **Strict bodies:** every admin request body in the contract is a strict object, nested objects included, so an unknown key anywhere in a JSON body is `400 invalid_request` (security.md §8). A body that isn't JSON (a form or plain text) is `400` too.

Added in contracts pass 3 (WS-10 CC-1, 2026-12-14):
- **Search:** `POST /admin/users/search` with exactly one of `{ phone }` (any common form; the server normalises it), `{ userId }` or `{ inviteCode }` (any case) in the body, so the number stays out of request logs. Anything else is `400`. Results are masked, and a search is not audited. The `GET` form is deprecated; the SPA no longer calls it.
- **A-02 tabs:** `GET /admin/users/{id}/tracker`, `/coins`, `/referrals` and `/notifications`, with no amounts, notes or message text. Devices gain `liveSessions`. `POST /admin/users/{id}/reveal` takes an optional `field` and `reasonCode`, and then returns only that field. The audit row records the fields shown and the `reasonCode`, never a value. At most 30 reveals an hour per staff member (owner, conflict log 107 H2): the 31st is `429 rate_limited` with `Retry-After`, and writes no audit row. No other admin route is rate limited.
- **A-05:** `POST /admin/privacy/requests/{id}/retry` (support and up, `{ reason }`) queues an export again when it is past `dueBy` and still `queued` or `processing`, then starts building it without waiting (owner, 2026-12-22): the answer still says `queued`, and if the build fails the hourly job tries again. `dueBy` doesn't change. Anything else is `409 privacy_request_not_retryable`. It writes a `privacy_request.retry` audit row, and repeating the same retry (same staff, same reason, still queued) adds no second row (PROPOSED). Also `GET`/`POST …/notes` (audit rows, PROPOSED), and `POST /admin/users/{id}/consents/{type}/withdraw`. There is no grant route. Privacy statuses are the DB enum; `completedAt` and `downloadExpiresAt` are added.
- **A-06 and A-07:** a coin adjustment needs `reasonCode` and `Idempotency-Key`. Review items carry `referrerMonthCount`; a decided referral gets `409 referral_not_pending`.
- **A-08:** `GET /admin/config/schema` serves `CONFIG_KEY_SPECS` from the contracts package. `GET /admin/config/keys/{key}/history` (viewer and up, paged, newest first) lists each change to one key: who, when, old and new value, and reason; `404` for a key with no spec. `GET /admin/config/versions` (viewer and up, paged by version, newest first) lists every published version with who published it (`publishedBy`) and why (`reason`); no flags or values. A forged cursor is a `400`.
- **A-09:** `PUT /admin/content/{key}` saves a draft. `POST …/publish` (legal items need `legalSignoffOn`), `POST …/rollback` and `GET …/versions` are added. Two new kinds: `template` and `system_gate`.
- **A-10:** audit filters `action`, `from` and `to`, plus `GET /admin/audit/export` (CSV, at most 10,000 rows, PROPOSED).
- **A-11:** `GET`/`POST /admin/staff` and `PATCH /admin/staff/{id}` (`409 staff_exists`, `409 last_admin`). `StaffMe` gains `id`. Switching someone off records when (`staff_users.deactivated_at`); switching them on clears it; staff switched off for 3 years are deleted by the hourly `privacy-requests` job (retention.md §3.1, **Proposed**).

## Changing a contract

1. Edit `packages/contracts/src`.
2. Run `pnpm openapi`. The test `matches the committed file` fails until the generated JSON is committed.
3. Run `pnpm --filter @paisaroll/contracts test`.
4. Update this file if a rule or a route group changed.
