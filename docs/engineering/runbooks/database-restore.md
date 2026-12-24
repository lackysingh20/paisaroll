# Runbook: database restore

> Owner: WS4 (procedure and drills), orchestrator (decision to restore). Prod restores are SEV1 or SEV2 incidents: run [incident-response](incident-response.md) alongside this.
> Sources: plan §6, §7, §11 (restore drill); WS4 `modules/cloudsql-postgres`, `envs/*/main.tf`, `env.tf`; Google Cloud docs on [point-in-time recovery](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr) and [restoring backups](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/restoring); [offline-sync §13](../offline-sync.md#13-sync-epochs-and-server-restores). Items marked **Proposed** need sign-off; WS4 rehearses and corrects the commands in the first drill.

---

## 1. What we have

| Item | Prod | Staging | Source |
|---|---|---|---|
| Instance | `paisaroll-pg`, Cloud SQL Postgres 17, Enterprise edition | same name, own project | WS4 |
| Size | 2 vCPU / 8 GB, 50 GB disk, **HA** | 1 vCPU / 3.75 GB, 20 GB, no HA | WS4 `env.tf` |
| Network | Private IP only, TLS required | same | WS4 |
| Daily backups | 30 kept, taken at 20:30 UTC (02:00 IST), stored in `asia-south2` | same | WS4 |
| Point-in-time recovery | On, 7 days of transaction logs | same | WS4 |
| Deletion protection | On | On | WS4 |
| Maintenance window | Sunday 21:00 UTC (Monday 02:30 IST) | same | WS4 |

**Recovery targets (Proposed, architecture §8):** RPO ≤ 5 minutes and RTO ≤ 4 hours for data errors; RPO ≤ 24 hours if `asia-south1` is lost.

Two facts shape every restore ([Cloud SQL PITR](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr)):
- A point-in-time recovery always creates a **new instance** (a clone); it never rewinds the existing one.
- Enterprise edition keeps at most 7 days of logs for PITR. Older points need a daily backup.

## 2. Pick the method

| Situation | Method | Prod stays up? |
|---|---|---|
| A zone fails | Nothing: HA fails over on its own (prod) | Yes, after a short failover |
| Some rows or one user's data wrong or deleted | **Clone to a point in time**, copy the right rows back with a reviewed script (§4) | Yes |
| A migration damaged data | Same as above, with the point just before the `migrate` execution | Yes, if the code still works |
| The whole database is unusable | Clone to a point in time and **cut over** to the clone (§5) | No: maintenance mode during cut-over |
| Older than 7 days | Restore a daily backup into a new instance, then copy rows or cut over | Depends |
| `asia-south1` unavailable | Restore the latest backup from `asia-south2` into a new instance there. The services would also need to run there, which Terraform does not do today (environments are pinned to `asia-south1`) | No. **Open point** for WS4: a written regional-DR procedure |

## 3. Find the point in time

1. From the incident timeline, find the first bad moment: the `migrate` execution time, the deploy time, or the first bad log line. Cloud Run job executions and audit logs give exact times.
2. Pick a time a minute or two **before** it.
3. Convert to UTC (IST = UTC + 5:30) and write it in the incident record as `YYYY-MM-DDTHH:MM:SSZ`.

## 4. Clone to a point in time

```bash
P=paisaroll-prod
T=2026-12-05T04:28:00Z                      # example: 09:58 IST
gcloud sql instances clone paisaroll-pg paisaroll-pg-restore-20261205 \
  --point-in-time="$T" --project=$P
gcloud sql operations list --instance=paisaroll-pg-restore-20261205 --project=$P --limit=3
```

The clone gets a private IP on the same network and holds **real personal data**: keep it in the prod project, never copy it elsewhere, and delete it when done (§6).

**Reaching the clone.** The instance has no public IP. **Proposed** (WS4 to provide before beta, so this isn't improvised during an incident): a Terraform-defined, normally idle Cloud Run job in the prod project, built from the `api` image, that runs a reviewed repair script against a host passed at execution time. Until it exists, the owner uses a temporary VM inside the VPC as break-glass and records it in the incident log.

**Copy-back rules:**

1. Write the repair as a script: select the right rows from the clone, compare with prod, write only the difference. Review it with a second person.
2. Run it in staging against a staging clone first if time allows.
3. Write money changes as new ledger rows (`reverse` and new rows), never by editing `coin_ledger` history (SH §13.7).
4. Log what changed (counts and IDs, no personal data) in the incident record.

## 5. Cut over to the clone (whole-database case)

| # | Step | How |
|---|---|---|
| 1 | Maintenance mode | There is no maintenance flag yet: `app_config` keeps flags in its JSON value, and no such key exists (requested for contracts pass 2, with `503` and `Retry-After`). Until then, stop writes by scaling the api service to zero; the app shows its offline state. **Proposed** once the flag exists: the api answers writes with `503` and `Retry-After`; the app shows a calm "We're fixing something" state and keeps entries in its outbox ([offline-sync §11](../offline-sync.md#11-retries-backoff-and-ordering)) |
| 2 | Pause schedules | `gcloud scheduler jobs pause <job> --location=asia-south1 --project=$P` for each scheduled job |
| 3 | Clone | §4, to the chosen point |
| 4 | Point services at the clone | `DB_HOST` comes from Terraform (`db_env`), so the switch is a Terraform change through CI. The instance name is now per environment: `local.sql.instance_name` in `infra/terraform/envs/<env>/env.tf`. Setting it to the clone's name alone would make Terraform replace the instance, so the PR must also take the old instance out of state without destroying it (a `removed` block with `destroy = false`) and import the clone (an `import` block for `module.db.google_sql_database_instance.this`). The database, user and `db-password` version then follow. **Not rehearsed** (lane W, 2026-12-23): WS4 writes and tests the exact PR in the first restore drill (§7) and replaces this row with it |
| 5 | Roll services | **Do step 6 first**, while the api is still off, so no phone syncs with its old place in the restored data. New revisions pick up the new host; check `/health` and a read and write in staging-like smoke tests |
| 6 | Bump the sync epoch | Increase `sync_epoch` in `app_config`. The admin console and admin-api refuse to change this key, so run the reviewed script [`sql/raise-sync-epoch.sql`](sql/raise-sync-epoch.sql) against the restored database, from the repo root (`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/engineering/runbooks/sql/raise-sync-epoch.sql`). It adds a new `app_config` version, a copy of the live one with `sync_epoch` one higher (tested by `restore-sync-epoch.test.ts`). Every device then resyncs and re-pushes entries made after the restore point ([offline-sync §13](../offline-sync.md#13-sync-epochs-and-server-restores)) |
| 7 | Resume schedules | `gcloud scheduler jobs resume …`; then run any missed daily jobs by hand (`gcloud run jobs execute <job> --region=asia-south1 --project=$P`). Jobs are idempotent (plan §6), but `salary-credit` and `cycle-close` never catch up a missed day: run them before midnight IST ([re-run a job §3](../../infra/runbooks/rerun-scheduled-job.md#3-daily-jobs-that-missed-their-slot)) |
| 8 | Maintenance off | Flag off; watch errors, sync rejects and SLOs |
| 9 | Keep the old instance | Stopped, not deleted, until the incident review closes; it is evidence |

## 6. After any restore

1. **Re-apply deletions.**
   - **Accounts erased after the restore point** come back switched off, still waiting to be erased. The `privacy-requests` job erases them again by itself, because it runs hourly and their day 30 has passed. Check it: each user ID with a `privacy_deletion_completed` entry newer than the restore point must be `deleted` before maintenance mode ends. In the local rehearsal (§8) the job did this by itself: an erasure's request is at least 30 days older than the erasure, so the restored data still holds it as due, and the next `privacy-requests` run erased the account again. So run that job once **before** maintenance mode ends.
   - **Accounts whose deletion was asked for after the restore point** come back live, with no request at all. The api's log has a `deletion_scheduled` entry with the user ID and the time for each. Each needs its request made again (day 30 counts from the logged time). **Gap:** there is no reviewed script for this yet.
   - Account deletions and other erasures completed after the restore point are lost from the restored data. The `privacy-requests` job writes a log entry `privacy_deletion_completed` with the user and request UUIDs and the time (no other personal data) to the India log bucket (400 days). **Proposed:** then check that every such log entry newer than the restore point has a matching new one, and replay by hand any that don't. DPDP requires erasure once a user asks (`docs/compliance/dpdp.md`).
2. **Devices re-push.** The epoch bump (§5 step 6) makes devices resend entries the server lost, and deletes it brought back. An **edit** made after the restore point to an older entry isn't sent again: the entry goes back to its earlier amount.
   - Phones that renewed their sign-in after the restore point (the app does so after every 30 minutes, when it is used) hold a token the restored database never saw. They get `401 refresh_invalid`, ask for a code again, and resync after that. Expect many sign-in codes at once: tell support, and check the SMS provider's balance and limits before maintenance mode ends.
   - **Other choices made after the restore point are lost, and no phone sends them again:** sign-outs, a sign-in on a new phone, and consents given or withdrawn. **Gap:** the `consent_changed` log entry has no user ID, so a withdrawn consent can't be found and re-applied.
3. **Server-made data.** Re-run salary credit, cycle close and coin jobs on the same IST day; their idempotency keys prevent doubles (architecture §4.4). A salary day that has already passed can't be re-run (§5 step 7).
4. **Is it a breach?** Losing or corrupting personal data, even briefly, can be a personal data breach under DPDP; decide with counsel ([incident-response §1](incident-response.md#1-when-to-use-this)).
5. **Clean up.** Delete clones and temporary instances once the review closes:
   `gcloud sql instances delete <clone> --project=$P` (deletion protection must be off on that clone).

## 7. Restore drill

**On a laptop, any time:** `node infra/scripts/restore-drill.mjs` (needs Docker and Node 24, about 2 minutes). It runs the steps above that don't need Google Cloud, on throwaway data: dump, drop, restore, the epoch script, then phones resyncing against the real api. It checks that every table and sequence came back row for row, and each fact in §6. Run it after a change to the schema, sync, sign-in or deletion. It doesn't replace the staging drill below, which is the only test of the clone, of step 4 and of the time taken.

**When:** before closed beta, then quarterly in staging (**Proposed**). Plan §11 lists the restore drill as an infra check.

| # | Step | Record |
|---|---|---|
| 1 | Write a known marker row in staging; note the time | Time |
| 2 | Delete or damage it | Time |
| 3 | Clone to just before step 2 (§4) | Clone duration |
| 4 | Verify the marker on the clone through the repair job | Pass/fail |
| 5 | Run the cut-over steps (§5) end to end in staging, including the epoch bump with a test device | Total time vs the 4-hour RTO |
| 6 | Restore a daily backup into a new instance in `asia-south2` | Duration |
| 7 | Delete the drill instances | — |

Record results and fixes in `docs/plans/status/WS-4.md` and update this runbook. A drill using prod backups restores into a temporary instance inside the prod project and is deleted the same day ([testing §6](../testing.md#6-test-data-rules)).

## 8. Rehearsed on the local stack

_2026-12-26, Compose, made-up members._ The clone was a `pg_dump` into a second database, not a Cloud SQL clone, and the cut-over was a changed `DB_NAME`, not the Terraform PR (§5 step 4).

| Step | Result |
|---|---|
| Marker entry deleted after the clone (§7 steps 1–4) | Still in the clone, gone from the live database |
| Stop the api, raise the epoch, start api and admin-api on the clone (§5) | `app_config` version 2, `sync_epoch` 2; `/health` 200, `/config` and `GET /entries` show epoch 2 |
| A 30-minute access token from before the restore | Still works |
| A refresh token renewed after the restore point | `401 refresh_invalid`: sign in again |
| An account erased after the restore point | Back as `deletion_scheduled`; erased again by the next `privacy-requests` run |
| The migration and the four daily jobs on the clone | Exit 0 |
