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
4. **Errors** use one shape: `{"error": {"code", "message", "requestId?", "retryAfterSeconds?", "attemptsLeft?", "reason?"}}`. `code` is stable and machine-readable; the contract lists every code in `ErrorCode` (`packages/contracts/src/common.ts`). `message` is plain, kind text that can be shown to the user. Request-validation failures return `400 invalid_request`, and so does a JSON body over 256 KB. Unknown paths return `404 not_found`. `retryAfterSeconds` comes with 423, 429 and some 503s (same as the `Retry-After` header); `attemptsLeft` comes with `otp_invalid`. `reason` comes with `session_revoked` when the session ended because the account was opened on another phone (`signed_in_elsewhere`) or because reuse detection revoked its refresh family (`refresh_reused`); it is absent for other revocations (logout, the same phone signing in again, support, account deletion), on both an api call and `POST /auth/refresh` ([auth-sessions §10](auth-sessions.md)).
   - **Clients tolerate unknown codes.** The schema types `code` as `ErrorCode` *or* any string, because older app builds will meet codes added later. An unknown code is treated as a general failure and its `message` is shown.
5. **Auth:** every app route needs a bearer token except `/health`, `/config`, `/auth/otp/send`, `/auth/otp/verify`, `/auth/refresh`, `/metrics/funnel` (anonymous counters), `/web/privacy/delete/otp` and `/web/privacy/delete` (the web deletion page Play requires), and `/webhooks/revenuecat` (which uses a shared secret). Every admin route except `/health` needs IAP. Both rules are tests, and the public list is mirrored in the app (`PUBLIC_ROUTES`) and the API authz test. The web deletion routes answer CORS only for `https://paisaroll.com`, and only on `/web/*`. Every worker route except `/health` needs a Google-signed OIDC ID token from Cloud Tasks (`aud` = `TASKS_WORKER_URL`, `email` = `TASKS_INVOKER_SA`).
6. **Sensitive actions need a fresh OTP:** phone change, data export and account deletion (`OtpProof`).
7. **Times** are ISO 8601 with offset. Calendar dates are `YYYY-MM-DD` in Asia/Kolkata.
8. **Coin and money actions carry an `Idempotency-Key` header** (one UUID per user action, reused on retries): `POST /streak/freezes`, `POST /themes/{theme}/purchase`, `POST /goals/{id}/deposits` and `POST /bills/{id}/paid`. A retry with the same key returns the first result; the same key with a different body is `409 idempotency_key_reused`. Offline entry events use their `eventId` as the key instead (`offline-sync.md`). A deposit may also carry `recordedAt` and `clientTime` (the device clock at save and at send; not part of the same-body check): one that arrives more than 5 minutes after it was recorded is a background deposit and plans N15 or N20 (conflict-log 95). A contract test requires the header on these four routes. `POST /goals` and `POST /bills` take the same header, but it is optional: an app that doesn't send it can still make two on a retry. A retry after the goal or bill was edited returns it as it is now. In admin-api, `POST /admin/coins/adjust` works the same way.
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

`GET /admin/me`; `GET /admin/users/search?phone=`; `GET /admin/users/{id}` (masked); `POST /admin/users/{id}/reveal`, `/sessions/revoke`, `/otp/unlock` (each needs a reason); `GET /admin/privacy/requests`; `POST /admin/coins/adjust` (admin only); `GET /admin/referrals/review`, `POST /admin/referrals/{id}/decision`; `GET/PUT /admin/config`; `GET /admin/content`, `PUT /admin/content/{key}`; `GET /admin/audit`. Roles are viewer, support and admin. Every write and every reveal goes to the audit log.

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
- **A-10:** audit filters `action`, `from` and `to`, plus `GET /admin/audit/export` (CSV, at most 10,000 rows, PROPOSED). The file:
  - One header row, then one row an entry, newest first, with the filters on screen. Lines end in CRLF. UTF-8, with no byte order mark.
  - Columns, in this order: `id`, `at`, `actor_type`, `actor`, `action`, `target_user_id`, `reason`. They are the list's own fields and nothing more: IDs and the staff member's written reason, never a member's number, name or email.
  - `at` is ISO 8601 in UTC, such as `2026-12-02T04:00:00.000Z`. The file's name has the day in India.
  - A value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a `'` in front, so a spreadsheet never runs it as a formula.
  - Past 10,000 rows the oldest are left out. The `audit.export` row records that (`truncated`); the file and the console don't say so.
