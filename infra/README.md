# infra

Everything PaisaRoll runs on, as code: GCP in Mumbai (`asia-south1`) through Terraform, with backups and DR in Delhi (`asia-south2`). Owner: WS4. Rules: [`infra/CLAUDE.md`](CLAUDE.md).

> **Nothing here has been applied.** There is no GCP account yet (D14). Everything is written and statically checked. `terraform apply` runs only from GitHub Actions; the one-time bootstrap apply needs the owner's OK.

## Layout

```
infra/
  scripts/images.sh           every pinned tool image (tag + digest), shared with the workflows
  scripts/check.sh            fmt, validate, test, tflint, checkov, actionlint
  scripts/restore-drill.mjs   dump, drop and restore a throwaway local database (database-restore.md §7)
  scripts/tf.sh               Terraform for one env, in the pinned image (CI; refuses apply elsewhere)
  docker/compose.yml          local stack (below)
  docker/admin-web/nginx.conf admin-web's nginx config
  ci/gitleaks.toml            gitleaks rules + reasoned allowlists (ci.yml)
  terraform/
    .tflint.hcl
    bootstrap/                projects, state bucket, GitHub federation, CI accounts, image registry
    modules/                  one small module per concern (table below)
    envs/staging/             main.tf (identical in both envs) + env.tf (the differences)
    envs/prod/
```

| Group | Modules |
|---|---|
| Foundation | `project-services`, `network` (VPC, Direct VPC egress subnet, private services access, Cloud NAT, deny-all ingress), `iam` (one service account per workload), `artifact-registry` |
| Compute and data | `cloud-run-service`, `cloud-run-job`, `cloudsql-postgres` (Postgres 17, private IP, PITR, backups in `asia-south2`), `secrets` (replicated only in India), `scheduler`, `tasks` |
| Edge | `lb-armor` (one global HTTPS LB for `api.` and `admin.`, managed certs, TLS 1.2+, Cloud Armor OWASP WAF + per-IP limits), `iap` (admin allow-list) |
| Operations | `logging` (all logs to an `asia-south1` bucket, 400 days), `monitoring` (uptime, SLO burn-rate alerts, Cloud SQL alerts, failing-job alerts, budget) |

## Checks

Docker must be running. Nothing is installed on the host; images are pinned in `scripts/images.sh` (ADR 0400, 0401).

```bash
infra/scripts/check.sh            # all six
infra/scripts/check.sh validate   # or fmt | validate | test | tflint | checkov | actionlint
```

Every Checkov skip is written next to the resource as `#checkov:skip=ID:reason`.

## Projects and identities

| Project | Holds |
|---|---|
| `paisaroll-ops` (PROPOSED ID) | Terraform state bucket, GitHub Workload Identity Federation, CI service accounts, the shared Docker registry |
| `paisaroll-staging` (PROPOSED) | Staging environment |
| `paisaroll-prod` (PROPOSED) | Prod environment |

Images are built once, pushed to the ops registry and promoted to prod by digest, never rebuilt.

GitHub Actions reaches GCP through OIDC only. No service-account keys exist anywhere.

| CI account | Who can use it | Can do |
|---|---|---|
| `tf-plan` | `infra.yml` or `security.yml`, any ref, including same-repo PRs | Read-only on all three projects; read state |
| `tf-apply-staging` | `infra.yml` on `main`, push or manual run | Admin of staging; its own state prefix only |
| `tf-apply-prod` | `infra.yml` on `main`, manual run, in the `production` environment | Admin of prod; its own state prefix only |
| `deploy-staging` | `deploy-services.yml` on `main`, push or manual run | Push images; deploy Cloud Run in staging |
| `deploy-prod` | `deploy-services.yml` on `main`, manual run, in the `production` environment | Pull images; deploy Cloud Run in prod |

Federation accepts only this repository (name, owner and numeric ID) and only the `pull_request`, `push`, `workflow_dispatch` and `schedule` events (ADR 0401, revision of 2026-12-14).

The repo is public, so GitHub Free includes protected environments. Prod changes need a manual run on `main` **and** the owner's approval in the `production` environment. Create it once: Settings → Environments → New environment `production` → Required reviewers: the owner; Deployment branches: `main` only. The `staging` environment needs no rules; GitHub creates it on the first run.

## Bootstrap (one time, owner only)

Needs: the billing account ID, and the organisation ID if there is one. Uses your own `gcloud` login; no keys.

```bash
cd infra/terraform/bootstrap
cp terraform.tfvars.example terraform.tfvars        # fill in; gitignored
gcloud auth application-default login
terraform init && terraform plan                    # review
terraform apply                                     # only with the owner's OK
# move state into the bucket it just created:
#   uncomment the backend "gcs" block in versions.tf, then
terraform init -migrate-state && rm terraform.tfstate*
```

Then set these GitHub repository **variables** (Settings → Secrets and variables → Actions → Variables). They're identifiers, not secrets. Until `GCP_WIF_PROVIDER` exists, the workflows run their static checks only.

