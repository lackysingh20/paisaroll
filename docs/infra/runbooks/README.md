# Infra runbooks

Step-by-step procedures for staging and prod. They only use what this repo defines: the Terraform in `infra/terraform`, the workflows in `.github/workflows`, and the names those set (projects, services, jobs, secrets). `P` is the project ID (`vars.GCP_PROJECT_STAGING` or `vars.GCP_PROJECT_PROD`; PROPOSED `paisaroll-staging` and `paisaroll-prod`), and the region is always `asia-south1`.

| Runbook | When |
|---|---|
| [first-staging-deploy.md](first-staging-deploy.md) | Once: from an empty GCP account to a working staging |
| [secret-leak.md](secret-leak.md) | A secret leaked: what it allows, what breaks while you rotate, how to tell it worked, and a drill |
| [secret-rotation.md](secret-rotation.md) | The rotation steps: after a leak, when a person with access leaves, or on schedule |
| [Database restore](../../engineering/runbooks/database-restore.md) | Data loss or corruption: point-in-time clone, copy-back or cut-over |
| [Deploy and roll back](../../engineering/runbooks/deploy-and-rollback.md) §5 | A bad release: roll a Cloud Run revision back, through CI or break-glass |
| [Service alerts](../../engineering/runbooks/service-alerts.md) | Cloud Monitoring emailed: uptime, SLO burn, Cloud SQL, budget |
| [rerun-scheduled-job.md](rerun-scheduled-job.md) | A scheduled job failed or didn't run |
| [scheduled-jobs.md](scheduled-jobs.md) | What each job does, how to tell it failed, what a missed run loses and what a member sees |

Who may run them: the owner, with their own `gcloud` login (no keys), unless a step says CI. Record every break-glass step in the incident log ([incident response](../../engineering/runbooks/incident-response.md)).

## Checked against the repo

_Lane Q, 2026-12-24._ Every command, path, secret, job, workflow input and Terraform name in these runbooks was checked against the repo. Nothing has been run on Google Cloud: there is no account yet. These steps can only be proven there, so expect to correct them the first time:

| Runbook | Only provable on Google Cloud (or GitHub, Expo) |
|---|---|
| First staging deploy | §1 the bootstrap apply and moving its state; §2 GitHub variables, secrets and the `production` environment; §3 the first apply, its order and the 15 minutes for Cloud SQL; §4 adding real secret values; §5 DNS and the certificate turning ACTIVE; §6 the build, the migration's CREATEROLE through `cloudsqlsuperuser`, the smoke job reaching every service; §7 IAP sign-in, running `bootstrap-admin` through the `migrate` job, the app build |
| Secret rotation | §2 that a version bump keeps the old version; §4 disabling a key at each provider; §5 that redeploying the same SHA makes a new revision |
| Re-run a job | §1 the log filters; §2 both ways to start a run; §4 the "Job failing" alert opening, emailing and closing |
| Database restore | All of §4 and §5, above all the cut-over PR (`removed` and `import` blocks), which nobody has written or rehearsed; how long a clone takes |
| Deploy and roll back | §4 the canary, §5 the CI rollback and the break-glass commands, §7 EAS rollbacks |

## Run on the local stack

_Lane Q, 2026-12-26._ Every step that needs no Google Cloud was run against `infra/docker/compose.yml`, with the images built from the repo's Dockerfiles and made-up members. `docker compose run --rm api <entry file>` stood in for `gcloud run jobs execute`.

| Runbook | Run | Result |
|---|---|---|
| First staging deploy §6 | Migrations as a login that isn't a superuser, as on Cloud SQL | Stops at `0009_purge_login` with "apply Terraform first" until `paisaroll_privacy` exists, then all 10 apply. A second run changes nothing |
| First staging deploy §7 | `/health` on the api, admin-api, admin-web and parser | 200 each. admin-api without IAP: 401 |
| First staging deploy §7 | `bootstrap-admin` with no email, with one, and again | Exit 1 naming the setting; added; "admin_exists", exit 0. One `staff.bootstrap` audit row |
| Re-run a job §2 | All nine jobs, twice each | Exit 0; the second run planned and sent nothing new. An unknown name exits 2 |
| Re-run a job §1 | A job with bad keys, and with a wrong database password | A CRITICAL line naming the settings, exit 1; `job_failed` with `err_cause_code` `28P01`, exit 1 |
| Re-run a job §3 | The daily jobs on a salary day, a day late and a month late (test clock) | **Fixed:** the runbook now says what is never caught up |
| Secret rotation §2 | `jwt-signing-key` planned and leaked | With the old key as `_PREVIOUS`, an old token still works; without it, 401 |
| Secret rotation §3 | Database password changed under a running api | Open connections carry on; a new connection fails with `28P01`; the new password works. **Fixed:** the field is `err_cause_code`, not `err_code` |
| Secret rotation §6 | Both rolls, the re-key job twice, then with wrong keys | 8 re-keyed, then 0; wrong keys report `unreadable: 8`, exit 1. Members stay signed in throughout |
| Database restore | [§8 there](../../engineering/runbooks/database-restore.md#8-rehearsed-on-the-local-stack) | **Fixed:** the epoch script's path, what happens to erased accounts, who must sign in again |
| All | The options on every `gcloud` command, against `gcloud --help` | All exist |

**Found on the way, not fixed here:** when the database closes an idle connection (a restart, failover or maintenance), the api process stops with an unhandled `error` event, because the connection pool in `packages/db` has no error handler. Cloud Run starts a new instance, but requests in flight fail.