- **A-11:** `GET`/`POST /admin/staff` and `PATCH /admin/staff/{id}` (`409 staff_exists`, `409 last_admin`). `StaffMe` gains `id`. Switching someone off records when (`staff_users.deactivated_at`); switching them on clears it; staff switched off for 3 years are deleted by the hourly `privacy-requests` job (retention.md §3.1, **Proposed**).

## Every route: sign-in, statuses and codes

Methods, paths, sign-in and statuses are the ones in the OpenAPI documents. `declared-errors.test.ts` fails when a status here differs from the contract, and the integration run fails when a route sends an error status, code or body that isn't documented (`apps/api/test/support/declared-errors.ts`). The last column names the codes behind them. A route can also send the codes every route shares, which the tables don't repeat:

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | The body, path, query or a header fails validation, or a value isn't allowed there |
| 401 | `unauthorized`, `token_expired`, `session_revoked` | No valid token, an expired one, or an ended session. Admin routes send `unauthorized` only |
| 403 | `deletion_scheduled` | App routes, while the account waits to be deleted. `GET /me`, `POST /privacy/delete/cancel` and `POST /auth/logout` still work |
| 403 | `forbidden` | Admin routes: not on the staff list, switched off, a role too low, or a cross-site write |
| 404 | `not_found` | An unknown path, on any service. Under `/admin` the sign-in check comes first, so a request that isn't signed in gets 401 |
| 500 | `internal_error` | A failure on our side. Not in the OpenAPI documents |
| 503 | `internal_error` | The database connection was lost, for example in a restart or a failover. Safe to retry. No `Retry-After`, so phones spread their retries. Not in the OpenAPI documents |

### App API routes

