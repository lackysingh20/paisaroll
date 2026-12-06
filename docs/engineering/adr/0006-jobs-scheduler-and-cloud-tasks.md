# ADR 0006: Cloud Scheduler, Cloud Run Jobs and Cloud Tasks

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Daily work happens at fixed IST times: salary credit, cycle close, coins, coin expiry, bill reminders, the weekly check-in and privacy runs (plan §6). Reminders and push sending run every few minutes instead, because each user picks their reminder time.
- Per-user async work (push fan-out, data exports) should not block requests (plan §6).
- The plan wants serverless, Terraform-managed jobs with no extra broker (plan §6).

## Decision

- **Cloud Scheduler → Cloud Run Jobs** for scheduled work. Each job runs the `api` image as `dist/jobs.js <job>` under the `run-jobs` account; Scheduler invokes it as `scheduler-invoker` (WS4). Times are Asia/Kolkata:

  | Job | Time |
  |---|---|
  | `salary-credit` | 00:05 daily |
  | `cycle-close` | 00:10 daily |
  | `coins` | 01:00 daily |
  | `coin-expiry` | 02:00 daily |
  | `bill-reminders` | 10:00 daily |
  | `nudges` | Every 15 minutes (each user's reminder time, in 15-minute steps; plan §6 said 21:00, conflict-log 60) |
  | `notifications-dispatch` | Every 5 minutes |
  | `weekly-checkin` | Sunday 19:00 (**Proposed**, Q3) |
  | `privacy-requests` | Hourly (**Proposed**, WS4) |

- **Cloud Tasks → `worker`** for per-user async work. The api and worker enqueue; tasks call the internal `worker` service with an OIDC token for `tasks-invoker` (WS4). Queues (WS4): `push-fanout`, `exports`. The `statement-parse` queue was dropped: a PDF can't travel in a 1 MiB task and is never stored, so the api calls statement-parser directly (96c7fc5, as on `ws4/infra`; lands on `main` with WS4's PR).
- **Every handler is idempotent** (plan §6), with keys such as `salary:<user>:<cycle_start>` (architecture §4.4).

## Consequences

- No broker to run; retries and rate limits are queue settings in Terraform.
- Cloud Tasks limits apply: a task is at most 1 MiB, can be scheduled at most 30 days ahead, a queue dispatches at most 500 tasks/s, and an HTTP task's deadline is 15 s to 30 minutes ([Cloud Tasks quotas](https://docs.cloud.google.com/tasks/docs/quotas)). A statement PDF can't travel in a task, so parsing is synchronous in the upload request (architecture §4.3); the `statement-parse` queue has no clear use yet.
- `push-fanout` dispatch rate × messages per task must stay under Expo's 600 notifications/s (ADR 0010; architecture §7).
- Enqueueing is not part of the database transaction (unlike pg-boss). **Proposed:** write the intent row first, enqueue after commit, and let a sweep re-enqueue intents that never ran.
- A failed job must alert ([observability §3.1](../observability.md#31-service-level-objectives)).
- `docs/product/notifications.md` §4 describes a dispatcher every 5 minutes and reminder-slot runs every 15 minutes, which are not in this schedule yet (open point for WS6, WS4 and product).

## Alternatives considered

| Option | Why not |
|---|---|
| pg-boss (research's first choice) | Transactional enqueue inside Postgres, but needs an always-running worker process and adds queue load to the database; Cloud Run favours request-driven work (plan §6 alternative) |
| Pub/Sub | No per-task scheduling or per-queue rate limits; more glue |
| Cron inside the api | Runs on every instance; no isolation or retries |

## Sources

Master plan §6 (Jobs row, architecture diagram); research §7; WS4 `envs/*/main.tf`, `infra/README.md`; Google Cloud Tasks quotas; `docs/product/notifications.md`.