| Variable | Value |
|---|---|
| `GCP_WIF_PROVIDER` | bootstrap output `workload_identity_provider` |
| `GCP_SA_TF_PLAN`, `GCP_SA_TF_APPLY_STAGING`, `GCP_SA_TF_APPLY_PROD`, `GCP_SA_DEPLOY_STAGING`, `GCP_SA_DEPLOY_PROD` | bootstrap output `ci_service_accounts` |
| `GCP_REGISTRY` | bootstrap output `registry_url` |
| `GCP_PROJECT_OPS`, `GCP_PROJECT_STAGING`, `GCP_PROJECT_PROD` | bootstrap output `project_ids` |
| `IAP_OAUTH2_CLIENT_ID` | only in Gmail mode (below) |

And these repository **secrets** (same page, Secrets tab). They point at people or money, and the repo is public: GitHub masks secrets in logs (ADR 0401).

| Secret | Value |
|---|---|
| `GCP_BILLING_ACCOUNT` | the billing account ID |
| `ALERT_EMAILS` | HCL list, e.g. `["ops@paisaroll.com"]` |
| `ADMIN_ALLOWED_MEMBERS` | HCL list, e.g. `["group:admin-staff@paisaroll.com"]` |
| `IAP_OAUTH2_CLIENT_SECRET` | only in Gmail mode (below) |

## Local stack (Docker Compose)

```bash
docker compose -f infra/docker/compose.yml up -d --build --wait   # build, migrate, start
docker compose -f infra/docker/compose.yml ps
docker compose -f infra/docker/compose.yml down                   # -v also drops the database
```

| Service | Port (127.0.0.1) | From |
|---|---|---|
| postgres | 54320 (`PG_PORT` overrides) | Postgres 17.12 |
| migrate | — | api image, `dist/migrate.js`; runs once, must exit 0 before api starts |
| api | 8080 | api image, `dist/server.js` |
| admin-api | 8081 | api image, `dist/admin.js` |
| admin-web | 8082 | `apps/admin/Dockerfile` |
| statement-parser | 8083 | `apps/statement-parser/Dockerfile` |

Images are built from the repo root with per-Dockerfile ignore files (`<Dockerfile>.dockerignore`). See ADR 0402 for the bases and the build layout.

## CI workflows

| Workflow | Runs on | Does |
|---|---|---|
| `ci.yml` | every PR and push to `main` | prettier; turbo lint/typecheck/test/build (PRs: affected packages); `pnpm db:generate` leaves git clean; benchmark `export.py --check`; parser `pytest`; builds the three images (GitHub-cache layer cache) and runs Trivy; gitleaks over the full history; Semgrep (PRs: new findings only) |
| `infra.yml` | PRs touching `infra/**` or workflows; pushes to `main`; manual | `check.sh all` → plan for staging and prod, posted as one PR comment per env → on `main`, apply to staging. **Prod:** Actions → infra → Run workflow on `main`, env `prod`, `plan` first, then `apply`. The manual run is the approval. |
| `security.yml` | Mondays 09:00 IST; PRs changing a lockfile; manual | OSV-Scanner on every lockfile; read-only drift plan for staging and prod (fails on any difference) |

Every job has a timeout. Actions are pinned by commit SHA, and images by digest (ADR 0401).

## First environment apply

CI runs it; the order is handled by dependencies. After the first apply:

1. **Third-party secrets.** These start as the placeholder `UNSET`: `msg91-auth-key`, `whatsapp-token`, `expo-access-token`, `sentry-dsn`, `revenuecat-webhook-secret` and `posthog-personal-api-key` (the jobs' PostHog deletions on erasure and analytics withdrawal; with `posthog_project_id` in `env.tf`). Add the real values as new versions; Terraform never reads or overwrites them:
   `printf %s "$VALUE" | gcloud secrets versions add msg91-auth-key --data-file=- --project=paisaroll-prod`
2. **Generated secrets.** Terraform generates the DB password, `jwt-signing-key`, `otp-hmac-key`, `phone-hmac-key` and `phone-encryption-key` as ephemeral, write-only values, so they are never in Terraform state. To rotate one, bump its `version` (DB: `password_version`), following `docs/infra/runbooks/secret-rotation.md`. Terraform keeps the old version of a generated secret; the runbook disables it. **Except the phone keys:** services read `phone-hmac-key` and `phone-encryption-key` at a pinned version (`secret_versions` in `env.tf`), because a new key would make stored phone data unreadable or unfindable. Rotating them needs a re-key job first, then a bump of the pin (ADR 0201).
3. **DNS.** Create the records below. The managed certificate turns ACTIVE only after DNS points at the LB, which takes 15–60 minutes.
4. **Deploy.** The first deploy replaces Google's placeholder images. Terraform ignores `image` and `traffic` from then on, so it never rolls a deploy back.

## DNS records needed

paisaroll.com's DNS host is still unknown (open question Q7), so DNS is **not** in Terraform yet. Create these by hand, or add a provider module once the host is confirmed.

| Record | Type | Value | Env |
|---|---|---|---|
| `api.paisaroll.com` | A | prod output `load_balancer_ip` | prod |
| `admin.paisaroll.com` | A | same address | prod |
| `api.staging.paisaroll.com` (PROPOSED) | A | staging output `load_balancer_ip` | staging |
| `admin.staging.paisaroll.com` (PROPOSED) | A | same address | staging |
| `paisaroll.com` | CAA (only if CAA records already exist) | add `0 issue "pki.goog"` so Google can issue the certificates | both |
| `paisaroll.com` | TXT | Google site verification, if a Workspace / Cloud Identity org is created on the domain | — |

These are website-side tasks, not DNS records. They're listed so nothing is lost: `/.well-known/assetlinks.json` (Android App Links), `/.well-known/apple-app-site-association` (iOS), referral link paths, and the legal and account-deletion pages (D17, `docs/infra/website-setup.md`).

## Admin sign-in (IAP, D18)

Not decided yet. Both modes are supported:

- **Google Workspace / Cloud Identity on paisaroll.com (default).** IAP uses Google's managed OAuth client: no console steps. Set `admin_allowed_members = ["group:…@paisaroll.com"]`. With an org, pass `org_id` to bootstrap: new projects' log buckets are then created in India too.
- **Personal Gmail accounts, no org.** Google shut the IAP OAuth API in March 2026, so this needs **one manual console step**, the only one: create an OAuth client (APIs & Services → Credentials → Web application) and pass it as `TF_VAR_iap_oauth2_client_id` / `TF_VAR_iap_oauth2_client_secret` (GitHub secret). Admin-activity audit logs then stay in Google's global `_Required` bucket.

## Conventions

- **Terraform sets `args`, never `command`.** The `api` image's `ENTRYPOINT` is `node`, so `admin-api`, `worker` and every job differ only by `args` (`dist/admin.js`, `dist/worker.js`, `dist/jobs.js <job>`). It also lets the first apply start Google's placeholder images. Entry-file names are PROPOSED for WS2.
- **Health.** Every HTTP service answers `GET /health` on `$PORT` (8080) for startup and liveness probes, and for the uptime check. Never `/healthz`: Cloud Run reserves some paths ending in "z" (ruling, 2026-12-05).
- **Image builds are cache-friendly.** Dependency installs use BuildKit cache mounts (`--mount=type=cache` for the uv and pnpm stores). CI reuses layers through GitHub's cache now, and through a registry cache in Artifact Registry once it exists (`deploy-services.yml`). Every CI job has a timeout.
- **Ingress.**
  - `api`, `admin-api` and `admin-web` accept only load-balancer traffic.
  - `worker` (invoked by Cloud Tasks) and `statement-parser` are internal-only.
  - `statement-parser` is invokable only by the `run-api` account.
- **Database connections ≤ 100** (each service gets its size as `DB_POOL_MAX`):

  | Consumer | Connections |
  |---|---|
  | api (30 × 2) | 60 |
  | worker (10 × 1) | 10 |
  | admin-api (3 × 2) | 6 |
  | jobs (~4 overlapping × 2) | 8 |
  | migrate | 2 |
  | **Total (prod)** | **86** |

- **Scheduled jobs** run in Asia/Kolkata time:
  - Salary credit 00:05
  - Cycle close 00:10
  - Coins 01:00
  - Coin expiry 02:00
  - Bill reminders 10:00
  - Nudges every 15 minutes (the users' reminder slots)
  - Notifications dispatch every 5 minutes
  - Weekly check-in Sunday 19:00 (PROPOSED, open question 3)
  - Privacy export/deletion runs hourly (PROPOSED)
- **Module pins.** Envs use local module paths for now. Once the repo is on GitHub, prod moves to `git::…//infra/terraform/modules/<m>?ref=modules-vX.Y.Z` tags, so staging can run ahead of prod.

## PROPOSED values (need confirmation)

| Value | Where | Confirms |
|---|---|---|
| Project IDs, state bucket name | `bootstrap/variables.tf` | Owner (IDs are global; may be taken) |
| Staging hostnames | `envs/staging/env.tf` | Owner |
| Budgets ₹40,000 prod / ₹10,000 staging (in the billing account's currency) | `envs/*/env.tf` | Owner |
| Weekly check-in time; privacy-run cadence | `envs/*/main.tf` | Business (open question 3) / WS2 |
| Secret names and env-var contract; entry files | `envs/*/main.tf` | WS2 |
| Queues `push-fanout`, `exports` (no statement queue: the api calls the parser directly; WS6 may ask for one) | `envs/*/main.tf` | WS2 / WS6 |
| Rate limits: 1,200/min per IP overall; 30/min per IP on `/auth/otp/` | `modules/lb-armor` | WS2 / owner |
| Admin API path `/admin/*` on `admin.` | `envs/*/main.tf` | WS10 |
| statement-parser: concurrency 2, 2 GiB (WS5's suggestion) | `envs/*/env.tf`, `envs/*/main.tf` | WS5 |