| Route | Sign-in | Success | Error statuses | Codes of its own |
|---|---|---|---|---|
| `GET /health` | Public | 200 | — | — |
| `GET /config` | Public | 200 | 503 | 503 `config_unavailable` |
| `POST /metrics/funnel` | Public | 204 | 400, 429 | 400 also for a day that is neither today nor yesterday in IST; 429 `rate_limited` |
| `POST /auth/otp/send` | Public; bearer when `purpose` is not `login` | 202 | 400, 401, 403, 423, 429, 503 | 400 `whatsapp_not_available`, `same_phone`, `phone_mismatch`; 401 only when `purpose` is not `login`; 423 `otp_locked`; 429 `otp_rate_limited`, `otp_resend_too_soon`, `rate_limited`; 503 `otp_send_failed` |
| `POST /auth/otp/verify` | Public | 200 | 400, 410, 423, 429, 503 | 400 `otp_invalid`, `consents_required`, `age_confirmation_required`, `consent_version_outdated`; 410 `otp_expired`; 423 `otp_locked`; 429 `rate_limited`; 503 `config_unavailable` |
| `POST /auth/refresh` | Public | 200 | 400, 401, 429 | 401 `refresh_invalid`, `refresh_reused`, `session_revoked`; 429 `rate_limited` |
| `POST /auth/logout` | Bearer, also during a deletion wait | 204 | 400, 401 | — |
| `GET /me` | Bearer, also during a deletion wait | 200 | 401 | — |
| `PATCH /me` | Bearer | 200 | 400, 401, 403 | — |
| `POST /me/phone` | Bearer | 200 | 400, 401, 403, 409, 410, 423 | 400 `otp_invalid`, `same_phone`; 409 `phone_in_use`; 410 `otp_expired`; 423 `otp_locked` |
| `GET /me/moments` | Bearer | 200 | 401, 403 | — |
| `PUT /me/moments/{moment}` | Bearer | 204 | 400, 401, 403 | — |
| `GET /consents` | Bearer | 200 | 401, 403 | — |
| `PUT /consents/{type}` | Bearer | 200 | 400, 401, 403, 409, 503 | 409 `consent_not_changeable`, `consent_version_outdated`; 503 `config_unavailable` |
| `GET /devices` | Bearer | 200 | 400, 401, 403 | — |
| `PUT /devices/push-token` | Bearer | 204 | 400, 401, 403 | — |
| `GET /notification-prefs` | Bearer | 200 | 401, 403 | — |
| `PUT /notification-prefs` | Bearer | 200 | 400, 401, 403 | — |
| `POST /privacy/export` | Bearer | 202 | 400, 401, 403, 410, 423 | 400 `otp_invalid`; 410 `otp_expired`; 423 `otp_locked` |
| `GET /privacy/export/{id}` | Bearer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /privacy/delete` | Bearer | 202 | 400, 401, 403, 410, 423 | 400 `otp_invalid`; 410 `otp_expired`; 423 `otp_locked` |
| `POST /privacy/delete/cancel` | Bearer, also during a deletion wait | 200 | 400, 401, 404 | 404 `not_found` when no deletion is waiting |
| `POST /web/privacy/delete/otp` | Public | 202 | 400, 423, 429 | 423 `otp_locked`; 429 `otp_rate_limited`, `otp_resend_too_soon`, `rate_limited` |
| `POST /web/privacy/delete` | Public | 202 | 400, 410, 423, 429 | 400 `otp_invalid`; 410 `otp_expired`; 423 `otp_locked`; 429 `rate_limited` |
| `GET /entitlements` | Bearer | 200 | 401, 403 | — |
| `POST /webhooks/revenuecat` | Shared secret | 200 | 400, 401 | 401 `unauthorized` for a wrong or missing secret |
| `GET /profile/financial` | Bearer | 200 | 401, 403, 404 | 404 `quiz_not_taken` |
| `PUT /profile/financial` | Bearer | 200 | 400, 401, 403, 409, 422 | 409 `version_conflict`; 422 `under_18` |
| `GET /assessment` | Bearer | 200 | 401, 403, 404 | 404 `quiz_not_taken` |
| `GET /plan/current` | Bearer | 200 | 401, 403, 404 | 404 `quiz_not_taken`, `tracker_not_set_up` |
| `GET /plan/history` | Bearer | 200 | 400, 401, 403 | — |
| `GET /tracker/profile` | Bearer | 200 | 401, 403, 404 | 404 `tracker_not_set_up` |
| `PUT /tracker/profile` | Bearer | 200 | 400, 401, 403 | — |
| `GET /tracker/summary` | Bearer | 200 | 401, 403, 404 | 404 `tracker_not_set_up` |
| `PUT /tracker/balance` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up` |
| `GET /cycles` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up` |
| `GET /categories/map` | Bearer | 200 | 401, 403 | — |
| `PUT /categories/map` | Bearer | 200 | 400, 401, 403 | — |
| `POST /entries` | Bearer | 200 | 400, 401, 403, 413, 429, 503 | 403 `device_mismatch`; 413 `batch_too_large`; 429 `rate_limited` |
| `GET /entries` | Bearer | 200 | 400, 401, 403, 410 | 410 `cursor_expired` |
| `GET /cycles/{start}/entries` | Bearer | 200 | 400, 401, 403, 404 | 404 `not_found`, `tracker_not_set_up` |
| `POST /parser/corrections` | Bearer | 202 | 400, 401, 403 | 403 `consent_required` |
| `GET /goals` | Bearer | 200 | 400, 401, 403 | — |
| `POST /goals` | Bearer | 201 | 400, 401, 403, 404, 409 | 404 `quiz_not_taken`; 409 `goal_limit_reached`, `emergency_goal_exists`, `idempotency_key_reused` |
| `PATCH /goals/{id}` | Bearer | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `goal_not_active` |
| `DELETE /goals/{id}` | Bearer | 204 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /goals/{id}/deposits` | Bearer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /goals/{id}/deposits` | Bearer | 201 | 400, 401, 403, 404, 409, 422 | 404 `not_found`; 409 `idempotency_key_reused`, `goal_not_active`, `cycle_closed`; 422 `withdrawal_exceeds_saved` |
| `GET /bills` | Bearer | 200 | 400, 401, 403 | — |
| `POST /bills` | Bearer | 201 | 400, 401, 403, 409 | 409 `idempotency_key_reused` |
| `PATCH /bills/{id}` | Bearer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `DELETE /bills/{id}` | Bearer | 204 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /bills/{id}/paid` | Bearer | 200 | 400, 401, 403, 404, 409 | 404 `not_found`, `tracker_not_set_up`; 409 `idempotency_key_reused`, `bill_already_settled`, `cycle_closed` |
| `POST /bills/{id}/skip` | Bearer | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `bill_already_settled` |
| `POST /statements` | Bearer | 200 | 400, 401, 403, 413, 422, 429, 503 | 400 `consent_required`, `consent_version_outdated`; 413 `statement_too_large`; 422 `statement_not_pdf`, `statement_unreadable`, `statement_password_required`, `statement_password_incorrect`, `statement_too_short`, `statement_no_transactions`, `statement_unsupported_layout`; 429 `rate_limited`; 503 `statement_parser_unavailable` |
| `GET /statements` | Bearer | 200 | 400, 401, 403 | — |
| `POST /statements/{id}/apply` | Bearer | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `statement_already_applied` |
| `DELETE /statements/{id}/data` | Bearer | 204 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /insights/summary` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up`, or `not_found` for an unknown cycle |
| `GET /insights/today` | Bearer | 200 | 401, 403 | — |
| `GET /insights/daymap` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up`, or `not_found` for an unknown cycle |
| `GET /insights/year` | Bearer | 200 | 401, 403, 404 | 404 `tracker_not_set_up` |
| `GET /insights/money-type` | Bearer | 200 | 401, 403 | — |
| `GET /insights/report-card` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up`, or `not_found` for an unknown cycle |
| `GET /insights/monthly-read` | Bearer | 200 | 400, 401, 403, 404 | 404 `tracker_not_set_up`, or `not_found` for an unknown cycle |
| `GET /insights/monthly-reads` | Bearer | 200 | 401, 403 | — |
| `GET /streak` | Bearer | 200 | 401, 403 | — |
| `POST /streak/freezes` | Bearer | 200 | 400, 401, 403, 409 | 409 `insufficient_coins`, `max_freezes_held`, `idempotency_key_reused` |
| `GET /coins` | Bearer | 200 | 401, 403 | — |
| `GET /coins/history` | Bearer | 200 | 400, 401, 403 | — |
| `GET /coins/pending` | Bearer | 200 | 401, 403 | — |
| `GET /badges` | Bearer | 200 | 401, 403 | — |
| `GET /themes` | Bearer | 200 | 401, 403 | — |
| `POST /themes/{theme}/purchase` | Bearer | 200 | 400, 401, 403, 409 | 409 `theme_owned`, `insufficient_coins`, `idempotency_key_reused` |
| `PUT /themes/selected` | Bearer | 200 | 400, 401, 403, 409 | 409 `theme_not_owned` |
| `GET /referrals` | Bearer | 200 | 401, 403 | — |
| `GET /checkins/current` | Bearer | 200 | 401, 403 | — |
| `POST /checkins/{id}/complete` | Bearer | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `checkin_already_completed` |

