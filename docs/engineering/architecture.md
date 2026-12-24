# Architecture

> Status: v1, written in Phase 0 (2026-12-05). Owner: orchestrator. Source of truth: `docs/plans/master-plan.md` (plan) §6–§10.
> Read with: [offline-sync](offline-sync.md) · [auth-sessions](auth-sessions.md) · [security](security.md) · [observability](observability.md) · [statement-parser](statement-parser.md) (WS5) · [infra/environments](../infra/environments.md) · [infra/terraform](../infra/terraform.md) · [infra/cicd](../infra/cicd.md) · [api](api.md) · [data-model](data-model.md) · `engine-spec.md` (orchestrator).

**Citations.** "plan §6" = master plan. "SH §18.3" = `Shugyo-BRD.pdf`. "PR §05" = `PaisaRoll_V1_BRD.docx`. "research §4" = `stack-research-2026-12.md`. "WS4 README" = `infra/README.md`. Anything beyond those sources is marked **Proposed** and needs the orchestrator's (or the named owner's) agreement before it becomes a rule.

---

## 1. What the system is

PaisaRoll is one TypeScript monorepo (ADR 0001) that ships:

- an Android + iOS app (Expo, ADR 0002) that runs the financial engine on the device, so the quiz, plan and text parser work offline (plan §6);
- a Hono API on Cloud Run (ADR 0003, 0005) backed by Cloud SQL Postgres 17 (ADR 0004);
- a worker and scheduled jobs (ADR 0006), a Python statement parser (ADR 0009, WS5), and an internal admin console behind IAP (ADR 0013).

Every cloud resource is Terraform (C8), every service is a Docker image (plan §7), and CI/CD is GitHub Actions plus EAS for the app (plan §7).

## 2. System context

```
                        +------------------------------------+
  Salaried user ------->|  PaisaRoll app (Android 8+, iOS)   |
  (phone)               |  engine on device, encrypted SQLite|
                        +-----------------+------------------+
                                          | HTTPS, CA-key pinning
                                          v
  Staff (viewer /       +------------------------------------+      paisaroll.com (owner-hosted, D17)
  support / admin) ---->|  PaisaRoll backend, GCP asia-south1|      - .well-known files (App Links,
  Google sign-in        |  api.paisaroll.com                 |        associated domains)
  via IAP               |  admin.paisaroll.com               |      - referral link paths
                        +--+------+------+------+------+-----+      - privacy, terms, deletion page
                           |      |      |      |      |
          +----------------+  +---+--+ +-+----+ +--+---+  +-------------+
          v                   v      | v      | v      |  v             v
   MSG91 SMS OTP     WhatsApp       Expo Push  Play Integrity /   Sentry     PostHog Cloud EU
   (DLT templates)   (OTP fallback) -> FCM,    App Attest         (errors)   (product analytics,
                                       APNs    (verdicts)                     no PII)
                                                       RevenueCat (wired, flag off)
```

Sources: plan §6 diagram and stack table. WhatsApp is shown separately from MSG91 on purpose: **Proposed** — send WhatsApp OTPs through Meta's WhatsApp Cloud API directly, so one provider's outage cannot remove both channels (see [otp-provider-outage](runbooks/otp-provider-outage.md)).

## 3. Containers (deployment view)

Three GCP projects (WS4 README; IDs **Proposed**, Q11): `paisaroll-ops` (Terraform state, GitHub federation, shared image registry), `paisaroll-staging`, `paisaroll-prod`. Each environment project contains the same set of resources:

