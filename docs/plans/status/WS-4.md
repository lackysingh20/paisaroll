# WS-4 status: Infrastructure and CI/CD

_Branch `ws4/infra` · worktree `../paisaroll-ws4` · updated 2026-12-05_

## Milestone

**M1 Terraform: DONE** (written and statically checked; nothing applied, per D14).
**M2 Containers and local stack: BLOCKED.** The orchestrator's scaffold (`apps/api`, `apps/admin`) isn't on `main` yet.
**M3 GitHub Actions: not started.** It follows M2. I can write `infra.yml` and `security.yml` now if wanted, since they don't depend on the scaffold.

## Done (with evidence)

- **`infra/terraform/bootstrap`:**
  - three projects (ops, staging, prod)
  - versioned state bucket, with per-environment write access
  - GitHub Workload Identity Federation (PRs get plan only; `main` gets staging; a manual dispatch on `main` gets prod)
  - five CI accounts
  - the shared Artifact Registry
  - audit logs for all services
  - ops logs kept in India
- **14 modules** in `infra/terraform/modules/`, as listed in the brief.
- **`envs/staging` and `envs/prod`:**
  - Cloud Run: `api`, `admin-api`, `worker`, `admin-web`, and `statement-parser` (internal, invokable by the api account only)
  - jobs: `migrate` plus 8 scheduled jobs on Scheduler (Asia/Kolkata)
  - 3 Cloud Tasks queues
  - Cloud SQL Postgres 17: HA in prod, PITR, backups in asia-south2
  - a single LB with Cloud Armor and IAP
  - logs in asia-south1 for 400 days
  - SLO alerts and budgets
- **Prod sizing:**
  - api: min 2, max 30, concurrency 80
  - Cloud SQL: 2 vCPU / 8 GB HA
  - DB connection budget: 86 of 100
- **Checks:** `infra/scripts/check.sh`. fmt, validate (all 17 roots and modules), tflint and checkov are all clean. Output is in the M1 report.
- **Docs:** `infra/README.md` (bootstrap steps, DNS records list, IAP modes, PROPOSED values) and ADR 0400.

## Next

- M2 once the scaffold is on `main`: `apps/api/Dockerfile`, `apps/admin/Dockerfile`, `infra/docker/compose.yml`.
- M3: `ci.yml`, `infra.yml`, `deploy-services.yml`, `mobile.yml`, `security.yml`.
- Once `docs/infra/*` reaches `main`: merge it and reconcile those docs with this Terraform.

## Blocked

- M2/M3 builds: the scaffold isn't on `main`.
- The bootstrap apply: no GCP account or billing yet (D14). It needs the owner's OK.

## Open questions

1. **Q7:** where is paisaroll.com's DNS hosted? DNS stays out of Terraform until it's known; the records are listed in `infra/README.md`.
2. **GitHub plan tier** (orchestrator). Built as if on Free: prod is gated by a manual `workflow_dispatch`.
3. **Admin sign-in:** Workspace/Cloud Identity org on paisaroll.com, or personal Gmail? The owner says not decided yet. Both modes work; Gmail needs one manual OAuth-client step.
4. **PROPOSED values** (full table in `infra/README.md`):
   - project IDs
   - staging hostnames
   - budgets: ₹40,000 prod, ₹10,000 staging
   - weekly check-in: Sunday 19:00
   - privacy runs: hourly
   - per-IP rate limits

## Requests

- **WS2 (via orchestrator).** Please confirm or adjust:
  - The env-var contract (`DB_*`, `DB_POOL_MAX`, `TASKS_*`, `STATEMENT_PARSER_URL`, `IAP_AUDIENCE`) and the secret names.
  - Entry files `dist/{server,admin,worker,migrate,jobs}.js`, with `ENTRYPOINT node`.
  - `GET /healthz` on every service.
  - The OTP path prefix (`/auth/otp/`).
- **WS5.** statement-parser listens on `$PORT` (8080), answers `GET /healthz` and makes no outbound calls.
- **WS10.** admin-api is served under `/admin/*` on `admin.`.
