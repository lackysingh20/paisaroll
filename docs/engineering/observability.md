# Observability

> Status: v1 spec, Phase 0 (2026-12-05). Owner: orchestrator; WS4 (Cloud Logging, Monitoring, alerts in Terraform), WS2 (API logging, tracing, metrics), WS3 (app telemetry), WS5 (parser logs).
> Sources: plan §6 (Errors / telemetry, Analytics rows), §7 (`logging`, `monitoring` modules), §8 (logs, CERT-In, DPDP); SH §18.2, §18.3; WS4 `modules/logging`, `modules/monitoring`, `envs/*/main.tf`, bootstrap (branch `ws4/infra`); `statement-parser.md`; `docs/compliance/consents.md`, `docs/compliance/dpdp.md`. Items marked **Proposed** go beyond those sources and need sign-off.

---

## 1. Stack

| Signal | Tool | Where it goes |
|---|---|---|
| Logs | Pino (Node services), JSON lines on stdout; Python `logging` with JSON (parser) | Cloud Logging, India bucket (§2.6) |
| Metrics | Cloud Run and Cloud SQL built-in metrics; OpenTelemetry metrics from the API (**Proposed**) | Cloud Monitoring |
| Traces | OpenTelemetry | Cloud Trace |
| Errors | Sentry (app and API) with PII scrubbing; the parser logs to Cloud Logging only (it receives `SENTRY_DSN` but has no Sentry code or ADR; that is WS5's call) | Sentry |
| Product analytics | PostHog Cloud EU: no PII, amounts banded, autocapture and replay off | PostHog |
| Uptime and SLOs | Cloud Monitoring uptime check and request-based SLOs | Cloud Monitoring (WS4) |

Plan §6 sets Sentry, OpenTelemetry → Cloud Logging / Monitoring / Trace, and PostHog EU. The OpenTelemetry exporter packages are new dependencies; WS2 records them in an ADR (CLAUDE.md §7).

## 2. Logging

### 2.1 Format

Cloud Run reads JSON written to stdout. Each line has (**Proposed** field set, WS2 confirms):

| Field | Content |
|---|---|
| `severity` | `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL` (Pino levels mapped to Cloud Logging names) |
| `message` | Short, constant text, for example `entry batch applied` |
| `time` | ISO 8601 UTC |
| `service`, `env`, `version` | `api` / `admin-api` / `worker` / job name; `APP_ENV`; git SHA |
| `request_id` | From `X-Request-Id` if valid, otherwise generated |
| `logging.googleapis.com/trace` | `projects/<project>/traces/<trace id>`, so Cloud Logging links the line to its trace |
| `logging.googleapis.com/spanId` | Current span |
| `user_id` | Internal user UUID (pseudonymous) when known; never phone, name or email |
| `route`, `status`, `duration_ms` | For request logs; the route template (`/goals/:id`), never the raw path with IDs or query strings |
| `code` | Request logs of an error answer only: the error's stable code (`otp_invalid`, `invalid_request`), as in the response body. Never anything the request carried |
| `code` | Error or outcome code, for example `otp_locked` |

### 2.2 Correlation

| Hop | How the ID travels |
|---|---|
| App → api | The app sends `X-Request-Id` (UUID) on every call and attaches it to Sentry events (**Proposed**) |
| LB → Cloud Run | Google adds trace context; OpenTelemetry continues it |
| api → statement-parser | `X-Request-Id` (8–64 characters from `A-Za-z0-9._-`); the parser echoes and logs it (`statement-parser.md`) |
| api → Cloud Tasks → worker | Task headers carry `traceparent` and `X-Request-Id` (**Proposed**) |
| Scheduler → job | The job logs its Cloud Run execution name (`CLOUD_RUN_EXECUTION`) on every line, and each user it processes is logged by `user_id` only |

### 2.3 Redaction

Rule: **log only fields we chose to log.** Request and response bodies are never logged. Pino `redact` is the safety net for mistakes (plan §8: "No PII, OTP or tokens in logs (Pino redaction)"; SH §18.2: "Never log PAN, OTP, tokens").

| Never logged | Redact paths (**Proposed** starting list) |
|---|---|
| Authorisation and IAP headers, cookies | `req.headers.authorization`, `req.headers.cookie`, `req.headers["x-goog-iap-jwt-assertion"]` |
| Access and refresh tokens | `*.accessToken`, `*.refreshToken` |
| OTP codes | `*.otp`, `*.code` |
| Phone numbers, names, emails | `*.phone`, `*.name`, `*.email` |
| PDF passwords, file names, statement lines | `*.password`, `*.fileName`, `*.description`, `*.narration` |
| User-written text | `*.note`, `*.goalName`, `*.billName` |
| Push tokens | `*.pushToken` |
| Amounts (financial behaviour) | Every field whose name ends in `Paise`, at any depth, and `*.salary` (`apps/api/src/core/logger.ts`) |

Errors are logged by type, code and stack only, never with the request that caused them. `apps/api/test/integration/log-privacy.test.ts` drives the main paths and every scheduled job, working and failing, and refuses any personal value in a line. The parser already follows this (`statement-parser.md`: logs never contain bodies, file names, descriptions, amounts or passwords).

### 2.4 Levels and volume

- `INFO` in prod (`LOG_LEVEL=info`, WS4 `common_env`); `DEBUG` only locally.
- One request log line per request (**Proposed**), plus domain events worth keeping (sign-in, session revoked, privacy request state changes, job summaries).
- Cloud SQL logs connections, locks and DDL, not statement text or per-query durations, because those can carry personal data and would add millions of lines a day (WS4 `cloudsql-postgres`; ADR 0400 CKV2_GCP_13).

### 2.5 What each component logs

| Component | Logs |
|---|---|
| api, admin-api, worker | Request lines; auth events (codes only); sync batch summaries (counts by status); external call outcomes (provider, status, latency) |
| Jobs | Start, end, counts processed, failures by code, execution name |
| statement-parser | `request_id`, method, path, status, duration, error code (`statement-parser.md`) |
| Mobile app | Nothing to device logs in release builds; errors go to Sentry (§5) |
| admin-api | Additionally every staff action to `audit_log` in Postgres (plan §6) |

### 2.6 Where logs live and for how long

| Logs | Location | Retention | Source |
|---|---|---|---|
| Application logs and Data Access audit logs (all non-`_Required` logs) | Project bucket in `asia-south1`; the built-in `_Default` sink is redirected there | 400 days | WS4 `logging` module |
| Admin Activity and System Event audit logs | Google's `_Required` bucket | 400 days, managed by Google | WS4 `logging` comments |
| Ops project (federation, state access) | India bucket, same module | 400 days | WS4 bootstrap |
| Traces | Cloud Trace | Google's default | — |
| Errors | Sentry | Plan default | plan §6 |

Why 400 days: DPDP needs processing logs kept at least a year and CERT-In needs 180 days kept in India (plan §8); 400 leaves margin (WS4).

**Caveat on `_Required`.** Its location follows the organisation's default storage setting, and that setting only applies to resources created after it is set ([Cloud Logging default settings](https://docs.cloud.google.com/logging/docs/default-settings)). WS4 bootstrap sets India as the default when an organisation ID is supplied, before the projects are created. Without an organisation (the personal-Gmail admin mode, Q12), admin-activity audit logs stay in Google's global location (WS4 `infra/README.md`). Counsel should confirm whether that is acceptable for CERT-In's "in India" rule (open point).

### 2.7 Access to logs

- Only the owner and named engineers can read logs (**Proposed**). Data Access audit logs need the private-logs viewer role on top of the normal viewer role.
- Support staff do not read Cloud Logging; they use the admin console, which shows masked data and writes `audit_log`.
- Logs are evidence during an incident; nobody deletes or edits them ([incident-response](runbooks/incident-response.md)).

## 3. Metrics and SLOs

### 3.1 Service level objectives

SH §18.3 sets 99.5% monthly availability for core APIs. WS4 implements it as request-based SLOs on the `api` Cloud Run service over a rolling 28 days (`modules/monitoring`, `envs/*/main.tf`):

| SLO | Target | Measured as | Error budget (28 days) |
|---|---|---|---|
| Availability | 99.5% | Requests to `api` that are not `5xx` | 0.5% of requests |
| Latency | 95% under 300 ms | Cloud Run request latencies for `api` | 5% of requests |

The latency SLO matches the load-test target of p95 under 300 ms at 500 requests/s (plan §6, §11).

**Burn-rate alerts** (WS4, following the Google SRE workbook):

| Alert | Condition | Severity |
|---|---|---|
| Fast burn | Burn rate above 14.4× over 1 hour | Page (P1) |
| Slow burn | Burn rate above 6× over 6 hours | Warn (P2) |

**Proposed** additional objectives (WS2 and WS6 emit the metrics; WS4 adds the alerts):

| Objective | Target | Signal |
|---|---|---|
| Scheduled jobs | Every daily job succeeds once per IST day | Cloud Run job execution results; a missing success by 06:00 IST alerts |
| OTP delivery | 95% of OTP messages delivered within 30 seconds, per hour | MSG91 delivery reports and WhatsApp status callbacks |
| OTP conversion | Verified sign-ins per send no more than 50% below the same hour last week | `otp_send_total`, `otp_verify_total` |
| Sync freshness | p95 oldest-outbox age under 10 minutes for clients that push | `sync_outbox_age_seconds` ([offline-sync §15](offline-sync.md#15-what-we-measure)) |
| Push delivery | Expo receipt errors under 2%, excluding `DeviceNotRegistered` | Receipt checks |
| Statement parsing | 95% of parses finish within 5 seconds; service errors (not user errors such as `unreadable`) under 1% | api metrics around parser calls |

### 3.2 Platform alerts already in Terraform

| Alert | Condition | Source |
|---|---|---|
| Uptime | `GET https://api.<host>/health` failing from 2 or more locations for 5 minutes | WS4 `monitoring` (path `/health` on `ws4/infra`) |
| Cloud SQL CPU | Above 80% for 10 minutes | WS4 |
| Cloud SQL disk | Above 85% for 10 minutes | WS4 |
| One-time codes failing | More than 20% of sends refused by the provider over 5 minutes (**Proposed**) | WS4 `monitoring` (`otp_send_failures`) |
| One-time codes surging | More sends in an hour than a set number. **Proposed, off:** the owner sets the number from beta traffic | WS4 `monitoring` (`otp_sends_per_hour`) |
| Erasure job failing | 3 failed runs of `privacy-requests` within 3 hours, so 3 in a row (retention §7.3) | WS4 `monitoring` (`job_failure_alerts`) |
| Budget | Monthly budget per project (₹40,000 prod, ₹10,000 staging, **Proposed** values) | WS4 |

Every alert links to the runbook section that says what to do: [service alerts](runbooks/service-alerts.md), or the runbook named there. `e2e/sweeps/alert-runbooks.mjs` checks both directions.

### 3.3 Application metrics (Proposed)

Emitted with OpenTelemetry to Cloud Monitoring. **Labels never include user IDs, phone numbers or other high-cardinality values.**

| Metric | Labels |
|---|---|
| `otp_send_total` | `channel` (sms, whatsapp), `result` |
| `otp_verify_total` | `result` (ok, invalid, expired, locked) |
| `otp_delivery_seconds` | `channel` |
| `auth_refresh_total` | `result` (ok, invalid, reused, revoked) |
| `sync_events_total` | `op`, `status` (applied, duplicate, rejected, gone), `code` |
| `sync_outbox_age_seconds` | — |
| `sync_resync_total` | `reason` (cursor_expired, epoch) |
| `job_users_processed_total` | `job`, `result` |
| `push_sent_total`, `push_receipt_total` | `type`, `status` |
| `statement_parse_seconds`, `statement_parse_total` | `result` (ok or error code) |
| `external_call_seconds` | `provider` (msg91, whatsapp, expo, play_integrity, app_attest), `result` |
| `db_pool_waiting` | `service` |

## 4. Tracing

| Item | Rule |
|---|---|
| SDK | OpenTelemetry for Node in api, admin-api, worker and jobs; HTTP and Postgres instrumentation |
| Propagation | W3C `traceparent`; continued from the load balancer; forwarded to the parser and through Cloud Tasks (§2.2) |
| Sampling | **Proposed:** 10% head sampling in prod, 100% in staging and local |
| Attributes | Route template, status, durations, row counts. **No** personal data, no SQL parameter values, no user IDs (logs carry the user ID) |
| Parser | Echoes `X-Request-Id` today; Python tracing can follow later |

## 5. Errors (Sentry)

| Item | Rule |
|---|---|
| Projects | Mobile app (`@sentry/react-native`) and the Node services. WS4 also gives the statement-parser the `sentry-dsn` secret, but the parser doesn't use Sentry yet (WS5's call, with an ADR) |
| Personal data | `sendDefaultPii` off; a `beforeSend` hook strips request bodies, headers, query strings and user fields other than the internal user ID; Sentry's server-side scrubbing and "don't store IP addresses" turned on (**Proposed** settings). The app reports crashes from launch; before sign-in an event carries no user ID at all (owner, 2026-12-10, conflict log 77), including the random per-install ID the native SDKs would fill in (`apps/mobile/src/core/telemetry/sentry.ts`, `scrub.ts`). Native crash reports don't pass `beforeSend`, so the app sets an empty user until sign-in, which stops the SDKs filling it in; sessions keep the install ID for the crash-free rate (conflict log 107, M4). Read in the SDKs' source, not yet checked on a phone |
| Breadcrumbs | Navigation and HTTP breadcrumbs keep route templates only; console breadcrumbs off in release |
| Releases | Services: git SHA. App: version, build number and EAS Update ID, with source maps uploaded from CI (**Proposed**; [infra/cicd §6](../infra/cicd.md#6-mobileyml)) |
| Environments | `APP_ENV` (`local`, `staging`, `prod`) |
| Sampling | All errors. Sentry performance tracing on the server off (OpenTelemetry covers it); session replay off (**Proposed**) |
| Residency | Sentry stores data outside India; the transfer is covered in `docs/compliance/dpdp.md` §7–8 |

**Checked on the built bundles**, in each package's `build`, so CI fails if one lets something through:

- **App:** `apps/mobile/scripts/bundle-scrub.mjs` takes the options the exported bundle gives Sentry, plants a marked value for every field the api's logger hides in every part of an event (user, request, breadcrumbs, extras, tags, contexts, error details), sends it through Sentry's own client with a fake transport, and looks for the marks. `beforeSend` keeps only the contexts the SDKs fill in themselves, and drops tags named like a hidden field; the app's one tag, `code`, is an outcome code.
- **Api, admin-api, worker, jobs:** `apps/api/scripts/bundle-logs.mjs` logs the same fields with each bundle's own logger. These services have **no Sentry client yet**: they read `SENTRY_DSN` and nothing sends to it. The check fails when a client lands, until its `beforeSend` is checked there too.

## 6. Product analytics (PostHog)

| Rule | Source |
|---|---|
| PostHog Cloud EU; autocapture off; session replay off | plan §6 |
| No personal data: no phone, name, email, free text, or exact amounts. Amounts appear only as bands | plan §6 |
| Analytics only with the `analytics` consent (not in the contract's consent types yet; pending a contract change), as `docs/compliance/consents.md` §4.3 and §10 define (Proposed there, legal sign-off) | consents.md |
| Distinct ID is the pseudonymous user UUID, set only after the user allows analytics; no install ID and no PostHog identity before sign-up (owner, 2026-12-10, conflict log 78; `events.md` §2) | — |
| Client IP discarded and GeoIP enrichment off in project settings (**Proposed**) | — |
| Event catalogue in `docs/product/events.md` (planned, plan §9); a test checks every event against it ([testing §3](testing.md#3-cross-cutting-rules)) | plan §9 |
| Flags and remote config come from our `/config` endpoint, not PostHog flags | plan §6 |

## 7. Alerts and routing

WS4's alerts notify the email addresses in `notification_emails` (GitHub secret `ALERT_EMAILS`). Email alone will not wake anyone at 3 am, and CERT-In's 6-hour clock starts when we notice an incident (plan §8).

| Severity | Examples | Response | Channel |
|---|---|---|---|
| P1 | Fast SLO burn; uptime failing; OTP delivery collapse; suspected breach | Start [incident-response](runbooks/incident-response.md) now, any hour | Email plus **Proposed** phone channel (Cloud Monitoring's mobile app or SMS channel) |
| P2 | Slow burn; Cloud SQL CPU or disk; a failed scheduled job; push receipt errors; drift plan failure | Same day | Email |
| P3 | Budget threshold; OSV-Scanner finding | Weekly review | Email |

**Proposed:** the owner names a primary and a backup on-call person before closed beta; the contact list lives with the incident runbook.

## 8. Dashboards (Proposed)

Defined in Terraform by WS4 so they are versioned and reviewed:

| Dashboard | Panels |
|---|---|
| API | Requests, errors, p50/p95/p99 latency, instances, SLO burn |
| Database | CPU, memory, disk, connections vs the 86-connection budget, Query Insights links |
| Jobs | Last success per job, duration, users processed, failures |
| Sign-in | OTP sends by channel, delivery time, verify results, locks, refresh reuse |
| Sync | Events by status, oldest outbox age, resyncs |
| Push | Sent, receipt errors, invalid tokens removed |
| Edge | Cloud Armor allowed, denied (`403`), throttled (`429`) by rule |
| Parser | Parses, durations, error codes |

## 9. Open points

| Point | Owner |
|---|---|
| Admin-activity audit logs in India need an organisation (§2.6, Q12) | Owner, counsel |
| A phone-capable alert channel and named on-call people (§7) | Owner |
| The job registry has `notifications-dispatch` every 5 minutes and `nudges` every 15 minutes (`apps/api/src/jobs/registry.ts`); WS4's Terraform schedules for both are still to come | WS4 |
| Job-success, OTP delivery-time and OTP conversion alerts are not yet in Terraform (§3.1) | WS4 |
| OpenTelemetry exporter choice and its ADR (§1) | WS2 |

## 10. Sources

- Master plan §6, §7, §8, §9, §11; SH §18.2, §18.3; CLAUDE.md §7.
- WS4: `infra/README.md`, `infra/terraform/modules/{logging,monitoring,cloudsql-postgres}`, `envs/*/main.tf`, bootstrap, ADR 0400 (branch `ws4/infra`).
- `docs/engineering/statement-parser.md`; `docs/compliance/consents.md`; `docs/compliance/dpdp.md`; `docs/product/notifications.md`.
- Google Cloud: [Cloud Logging default settings](https://docs.cloud.google.com/logging/docs/default-settings); Google SRE workbook, "Alerting on SLOs" (multi-window burn rates).