```
 Internet
    |
    v
 Global HTTPS LB  (managed certs, TLS 1.2+, Cloud Armor: OWASP CRS + per-IP limits)
    |-- api.<domain>  ------------------------------> Cloud Run  api         (Hono, public API)
    |-- admin.<domain> --> IAP (Google sign-in) --+--> Cloud Run  admin-web   (static SPA)
    |                                             +--> Cloud Run  admin-api   (path /admin/*)
    |
 Cloud Run  api ---------+--> Cloud SQL Postgres 17 (private IP, HA in prod, PITR; backups in asia-south2)
    |                    +--> Cloud Run statement-parser (internal; only run-api may invoke)
    |                    +--> Cloud Tasks queues --> Cloud Run worker (internal; OIDC from tasks-invoker)
    |                    +--> Secret Manager (replicas in India only)
    |                    +--> Cloud NAT (static egress IP) --> MSG91, WhatsApp, Expo, Play Integrity, Sentry
    |
 Cloud Scheduler (Asia/Kolkata) --> Cloud Run Jobs (salary-credit, cycle-close, coins, coin-expiry,
                                     bill-reminders, nudges, notifications-dispatch, weekly-checkin,
                                     privacy-requests) + migrate
 Logs --> Cloud Logging bucket in asia-south1 (400 days)   Traces --> Cloud Trace   Metrics/SLOs --> Cloud Monitoring

 paisaroll-ops:  Artifact Registry "containers" (asia-south1) <-- GitHub Actions (OIDC, no keys)
```

