# Runbook: first staging deploy

From an empty GCP account to a staging environment serving `/health` and the app's sign-in. Nothing here is applied from a development session: the owner runs the one-time steps, and CI applies the rest.

**You need:** the billing account ID; the organisation ID if there is one (`infra/README.md`, "Admin sign-in"); owner access to the GitHub repository settings; access to paisaroll.com's DNS.

## 0. What CI needs that doesn't exist yet

Checked against `deploy-services.yml`, `infra.yml`, `security.yml` and the Terraform on 2026-12-23 (lane W). Once these exist, the pipelines have everything they reference:

| # | Missing | Who | Needed by |
|---|---|---|---|
| 1 | Bootstrap applied, including `roles/storage.admin` and `roles/iam.roleAdmin` for the apply accounts (the exports bucket and its custom role; owner item N4) | Owner | Everything below |
| 2 | Repository variables `GCP_WIF_PROVIDER`, `GCP_SA_*` (5), `GCP_REGISTRY`, `GCP_PROJECT_*` (3) | Owner | Every GCP job; until `GCP_WIF_PROVIDER` exists, GCP jobs are skipped, not failed |
| 3 | Repository secrets `GCP_BILLING_ACCOUNT`, `ALERT_EMAILS`, `ADMIN_ALLOWED_MEMBERS` | Owner | `infra.yml` and `security.yml` plans and applies |
| 4 | GitHub environment `production` with the owner as reviewer (`staging` is created on first use) | Owner | Prod applies and deploys |
| 5 | The first `infra` apply to staging | CI, started by the owner | `deploy-services` updates services and jobs that Terraform creates |
| 6 | Third-party secret values and the `env.tf` ids (§4) | Owner | Staging deploys without them. **A prod deploy fails at the smoke test without them:** the api, admin-api, worker and jobs refuse to start in prod (`checkProductionSettings`) |
| 7 | DNS for `api.staging…` and `admin.staging…` | Owner | The managed certificate and the public URLs. Not the deploy: the smoke test calls each revision's `run.app` URL from inside the VPC |

Already in place and checked:
- The deploy accounts act as every runtime service account (`module "iam"`, `act_as_members`).
- `run-smoke` holds `run.invoker` on every service it calls.
- IAP sits on the load balancer's backend services, so the smoke test reaches admin-api and admin-web by `run.invoker` alone.
- Jobs and the smoke job use Direct VPC egress with Private Google Access.

**The nightlies don't use staging.** `e2e-nightly.yml` and `e2e-nightly-ios.yml` run the api locally (Docker Compose on Linux, native on macOS) and need nothing from GCP.

## 1. Bootstrap (owner, once)

```bash
cd infra/terraform/bootstrap
cp terraform.tfvars.example terraform.tfvars    # fill in; gitignored
gcloud auth application-default login
terraform init && terraform plan                # review: projects, state bucket, WIF, CI accounts, registry
terraform apply                                 # only with the owner's OK
# move state into the bucket it created: uncomment backend "gcs" in versions.tf, then
terraform init -migrate-state && rm terraform.tfstate*
terraform output                                # for step 2
```

Check before going on: `terraform output` shows `project_ids`, `ci_service_accounts`, `registry_url` and `workload_identity_provider`.

## 2. GitHub settings (owner)

Settings → Secrets and variables → Actions. The exact list is in `infra/README.md` ("Bootstrap") and `docs/infra/cicd.md` §8:

- **Variables:** `GCP_WIF_PROVIDER`, `GCP_SA_TF_PLAN`, `GCP_SA_TF_APPLY_STAGING`, `GCP_SA_TF_APPLY_PROD`, `GCP_SA_DEPLOY_STAGING`, `GCP_SA_DEPLOY_PROD`, `GCP_REGISTRY`, `GCP_PROJECT_OPS`, `GCP_PROJECT_STAGING`, `GCP_PROJECT_PROD`; `IAP_OAUTH2_CLIENT_ID` only in Gmail mode.
- **Secrets:** `GCP_BILLING_ACCOUNT`, `ALERT_EMAILS`, `ADMIN_ALLOWED_MEMBERS`; `IAP_OAUTH2_CLIENT_SECRET` only in Gmail mode.
- **Environments:** `staging` and `production` (the second with the owner as required reviewer).

Until `GCP_WIF_PROVIDER` exists, every workflow runs its static checks only. After it exists, GCP jobs start running on the next push.

## 3. First Terraform apply (CI)

GitHub → Actions → `infra` → **Run workflow** on `main`, environment `staging`, action `plan`. Read the plan in the run summary (change counts). Then run it again with action `apply`. A push to `main` that touches `infra/terraform/**` applies staging on its own.

The first apply creates everything in `envs/staging`: network, Cloud SQL (about 15 minutes), secrets with placeholders, Cloud Run services on Google's placeholder image, the jobs and their schedules, the load balancer, IAP, monitoring and the exports bucket.

Check:

