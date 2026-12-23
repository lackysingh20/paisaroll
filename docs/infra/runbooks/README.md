# Infra runbooks

Step-by-step procedures for staging and prod. They only use what this repo defines: the Terraform in `infra/terraform`, the workflows in `.github/workflows`, and the names those set (projects, services, jobs, secrets). `P` is the project ID (`vars.GCP_PROJECT_STAGING` or `vars.GCP_PROJECT_PROD`; PROPOSED `paisaroll-staging` and `paisaroll-prod`), and the region is always `asia-south1`.

| Runbook | When |
|---|---|
| [first-staging-deploy.md](first-staging-deploy.md) | Once: from an empty GCP account to a working staging |
| [secret-rotation.md](secret-rotation.md) | A secret leaked, a person with access left, or a scheduled rotation |
| [Database restore](../../engineering/runbooks/database-restore.md) | Data loss or corruption: point-in-time clone, copy-back or cut-over |
| [Deploy and roll back](../../engineering/runbooks/deploy-and-rollback.md) §5 | A bad release: roll a Cloud Run revision back, through CI or break-glass |
| [rerun-scheduled-job.md](rerun-scheduled-job.md) | A scheduled job failed or didn't run |

Who may run them: the owner, with their own `gcloud` login (no keys), unless a step says CI. Record every break-glass step in the incident log ([incident response](../../engineering/runbooks/incident-response.md)).
