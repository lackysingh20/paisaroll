# Runbook: re-run a failed scheduled job

The nine scheduled jobs are Cloud Run jobs named as in `local.scheduled_jobs` (`infra/terraform/envs/*/main.tf`): `salary-credit`, `cycle-close`, `coins`, `coin-expiry`, `bill-reminders`, `nudges`, `notifications-dispatch`, `weekly-checkin`, `privacy-requests`. Cloud Scheduler starts each one under the same name. **Every job is safe to run again** (plan §6): awards, sends and erasures each have a key or a status that stops a second effect.

## 1. See what failed

```bash
P=<project id>; R=asia-south1; J=<job>
gcloud run jobs executions list --job=$J --region=$R --project=$P --limit=5
gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=$J AND severity>=ERROR" \
  --project=$P --freshness=1d --limit=20 --format='value(timestamp,jsonPayload.code,jsonPayload.err_cause_code,jsonPayload.message)'
```

`err_cause_code` is the database's own code when a query failed (`28P01` is a wrong password). If a failed run shows no error line, read its last line without `severity>=ERROR`: every job ends with a `<job>_run` line at INFO, and its counts say what went wrong (`failed`, `users_failed`, `provider_errors`, `exports_failed`).

Logs carry codes, never personal data: `job_failed` (with the error's class), `privacy_export_failed`, `privacy_export_expiry_failed`, `exports_not_configured` and the like. A CRITICAL line at start naming settings means the config is wrong, not the run: fix the setting first (`docs/infra/environments.md` §4).

## 2. Run it again

```bash
gcloud run jobs execute $J --wait --region=$R --project=$P
```

This runs the job's current image with its Terraform settings, as the schedule would. `--wait` returns non-zero if the execution fails. To run it the way the schedule does, through Scheduler and its invoker account:

```bash
gcloud scheduler jobs run $J --location=$R --project=$P
```

## 3. Daily jobs that missed their slot

`salary-credit`, `cycle-close`, `coins` and `coin-expiry` work on "today" in IST. Run them in schedule order (00:05, 00:10, 01:00, 02:00 IST) on the same IST day. A run after midnight IST works on the new day. What a later run catches up:

| Job | Missed its whole day | Checked |
|---|---|---|
| `salary-credit` | **Not caught up.** It takes only members whose salary date is today. A member's credit is worked out again when they next sync a late entry | Code, and run a day late |
| `cycle-close` | **Not caught up, ever.** It closes only the cycle that ended yesterday, so those members get no monthly summary for that cycle, and next month's run doesn't make it either. Treat a miss as urgent: run it before midnight IST. After midnight, open an incident | Code, and run a day late and a month late |
| `coins` | Caught up: it closes every day since the last one it closed | Code |
| `coin-expiry` | Caught up: it takes every lot whose expiry date has passed | Code |
| `bill-reminders` | Not caught up: it plans for bills due today, and those a fixed number of days ahead | Code |

The other four run every few minutes, hourly or weekly. `privacy-requests` takes everything overdue.

[Each scheduled job](scheduled-jobs.md) says what each job does, what a missed run loses and what a member sees.

## 4. If it fails again

**Alert:** `Job failing: salary-credit`, `Job failing: cycle-close`, `Job failing: coins`, `Job failing: coin-expiry`, `Job failing: bill-reminders`, `Job failing: nudges`, `Job failing: notifications-dispatch`, `Job failing: weekly-checkin`, `Job failing: privacy-requests`

One failed execution sends it, except for `privacy-requests`. An execution has already tried twice by then. The alert closes an hour after the last failure, whether or not a later run succeeded, so check with §1.

- `privacy-requests`: the hourly run retries by itself, and erasure is due by 00:00 IST on day 30 (retention.md §7). After 3 failed runs in 3 hours, the alert "Job failing: privacy-requests" emails `ALERT_EMAILS` (retention §7.3). Find the cause with §1: `privacy_deletion_failed` names the request whose erasure failed, `privacy_export_*` a failed export. The alert closes once fewer than 3 failures are in the last 3 hours.
- Anything else: open an incident (`docs/engineering/runbooks/incident-response.md`). A fix ships through the normal deploy, which points every job at the new image.

## 5. If it didn't run

**Alert:** `Job missed its run: salary-credit`, `Job missed its run: cycle-close`, `Job missed its run: coins`, `Job missed its run: coin-expiry`, `Job missed its run: bill-reminders`, `Job missed its run: nudges`, `Job missed its run: notifications-dispatch`, `Job missed its run: weekly-checkin`, `Job missed its run: privacy-requests`

No run succeeded in time. It may never have started, still be running, or have failed (then "Job failing" came too). The times are **Proposed**:

| Job | The alert comes | It closes |
|---|---|---|
| The six daily jobs and `weekly-checkin` | 90 minutes after the scheduled time | On a success, or 12 hours later. **Closed doesn't mean it ran** |
| `privacy-requests` | After 3 hours without a success | On a success |
| `nudges` | After 45 minutes without a success | On a success |
| `notifications-dispatch` | After 15 minutes without a success | On a success |

1. **`cycle-close` or `salary-credit`:** run it now, before midnight IST (§2, §3). A later run doesn't catch up.
2. Did it start? `gcloud run jobs executions list` (§1). If one is still running, let it finish.
3. **Nothing started:** look at the schedule. `PAUSED`, or a last attempt with an error, is the cause.
   ```bash
   gcloud scheduler jobs describe $J --location=$R --project=$P --format='value(state,lastAttemptTime,status)'
   ```
   A `PERMISSION_DENIED` there means the `scheduler-invoker` account lost `roles/run.invoker` on the job, which Terraform grants.
4. Run it (§2), then read §3 for what the missed run costs.

In a new environment these alerts fire until each job's first success.