```bash
P=<staging project id>
gcloud run services list --region=asia-south1 --project=$P      # api, admin-api, admin-web, worker, statement-parser
gcloud run jobs list --region=asia-south1 --project=$P          # migrate, smoke and the 9 scheduled jobs
gcloud scheduler jobs list --location=asia-south1 --project=$P  # the 9 schedules
gcloud sql instances describe paisaroll-pg --project=$P --format='value(state)'   # RUNNABLE
```

### Take the structure away from the services' logins (once per environment)

**PROPOSED (N126), not run on Google Cloud yet.** Cloud SQL gives `cloudsqlsuperuser` to every login it makes, and that role owns the database. Only `paisaroll_migrate` should keep it. After the first apply, and before the first deploy:

```bash
for U in paisaroll_app paisaroll_privacy; do
  gcloud sql users assign-roles $U --instance=paisaroll-pg --project=$P \
    --type=BUILT_IN --database-roles= --revoke-existing-roles
done
```

Migration `0011_migration_login` checks both logins and stops the deploy if either can still create a table. If this instance was ever migrated as `paisaroll_app`, that login owns the tables, and this isn't enough: change the owner first (`REASSIGN OWNED BY paisaroll_app TO paisaroll_migrate`, as `postgres`).

## 4. Third-party secrets and settings (owner)

These start as `UNSET` (secrets) or empty (`env.tf`). Staging starts without them, but SMS OTP, push, error reports and deleting a member's analytics don't work until they're set; prod refuses to start without the MSG91 and Sentry ones (`docs/infra/environments.md` §4, "Production settings guard").

```bash
printf %s "$VALUE" | gcloud secrets versions add msg91-auth-key --data-file=- --project=$P
# the same for: whatsapp-token, expo-access-token, sentry-dsn, revenuecat-webhook-secret,
# posthog-personal-api-key (needs person:write)
```

The non-secret ids go in `infra/terraform/envs/staging/env.tf` by a reviewed commit: `sms` (`msg91_template_id`, `msg91_template_n05`, `sms_app_hash`) and `provider_ids` (`whatsapp_phone_number_id`, `whatsapp_template_name`, `apple_team_id`, `posthog_project_id`). The push to `main` applies them.

A new secret version reaches a service only in a new revision: the deploy in step 6 makes one. After a later change, see [secret-rotation.md](secret-rotation.md) §4.

## 5. DNS (owner)

Get the address with `gcloud compute addresses list --global --project=$P`. (It is also the Terraform output `load_balancer_ip`, but the workflow never prints outputs: the repo is public.) Create `api.staging.paisaroll.com` and `admin.staging.paisaroll.com` as A records to it (`infra/README.md`, "DNS records needed"). The managed certificate turns ACTIVE 15–60 minutes after DNS resolves:

```bash
gcloud compute ssl-certificates list --global --project=$P --format='table(name,managed.status)'
```

## 6. First service deploy (CI)

GitHub → Actions → `deploy-services` → **Run workflow** on `main`: environment `staging`, action `deploy`, SHA empty (this commit). A push to `main` that touches `apps/api/**`, `apps/admin/**`, `apps/statement-parser/**`, `packages/**`, `data/**` or the root build files does the same on its own.

The workflow builds the three images once, runs the `migrate` job (stops on failure; migration `0007_consents_append_only` creates the NOLOGIN role `paisaroll_consent_purge`, which needs CREATEROLE: the job's own login, `paisaroll_migrate`, has it through `cloudsqlsuperuser`; migration `0009_purge_login` needs the `paisaroll_privacy` user that Terraform makes, and stops if it isn't there: apply Terraform first; migration `0011_migration_login` stops until §3's last step is done), deploys no-traffic revisions tagged `sha-<12>`, runs the in-VPC `smoke` job against them, then moves staging to 100% and points every job at the new image (`docs/engineering/runbooks/deploy-and-rollback.md` §2).

## 7. Check it works

```bash
curl -s https://api.staging.paisaroll.com/health          # {"status":"ok"}
gcloud run jobs execute coins --wait --region=asia-south1 --project=$P   # a scheduled job runs green
```

Then open `https://admin.staging.paisaroll.com` as a member of `ADMIN_ALLOWED_MEMBERS`: IAP asks for Google sign-in, then admin-api answers 403 until that person has a row in `staff_users`. A-11 needs an admin to add staff, so add the first one once per environment (W-8) by running the `migrate` job's image with the bootstrap entry file, the person's Google account email given for that run only:

```bash
gcloud run jobs execute migrate --region=asia-south1 --project=$P --wait \
  --args=dist/bootstrap-admin.js --update-env-vars=FIRST_ADMIN_EMAIL=<their Google email>
```

It adds one active admin, bound to their Google account at their first IAP sign-in, and writes a `staff.bootstrap` audit row without the email. It's safe to run again: once an active admin exists it changes nothing (exit 0); an email that is already a staff member's is refused (exit 1).

Finally, sign in from a staging build of the app (`mobile.yml`, EAS profile `preview`, which uses the staging api). This needs `apps/mobile/eas.json`, which isn't in the repo yet, and the `EXPO_TOKEN` secret; `mobile.yml` is skipped without them.
