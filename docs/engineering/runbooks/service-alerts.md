# Runbook: service alerts

> Owner: WS4 (alerts), whoever is on call (response). What to do when Cloud Monitoring emails about the api, the database or the bill. Severity and routing: [observability §7](../observability.md#7-alerts-and-routing). Nothing here has run on Google Cloud yet: check the commands at the first staging deploy.

Each section starts with the alert's name as it arrives in the email. Every alert in `infra/terraform` links to its section, and `e2e/sweeps/alert-runbooks.mjs` fails when one doesn't.

| Alert | Runbook |
|---|---|
| Uptime failing, SLO burn, Cloud SQL, budget | This page |
| One-time codes failing to send | [OTP provider outage §2](otp-provider-outage.md#2-detect) |
| Job failing | [Re-run a scheduled job §4](../../infra/runbooks/rerun-scheduled-job.md#4-if-it-fails-again) |
| Job missed its run | [Re-run a scheduled job §5](../../infra/runbooks/rerun-scheduled-job.md#5-if-it-didnt-run) |

The commands use:

```bash
P=<project id>; R=asia-south1
```

## 1. Uptime failing

**Alert:** `Uptime failing: api health`

`GET /health` has failed from 2 or more places for 5 minutes. This is P1: start [incident response](incident-response.md) now.

1. **See it yourself:** `curl -i https://api.paisaroll.com/health` (staging: its own host).
2. **Was there a deploy in the last hour?** Roll back first, ask why later ([deploy and roll back §5](deploy-and-rollback.md#5-roll-back)).
3. **Is the service up?** `gcloud run services describe api --region=$R --project=$P`, then its errors:
   ```bash
   gcloud logging read 'resource.type=cloud_run_revision AND resource.labels.service_name=api AND severity>=ERROR' \
     --project=$P --freshness=1h --limit=20 --format='value(timestamp,jsonPayload.code,jsonPayload.message)'
   ```
   A CRITICAL line at start names a setting that is missing or wrong ([environments §4](../../infra/environments.md)).
4. **The service is fine but the check fails:** look at what sits in front of it, which is the DNS record, the certificate and the load balancer ([website setup §2](../../infra/website-setup.md#2-dns-records)).

`/health` doesn't touch the database, so a database fault shows up as SLO burn (§2), not here.

## 2. SLO burn

**Alert:** `SLO burn: api-availability`, `SLO burn: api-latency`

The email names the condition that fired:

| Condition | Meaning | Response |
|---|---|---|
| Fast burn (1 hour, 14.4×) | At this rate the 28-day error budget is gone in about 2 days | P1: start [incident response](incident-response.md) |
| Slow burn (6 hours, 6×) | Gone in under 5 days | P2: same day |

1. **Was there a deploy?** Roll back first ([§5](deploy-and-rollback.md#5-roll-back)).
2. **`api-availability`** (answers of `5xx`): find which route and which code.
   ```bash
   gcloud logging read 'resource.type=cloud_run_revision AND resource.labels.service_name=api AND jsonPayload.status>=500' \
     --project=$P --freshness=1h --limit=50 --format='value(timestamp,jsonPayload.route,jsonPayload.status,jsonPayload.code)'
   ```
   - Every route: the database or the config. Go to §3, then §1 step 3.
   - `/auth/otp/send` with `otp_send_failed`: the SMS provider. Go to [OTP provider outage](otp-provider-outage.md).
   - One route: that code. Roll back, or ship a fix.
3. **`api-latency`** (more than 5% of answers slower than 300 ms): run the same search with `jsonPayload.duration_ms>300`. If it is every route, look at the database's CPU (§3) and at whether the api has reached its maximum instances.

## 3. Cloud SQL CPU high

**Alert:** `Cloud SQL cpu high`

Above 80% for 10 minutes. P2: same day, or P1 if §2 has fired too.

1. Open Query Insights for the instance in the Cloud console and find the query with the most load.
2. **It began with a deploy:** roll back.
3. **It began at a job's start time:** let the job finish. Don't start it again until the CPU is down ([re-run a job](../../infra/runbooks/rerun-scheduled-job.md)).
4. **Ordinary traffic:** a bigger instance is a Terraform change in `envs/<env>/env.tf`, through CI. It restarts the database, so pick a quiet hour.

## 4. Cloud SQL disk high

**Alert:** `Cloud SQL disk high`

Above 85% for 10 minutes. P2: same day. The disk grows by itself (`disk_autoresize`), so the alert is about what is filling it. A disk that has grown can't be made smaller.

1. See what is big: the largest tables, from Query Insights or `pg_total_relation_size`.
2. **Logs for point-in-time recovery** count too. They fall away after 7 days.
3. A table growing faster than its members: check that the job that purges it is running ([retention](../../compliance/retention.md)).
4. **The disk stays above 85% and isn't growing:** growth has failed. Treat it as P1, because a full disk stops every write.

## 5. Budget

**Alert:** `Budget`

An email from Google Cloud Billing at 50%, 90% and 100% of the month's budget, and when the forecast passes 100%. P3: weekly review, except below. **A budget never stops spending**: it only tells us.

1. Open Billing, Reports, grouped by service and then by SKU, and compare with [the cost plan](../../infra/costs.md).
2. **90% or 100% early in the month, or a sudden jump:** treat it as abuse or a loop until you know better. Look for a traffic flood (Cloud Armor), a job that keeps running, or a log flood.
3. SMS is billed by MSG91, not here. For a jump in codes, see [OTP provider outage §5](otp-provider-outage.md#5-sms-pumping-or-abuse).