| Container          | Image / command (WS4 README, entry files **Proposed** for WS2) | Ingress             | Invoked by                                            | Prod scaling (WS4 `envs/prod/env.tf`)                                                           |
| ------------------ | -------------------------------------------------------------- | ------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `api`              | `api` image, default command                                   | LB only             | Mobile app via LB                                     | min 2, max 30, concurrency 80, 1 GiB, DB pool 2                                                 |
| `admin-api`        | `api` image, `dist/admin.js`                                   | LB only, behind IAP | admin-web via LB path `/admin/*` (**Proposed**, WS10) | min 0, max 3, pool 2                                                                            |
| `worker`           | `api` image, `dist/worker.js`                                  | Internal only       | Cloud Tasks (OIDC as `tasks-invoker`)                 | max 10, concurrency 10, pool 1, timeout 600 s                                                   |
| Scheduled jobs     | `api` image, `dist/jobs.js <job>`                              | n/a (jobs)          | Cloud Scheduler as `scheduler-invoker`                | pool 2 each; `cycle-close` and `coins` 8                                                        |
| `migrate`          | `api` image, `dist/migrate.js`                                 | n/a (job)           | CI before each traffic shift                          | pool 2, no retries                                                                              |
| `admin-web`        | `admin-web` image                                              | LB only, behind IAP | Staff browsers                                        | max 3                                                                                           |
| `statement-parser` | `statement-parser` image (Python 3.13, WS5)                    | Internal only       | `run-api` only (IAM)                                  | max 5, concurrency 2, 2 GiB (WS5's suggestion, adopted on `ws4/infra`; still **Proposed**, Q10) |

All HTTP services answer `GET /health` on `$PORT` 8080, never `/healthz`, because Cloud Run reserves some paths ending in "z" (orchestrator ruling, `docs/plans/STATUS.md`, 2026-12-05). WS4 has moved its probes and uptime check to `/health` on `ws4/infra`; `main` still shows `/healthz` until that branch merges.

Egress: services and jobs use Direct VPC egress with `ALL_TRAFFIC` into a subnet with Private Google Access, plus Cloud NAT with a static address (WS4 `network` and `cloud-run-*` modules). That is one of the routes Google documents for one Cloud Run service to call another whose ingress is internal ([Cloud Run private networking](https://docs.cloud.google.com/run/docs/securing/private-networking)). The parser has no VPC egress because it calls nothing (WS4, WS5).

## 4. Request flows

Every flow below uses the same conventions: the user ID comes from the access token, never from a path or body; every mutating call is idempotent; money is integer paise; days are Asia/Kolkata (IST) dates and timestamps are stored in UTC (plan §6; SH §16).

### 4.1 Quiz offline, then "Save my plan"

```
App (works offline)                         api                              Postgres
-------------------                         ---                              --------
quiz answers --> encrypted SQLite
engine.assess(answers, benchmarks v1)
  --> reveal: identity, ladder, plan,
      gaps, top-3 steps, milestone ETA
      (score stays inside the engine)
[Save my plan] -- needs network --> OTP send/verify (auth-sessions.md) ----> users, consents, sessions
PUT /profile/financial  ----------> validate (contracts) ------------------> financial_profiles (new version)
  (answers + unknown flags +        engine.assess() on the server ---------> assessments (score stored,
   engineVersion, benchmarkVersion)                                            never returned)
                                                                        ---> monthly_plans
           <------------------------ public assessment (no score field)
```

1. The quiz runs entirely on the device with `@paisaroll/engine` and the bundled `data/benchmarks/v1` (plan §6). Answers, including `unknown`, are stored in the encrypted SQLite database, not in MMKV (MMKV holds preferences only, plan §6).
2. The UI receives a public result type that has no score field. The numeric score exists only inside the engine (product rule 1; see §5 rule 2).
3. Saving needs the network. Offline, the app keeps the answers and shows the "No internet" state (SH §18.3).
4. After sign-in the app sends the answers with the engine and benchmark versions it used. The server recomputes with its own engine and stores `engine_version` and `benchmark_version` on the assessment (plan §8 risk table).
5. The server result is authoritative. If it differs from what the device showed (possible while an engine change is rolling out by OTA), the app shows the server result on the next view. **Proposed:** engine version bumps ship to the server before the app OTA, and the golden suite guarantees parity when versions match.
6. Skip path (D2): no answers are sent; tracker setup asks for salary (plan §2.3).

### 4.2 Add an entry offline, then sync

```
App                                                     api (per-user lock)               Postgres
---                                                     -------------------               --------
"Aaj 240 ka lunch" --> engine text parser (on device)
edit-before-save --> one SQLite transaction:
  entries (pending) + outbox event (UUIDv7, idempotency key)
UI updates at once (Rs-a-day recomputed locally)
... later, online ...
POST /entries {events[<=100]} -----------------------> per event: idempotency check,
                                                        validate, apply, version++,
                                                        change_seq -----------------------> entries, event receipts
            <------------------ per-event results + authoritative streak/coins
GET /entries?cursor=... ------------------------------> changes since cursor (incl.
            <------------------ server-made entries)    salary credits, tombstones)
```

The protocol (tables, event shapes, conflict rules, clock handling, retries, tests) is in [offline-sync.md](offline-sync.md). Only entries are written offline; everything else needs the network (SH §18.3).

### 4.3 Statement upload, parse and apply

The parser's request, response, error codes, limits and rules are defined by WS5 in [statement-parser.md](statement-parser.md). This section covers only what happens around it.

```
App                         api                                      statement-parser          Postgres
---                         ---                                      ----------------          --------
consent tick (SH §11.5)
POST /statements  --------> check consent, 5 uploads/day (SH §18.2),
 (multipart: PDF <=10 MB,   size; read body in memory
  optional password)        POST /v1/parse (ID token, X-Request-Id,
                            today=IST date) -----------------------> parse in memory,
                                                                     child process, no files
                            <--------------------------------------- transactions, salary,
                                                                     bills, pattern, warnings
                            drop the PDF bytes (never stored) -------------------------------> statements (audit row)
                            hold parsed rows for apply (Proposed) ---------------------------> import rows (TTL)
          <---------------- pattern + rows + parser messages
review / correct (risk table, plan §8)
POST /statements/{id}/apply> one transaction: entries (source=statement,
                            idempotent per row), bills (SH §11.4),
                            tracker pre-fill (salary, salary day,
                            closing balance only if <=7 days old) -------------------------> entries, bills, tracker_profile
                            enqueue recompute (insights) --> Cloud Tasks
```

- **Synchronous, not queued.** The parse runs inside the upload request (WS5 measures about 0.6 s for 6 months). A Cloud Tasks task is limited to 1 MiB ([quotas](https://docs.cloud.google.com/tasks/docs/quotas)) and the PDF may never be written to storage (SH §11.6, §18.2; plan §6), so the PDF cannot travel through a queue. WS4 has dropped the `statement-parse` queue for this reason; the api calls statement-parser directly (commit 96c7fc5, as on `ws4/infra`; lands on `main` with WS4's PR). Timeouts: parser 20 s (WS5, **Proposed**), parser Cloud Run request 120 s (WS4); **Proposed** api route timeout 60 s.
- **Free while Plus is off.** No HTTP 403 for non-Plus users (plan §2.3; conflict log #10).
- **Parser messages** are plain user-facing text and can be shown as they are (WS5).
- **Held rows (Proposed).** Parsed rows are kept server-side only until apply or 24 hours, whichever comes first, so apply is idempotent and the client cannot change amounts. Table design goes through `data-model.md`.
- **Open points.** How the 6-month averages relate to the plan is Q6. How statement rows avoid double counting days the user already logged by hand is not specified anywhere (PR §05 says each expense is categorised once). **Proposed** for WS6 and product: import rows dated before tracker setup as history; offer later rows as suggestions, skipping any that match a manual entry with the same amount within one day.
- **Edge.** Cloud Armor's OWASP rules may misfire on binary PDF bodies. Staging runs the WAF in preview mode (WS4); tune exclusions for the upload path there before prod enforces it.

### 4.4 Salary day: cycle close, monthly read, push

```
Cloud Scheduler (Asia/Kolkata)
 00:05 --> job salary-credit  --> users whose salary day is today: add a salary entry if at least one
                                  expense in the last 5 days, else mark the balance outdated (SH §10.7)
 00:10 --> job cycle-close    --> per user, after that user's salary-credit step is done:
                                  reconcile plan vs actual (PR §04 "monthly close"), Roll closing =
                                  max(0, opening + contribution - spend), excess recorded (D5),
                                  goal set-aside (SH §10.7), monthly summary final, money type
                                  (10+ expenses, 15+ days, SH §12.7), first grade on the 4th salary day (CL 32),
                                  identity recalculated, next monthly_plan, monthly-read cards
                              --> Cloud Tasks push-fanout, scheduleTime = after quiet hours
 10:00 --> worker --> Expo Push API (<=100 messages/request) --> FCM / APNs --> phone
 10:15 --> worker (delayed task) --> Expo getReceipts --> disable DeviceNotRegistered tokens
 user taps --> app --> GET /insights/monthly-read (server-computed, cached per cycle)
```

- Salary day 29–31 in a short month means the last day of that month (SH §10.7).
- **Ordering (Proposed).** `cycle-close` checks a per-user marker written by `salary-credit` instead of relying on the five-minute gap, so a slow run cannot close a cycle before its salary is credited.
- **Idempotency.** Each job derives keys per user and cycle (for example `salary:<user>:<cycle_start>`, unique `(user_id, cycle_start)` on monthly summaries), so a re-run changes nothing.
- **A member who opens the app before 00:10** gets the new month's plan then. Its Roll opens at what last month has left so far, and the close sets the final opening and, unless the salary changed, that month's plan lines. `salary-day-roll.test.ts` checks it equals the plan the close makes on its own.
- **A missed `cycle-close` is caught up.** Every night's run also closes any cycle that ended in the last 3 (**PROPOSED**, `CYCLE_CLOSE_POLICY.catchUpCycles`) and has no summary: the job was down that night, or the account was waiting for deletion. Oldest first, each opening the next month's Roll. The member ends with the same summaries, plans and coins as if it had run on time (`cycle-close-catch-up.test.ts`), but the coins are dated the day they are given, the identity is worked out only at the newest close, and no salary-day push is sent.
- **Overlapping and killed runs do no harm.** Two runs of one job at once, or a run killed halfway and then repeated, leave the same rows as one clean run. The per-user lock and unique keys do this for the jobs that take one user at a time; an erasure locks its account, the sender locks its recipient, and a withdrawn-analytics deletion is claimed while it runs. Two processes can both upload one export, but it is the same file, and it is announced once. `job-overlap.test.ts` checks every job.
- **One user's failure stays theirs.** `salary-credit`, `cycle-close`, `coins`, `coin-expiry` and `weekly-checkin` run one transaction per user. A user whose transaction fails is rolled back and logged as `job_user_failed` (codes only), the others go on, and the job exits 1 so its one retry takes the rest again. The pushes these jobs plan, `nudges` and `bill-reminders` work the same way, and so does `notifications-dispatch`, which takes its own send lock instead of the write lock and counts these users as `users_failed`.
- **Jobs that go through members take several at once,** as many as they have database connections (`DB_POOL_MAX`: 8 for `cycle-close`, `coins` and `weekly-checkin`, 4 for `nudges`, 2 for the rest), each in its own transaction under its own lock. `notifications-dispatch` has 4 connections but 50 members under way (**PROPOSED**), because most of its time is the push service answering, when it holds no connection. `privacy-requests` takes one at a time. The result is the same as one at a time (`cycle-close-batch.test.ts`, `jobs-at-once.test.ts`); the timings are in [load-and-performance.md](../qa/load-and-performance.md#night-jobs-at-100000-members).
- **A push goes out at most once.** `notifications-dispatch` saves the row as sent before it calls the push service, then marks it failed if the service refuses it. If the job dies between the two, that push is lost and its row still says sent; it is never sent twice.
- **Push timing.** Quiet hours are 22:00–08:00 and non-transactional pushes are capped at 2 a day (plan §4). SH §15 suggests 09:00 for "salary added" and 10:00 for the monthly read. **Proposed:** one salary-day push at 10:00, scheduled with Cloud Tasks `scheduleTime` (up to 30 days ahead is allowed, [quotas](https://docs.cloud.google.com/tasks/docs/quotas)). Push text never contains balance or salary (plan §4), so SH §15's "You can spend ₹X a day" copy cannot be used.
- **Push receipts.** Expo recommends checking receipts about 15 minutes after sending, keeps them 24 hours, and returns `DeviceNotRegistered` when a token is dead ([Expo docs](https://docs.expo.dev/push-notifications/sending-notifications/)).
- Late offline entries for a just-closed cycle are covered in [offline-sync §9](offline-sync.md#9-time-days-and-clocks).

### 4.5 Referral

1. User A shares a link on paisaroll.com (D17; path **Proposed** `/r/<code>`). The share card shows no amounts (plan §3 F).
2. Friend B installs. On Android the code arrives through the Play Install Referrer (WS3 brief). iOS has no install-referrer equivalent, so if the app was not installed, B types or pastes the code (**Proposed**).
3. B verifies a new phone number with OTP and sends the code; the server records a pending referral with B's device attestation verdict ([auth-sessions §3](auth-sessions.md#3-device-attestation)).
4. When B finishes tracker setup, the server runs the engine's referral-eligibility predicate (plan §6 engine, Habits): B's phone is new, B's device is new, attestation passed, setup is complete, and A has had fewer than 5 rewards this month (plan §2.3; conflict log #15).
   - **Proposed** device-novelty signals: Android `ANDROID_ID` plus Play Integrity device recall once it leaves beta ([Play Integrity setup](https://developer.android.com/google/play/integrity/setup)); iOS DeviceCheck per-device bits.
5. Pass: a coin ledger `earn` of 100 for A with idempotency key `referral:<referral_id>`; the Squad Builder badge at 3 friends (plan §3 E). Uncertain or failed: the referral goes to the admin review queue (`/admin/referrals/review`, plan §6).
6. A gets one push, which counts towards the daily cap. Coins have no cash value (product rule 7).

### 4.6 Admin action

```
Staff browser --> admin.<domain> --> LB --> IAP (Google sign-in, allow-list) --> admin-web (SPA)
SPA --> admin.<domain>/admin/users/:id/... --> LB path rule --> IAP --> admin-api
admin-api: verify x-goog-iap-jwt-assertion (ES256, aud = IAP_AUDIENCE, iss) --> staff_users role
         --> authorise (viewer / support / admin) --> one transaction: change + audit_log row
         --> response with PII masked; "reveal" needs a reason and is audited
```

Details: [auth-sessions §8](auth-sessions.md#8-admin-sign-in-iap). Every admin mutation writes `audit_log` (plan §3 I). A coin adjustment, for example, is a coin ledger row whose reference is the audit row.

## 5. Module boundaries and dependency rules

| Package / app            | Purpose                                      | May import                                                      | Must not import                                                                              | Owner (plan §10) |
| ------------------------ | -------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------- |
| `packages/engine`        | Pure financial logic and golden tests        | Nothing at runtime                                              | Any I/O, Node or DOM API (ADR 0101 makes these type errors), React, other workspace packages | WS1              |
| `packages/contracts`     | zod schemas → OpenAPI 3.1, generated clients | zod, `@hono/zod-openapi`                                        | engine internals, `db`                                                                       | Orchestrator     |
| `packages/db`            | Drizzle schema, migrations, seeds            | drizzle-orm, Postgres driver                                    | `apps/*`, `contracts`                                                                        | Orchestrator     |
| `packages/design-tokens` | Light/dark tokens, contrast tests            | Nothing                                                         | Everything else                                                                              | Orchestrator     |
| `packages/ui`            | React Native components, Storybook           | `design-tokens`                                                 | `db`, `contracts`, `apps/*`                                                                  | WS3              |
| `packages/config`        | Not created: the presets are root files (`eslint.config.mjs`, `tsconfig.base.json`, `.prettierrc.json`)           | —                                                               | —                                                                                            | Orchestrator     |
| `apps/mobile`            | Expo app                                     | `engine`, `contracts` (client and types), `design-tokens`, `ui` | `db`, other apps                                                                             | WS3, WS7, WS8    |
| `apps/api`               | api, admin-api, worker, jobs, migrate        | `engine`, `contracts`, `db`                                     | `ui`, other apps                                                                             | WS2, WS6, WS10   |
| `apps/admin`             | Vite SPA                                     | `contracts` (admin client), `design-tokens`                     | `engine`, `db`, `apps/api` internals                                                         | WS10             |
| `apps/statement-parser`  | Python parser                                | Its own dependencies                                            | Any TypeScript package; its contract is its OpenAPI (WS5)                                    | WS5              |

Rules:

1. **The engine is deterministic.** Time, time zone and config are inputs; no clock or random calls inside it. The same version runs on the device and the server (plan §6).
2. **The score never leaves the engine's internal API.** The public result types that UIs and handlers use have no score field. Response schemas in `contracts` are strict, so an extra `score` key fails validation, and the no-score leakage test checks every response (plan §11; [testing §2.2](testing.md#22-api)).
3. **Contracts are the only wire format.** Handlers validate requests and responses with `@hono/zod-openapi` (ADR 0003). The mobile client is generated (openapi-typescript + openapi-fetch, plan §6).
4. **Layers inside `apps/api`** (plan §9): `src/core` (HTTP, auth, DB client, logging, adapters) ← `src/modules/<m>` ← `src/admin` and `src/jobs`. **Proposed:** a module writes only its own tables and exposes a public `index.ts`; other modules call those functions instead of importing internals (enforced with ESLint `no-restricted-imports`).
5. **Adapters behind interfaces.** OTP (MSG91, WhatsApp), push, attestation, billing, parser client and task queue each have a real and a test adapter, chosen by config (plan §8 risks). **Proposed:** the API refuses to start with a test adapter when `APP_ENV=prod`.
6. **Enforcement.** pnpm's isolated installs fail on undeclared imports; ESLint boundary rules (plan §6) cover the rest, because Turborepo's `boundaries` feature is still experimental (research §8); CODEOWNERS protects orchestrator-owned packages (plan §9).

## 6. Environments

| Env       | Where                                                     | Data            | Purpose                                                     |
| --------- | --------------------------------------------------------- | --------------- | ----------------------------------------------------------- |
| `local`   | Docker Compose (`infra/docker/compose.yml`, WS4 M2)       | Synthetic seeds | Development, CI end-to-end runs                             |
| `staging` | GCP `paisaroll-staging`, asia-south1                      | Synthetic only  | Integration, release candidates, load tests, restore drills |
| `prod`    | GCP `paisaroll-prod`, asia-south1; backups in asia-south2 | Real users      | Live service                                                |

Mobile build profiles: `development`, `preview` (staging API), `production` (plan §7). Full detail: [infra/environments.md](../infra/environments.md).

## 7. Capacity model

Target: about 10,000 daily users with 10× headroom (plan §1, §6).

| Quantity                | Value                                                                                                                                                                 | Source / reasoning                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Daily requests          | 10k users × 3 sessions × 15 calls ≈ 450k/day                                                                                                                          | plan §6                                                                           |
| Average rate            | ≈ 5.2 requests/s                                                                                                                                                      | 450,000 ÷ 86,400                                                                  |
| Expected peaks          | ≈ 50 requests/s (salary-day mornings, 21:00 nudge)                                                                                                                    | plan §6                                                                           |
| Load-test target        | **500 requests/s with p95 < 300 ms**                                                                                                                                  | plan §6 (10× the peak)                                                            |
| `api` instances         | min 2, max 30, concurrency 80 → at most 2,400 requests in flight                                                                                                      | WS4 prod env                                                                      |
| Per-instance throughput | **Proposed** planning figure: 100–250 requests/s per instance for JSON plus 1–3 indexed queries (single-threaded Node). 500 requests/s then needs about 2–5 instances | To be measured by k6 ([testing §2.5](testing.md#25-load-k6))                      |
| Database                | Cloud SQL Enterprise edition, 2 vCPU / 8 GB, HA (prod)                                                                                                                | plan §6; WS4 `cloudsql-postgres`                                                  |
| Connection budget       | api 60 + admin-api 6 + jobs 26 + migrate 2 = **94 ≤ 100** (no worker database yet)                                                                                                  | plan §6; WS4 README                                                               |
| Cloud Tasks             | 500 dispatches/s per queue; task ≤ 1 MiB; schedule ≤ 30 days ahead                                                                                                    | [Cloud Tasks quotas](https://docs.cloud.google.com/tasks/docs/quotas)             |
| Expo Push               | ≤ 600 notifications/s per project; ≤ 100 messages per request                                                                                                         | [Expo docs](https://docs.expo.dev/push-notifications/sending-notifications/)      |
| Play Integrity          | 10,000 token requests and 10,000 decryptions per day by default; increases need a linked Play Console project                                                         | [Play Integrity setup](https://developer.android.com/google/play/integrity/setup) |

Consequences:

- **Push fan-out.** WS4's `push-fanout` queue allows 100 dispatches/s. Dispatches/s × messages per task must stay under Expo's 600/s, so **Proposed:** at most 5 messages per task (≤ 500/s), or a lower queue rate if tasks carry full batches of 100.
- **Attestation calls** happen only at OTP verify (the contract carries attestation on `/auth/otp/verify` only); a referral claim uses the result stored on `devices` ([auth-sessions §3](auth-sessions.md#3-device-attestation)). At 10k daily users that is far below 10,000 a day; ask for a quota increase before any campaign that could exceed about 5,000 sign-ups a day (**Proposed**).
- **Data volume (Proposed estimate).** 50–150 entries per active user per month gives roughly 6–18 million entry rows a year at 10k users: small for Postgres with indexes on `(user_id, change_seq)` and `(user_id, entry_date)`.

## 8. Non-functional requirements

| NFR                    | Target                                                                                                                      | Source                        | Verified by                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------- |
| Platforms              | Android 8+ (API 26); iOS 16.4+ (Expo SDK 58 minimum)                                                                        | SH §18.3; research §1         | Build config, device matrix (WS9)                       |
| App size               | < 30 MB                                                                                                                     | SH §18.3; plan §5.8           | Size check after EAS build ([cicd](../infra/cicd.md))   |
| Cold start             | < 2 s on a mid-range Android phone                                                                                          | SH §18.3                      | WS9 device test; Sentry app-start data                  |
| Screen load            | < 1 s                                                                                                                       | SH §18.3                      | WS9; API latency SLO                                    |
| Add-spend response     | ≤ 400 ms                                                                                                                    | plan §5.2 (Doherty threshold) | RNTL and Maestro timing checks (**Proposed**)           |
| API availability       | 99.5% monthly for core APIs                                                                                                 | SH §18.3                      | SLO on 28-day rolling window (WS4 `monitoring`)         |
| API latency            | p95 < 300 ms at 500 requests/s                                                                                              | plan §6                       | k6; latency SLO (95% < 300 ms)                          |
| Offline                | Expense add works offline and syncs later; other features show "No internet"                                                | SH §18.3                      | Sync property and fault tests; Maestro                  |
| Crash-free sessions    | ≥ 99.5%                                                                                                                     | plan §3 KPIs                  | Sentry release health                                   |
| Data export / deletion | Export within 72 h; deletion runs 30 days after the OTP-confirmed request and can be cancelled until then (conflict-log 62) | plan §3 G; SH §14.2           | `privacy-requests` job tests and monitoring             |
| Log retention          | ≥ 1 year, kept in India                                                                                                     | plan §8 (DPDP, CERT-In)       | WS4 `logging` (400 days, asia-south1)                   |
| Recovery               | **Proposed:** RPO ≤ 5 minutes and RTO ≤ 4 hours for data errors (PITR); RPO ≤ 24 hours for loss of asia-south1              | Needs owner sign-off          | [database-restore](runbooks/database-restore.md) drills |

## 9. Scaling path

Adopt each step only when a measurement calls for it (plan §6).

| Step                    | Trigger (**Proposed** thresholds)                                                             | Change                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 0. Baseline             | —                                                                                             | As above                                                   |
| 1. Bigger database      | Cloud SQL CPU above 60% at daily peak for a week, or the connection budget is reached         | Next tier (for example 4 vCPU / 16 GB); revisit pool sizes |
| 2. Read replica         | Insight and admin reads dominate database time                                                | Route those reads to a replica                             |
| 3. Memorystore (Valkey) | Rate-limit or session lookups become hot, or `rate_limits` contention shows in Query Insights | Move counters and caches (ADR 0007)                        |
| 4. GKE Autopilot        | Sidecars needed, long-running workers, or sustained > 1k requests/s (plan §6)                 | Move services; images and Terraform carry over             |

## 10. Known open points

| Point                                                                                                                                                                                                     | Owner             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Health path: `/health` is fixed on `ws4/infra`; `main` still shows `/healthz` until it merges                                                                                                             | WS4, orchestrator |
| Parser sizing: WS5's concurrency 2 / 2 GiB is adopted on `ws4/infra` but still **Proposed** (Q10)                                                                                                         | Owner, WS5        |
| `push-fanout` rate × batch size vs Expo's 600/s (§7)                                                                                                                                                      | WS4, WS6          |
| Statement rows vs manual entries: double counting (§4.3)                                                                                                                                                  | WS6, product      |
| Late entries after cycle close; streak credit vs backdated entries ([offline-sync §9](offline-sync.md#9-time-days-and-clocks))                                                                            | WS1, WS6, product |
