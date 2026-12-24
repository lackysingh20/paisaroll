# Infra runbooks

Step-by-step procedures for staging and prod. They only use what this repo defines: the Terraform in `infra/terraform`, the workflows in `.github/workflows`, and the names those set (projects, services, jobs, secrets). `P` is the project ID (`vars.GCP_PROJECT_STAGING` or `vars.GCP_PROJECT_PROD`; PROPOSED `paisaroll-staging` and `paisaroll-prod`), and the region is always `asia-south1`.

| Runbook | When |
|---|---|
| [first-staging-deploy.md](first-staging-deploy.md) | Once: from an empty GCP account to a working staging |
| [secret-rotation.md](secret-rotation.md) | A secret leaked, a person with access left, or a scheduled rotation |
| [Database restore](../../engineering/runbooks/database-restore.md) | Data loss or corruption: point-in-time clone, copy-back or cut-over |
| [Deploy and roll back](../../engineering/runbooks/deploy-and-rollback.md) §5 | A bad release: roll a Cloud Run revision back, through CI or break-glass |
| [rerun-scheduled-job.md](rerun-scheduled-job.md) | A scheduled job failed or didn't run |
| [scheduled-jobs.md](scheduled-jobs.md) | What each job does, how to tell it failed, what a missed run loses and what a member sees |

Who may run them: the owner, with their own `gcloud` login (no keys), unless a step says CI. Record every break-glass step in the incident log ([incident response](../../engineering/runbooks/incident-response.md)).

## Checked against the repo

_Lane Q, 2026-12-24._ Every command, path, secret, job, workflow input and Terraform name in these runbooks was checked against the repo. Nothing has been run on Google Cloud: there is no account yet. These steps can only be proven there, so expect to correct them the first time:

| Runbook | Only provable on Google Cloud (or GitHub, Expo) |
|---|---|
| First staging deploy | §1 the bootstrap apply and moving its state; §2 GitHub variables, secrets and the `production` environment; §3 the first apply, its order and the 15 minutes for Cloud SQL; §4 adding real secret values; §5 DNS and the certificate turning ACTIVE; §6 the build, the migration's CREATEROLE through `cloudsqlsuperuser`, the smoke job reaching every service; §7 IAP sign-in, running `bootstrap-admin` through the `migrate` job, the app build |
| Secret rotation | §2 that a version bump keeps the old version, and that both signing keys work during the overlap; §3 that open connections survive a password change; §4 disabling a key at each provider; §5 that redeploying the same SHA makes a new revision |
| Re-run a job | §1 the log filters; §2 both ways to start a run; §4 the "Job failing" alert opening, emailing and closing |
| Database restore | All of §4 and §5, above all the cut-over PR (`removed` and `import` blocks), which nobody has written or rehearsed; how long a clone takes |
| Deploy and roll back | §4 the canary, §5 the CI rollback and the break-glass commands, §7 EAS rollbacks |
