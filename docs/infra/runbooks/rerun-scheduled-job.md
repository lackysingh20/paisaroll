# Runbook: re-run a failed scheduled job

The nine scheduled jobs are Cloud Run jobs named as in `local.scheduled_jobs` (`infra/terraform/envs/*/main.tf`): `salary-credit`, `cycle-close`, `coins`, `coin-expiry`, `bill-reminders`, `nudges`, `notifications-dispatch`, `weekly-checkin`, `privacy-requests`. Cloud Scheduler starts each one under the same name. **Every job is safe to run again** (plan §6): awards, sends and erasures each have a key or a status that stops a second effect.

## 1. See what failed

```bash
P=<project id>; R=asia-south1; J=<job>
gcloud run jobs executions list --job=$J --region=$R --project=$P --limit=5
gcloud logging read "resource.type=cloud_run_job AND resource.labels.job_name=$J AND severity>=ERROR" \
  --project=$P --freshness=1d --limit=20 --format='value(timestamp,jsonPayload.code,jsonPayload.message)'
```

Logs carry codes, never personal data: `job_failed` (with the error's class), `privacy_export_failed`, `privacy_export_expiry_failed`, `exports_not_configured`, `notifications_dispatch_run` (with `provider_errors`) and the like. A CRITICAL line at start naming settings means the config is wrong, not the run: fix the setting first (`docs/infra/environments.md` §4).

## 2. Run it again

```bash
gcloud run jobs execute $J --wait --region=$R --project=$P
```

This runs the job's current image with its Terraform settings, as the schedule would. `--wait` returns non-zero if the execution fails. To run it the way the schedule does, through Scheduler and its invoker account:

```bash
gcloud scheduler jobs run $J --location=$R --project=$P
```

## 3. Daily jobs that missed their slot

`salary-credit`, `cycle-close`, `coins` and `coin-expiry` work on "today" in IST. Run them in schedule order (00:05, 00:10, 01:00, 02:00 IST) on the same IST day. A run after midnight IST works on the new day. Whether a later run catches up a missed day differs per job, so a missed day needs an engineer to read that job's code (`apps/api/src/jobs/`) before running it by hand.

## 4. If it fails again

**Alert:** `Job failing: privacy-requests`

**Alert wanted:** a daily job that failed or never ran ([observability §3.1](../../engineering/observability.md#31-service-level-objectives)). Only `privacy-requests` is watched today, so look at the others by hand (§1).

- `privacy-requests`: the hourly run retries by itself, and erasure is due by 00:00 IST on day 30 (retention.md §7). After 3 failed runs in 3 hours, the alert "Job failing: privacy-requests" emails `ALERT_EMAILS` (retention §7.3). Find the cause with §1: `privacy_deletion_failed` names the request whose erasure failed, `privacy_export_*` a failed export. The alert closes once fewer than 3 failures are in the last 3 hours.
- Anything else: open an incident (`docs/engineering/runbooks/incident-response.md`). A fix ships through the normal deploy, which points every job at the new image.