### admin-api routes

Every `/admin/*` route needs IAP. "Sign-in" is the lowest staff role the route takes; roles add up, so support can do all a viewer can and an admin can do everything.

| Route | Sign-in | Success | Error statuses | Codes of its own |
|---|---|---|---|---|
| `GET /health` | Public | 200 | — | — |
| `GET /admin/me` | Viewer | 200 | 401, 403 | — |
| `GET /admin/users/search` | Viewer | 200 | 400, 401, 403 | — |
| `POST /admin/users/search` | Viewer | 200 | 400, 401, 403 | — |
| `GET /admin/users/{id}` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/users/{id}/tracker` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/users/{id}/coins` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/users/{id}/referrals` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/users/{id}/notifications` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /admin/users/{id}/reveal` | Support | 200 | 400, 401, 403, 404, 429 | 404 `not_found`; 429 `rate_limited` |
| `POST /admin/users/{id}/sessions/revoke` | Support | 204 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /admin/users/{id}/otp/unlock` | Support | 204 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /admin/users/{id}/consents/{type}/withdraw` | Support | 204 | 400, 401, 403, 404, 409, 503 | 404 `not_found`; 409 `consent_not_changeable`; 503 `config_unavailable` |
| `GET /admin/privacy/requests` | Viewer | 200 | 400, 401, 403 | — |
| `POST /admin/privacy/requests/{id}/retry` | Support | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `privacy_request_not_retryable` |
| `GET /admin/privacy/requests/{id}/notes` | Support | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /admin/privacy/requests/{id}/notes` | Support | 201 | 400, 401, 403, 404 | 404 `not_found` |
| `POST /admin/coins/adjust` | Admin | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `insufficient_coins`, `idempotency_key_reused` |
| `GET /admin/referrals/review` | Viewer | 200 | 400, 401, 403 | — |
| `POST /admin/referrals/{id}/decision` | Support (reject), Admin (approve) | 200 | 400, 401, 403, 404, 409 | 404 `not_found`; 409 `referral_not_pending` |
| `GET /admin/config` | Viewer | 200 | 401, 403, 503 | 503 `config_unavailable` |
| `PUT /admin/config` | Admin | 200 | 400, 401, 403, 409, 503 | 403 also for a locked key; 409 `version_conflict`; 503 `config_unavailable` |
| `GET /admin/config/versions` | Viewer | 200 | 400, 401, 403 | — |
| `GET /admin/config/schema` | Viewer | 200 | 401, 403 | — |
| `GET /admin/config/keys/{key}/history` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/content` | Viewer | 200 | 400, 401, 403 | — |
| `PUT /admin/content/{key}` | Support | 200 | 400, 401, 403, 409 | 403 also for a `consent.*` key; 409 `version_conflict` |
| `POST /admin/content/{key}/publish` | Admin | 200 | 400, 401, 403, 404, 409 | 403 also for a `consent.*` key; 404 `not_found`; 409 `version_conflict` |
| `POST /admin/content/{key}/rollback` | Admin | 200 | 400, 401, 403, 404, 409 | 403 also for a `consent.*` key; 404 `not_found`; 409 `version_conflict` |
| `GET /admin/content/{key}/versions` | Viewer | 200 | 400, 401, 403, 404 | 404 `not_found` |
| `GET /admin/audit` | Viewer | 200 | 400, 401, 403 | — |
| `GET /admin/audit/export` | Admin | 200 | 400, 401, 403 | — |
| `GET /admin/staff` | Admin | 200 | 400, 401, 403 | — |
| `POST /admin/staff` | Admin | 201 | 400, 401, 403, 409 | 409 `staff_exists` |
| `PATCH /admin/staff/{id}` | Admin | 200 | 400, 401, 403, 404, 409 | 403 also for your own row; 404 `not_found`; 409 `last_admin` |

## Changing a contract

1. Edit `packages/contracts/src`.
2. Run `pnpm openapi`. The test `matches the committed file` fails until the generated JSON is committed.
3. Run `pnpm --filter @paisaroll/contracts test`.
4. Update this file if a rule, a route, its sign-in, a status or a code changed.
