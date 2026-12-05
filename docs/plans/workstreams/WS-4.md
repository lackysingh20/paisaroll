# WS4: Infrastructure and CI/CD

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 1 | `ws4/infra` | `docs/plans/status/WS-4.md` | 0400–0499 |

## Goal

Define everything PaisaRoll runs on as code:
- GCP in Mumbai (`asia-south1`), through Terraform.
- Docker images and a local Compose stack.
- GitHub Actions for CI, infra, deploys and mobile builds.

No console changes and no long-lived keys.

## Read first

1. `CLAUDE.md`, `infra/CLAUDE.md` and `docs/plans/workstreams/README.md`.
2. Master plan:
   - §6: architecture and capacity
   - §7: environments, Terraform layout, containers, workflows, GitHub plan check, costs
   - §8: security, DPDP and CERT-In log retention
3. These docs are being written now; merge `main` once they arrive:
   - `docs/infra/{environments,terraform,cicd,costs,website-setup}.md`
   - `docs/engineering/{architecture,security,observability}.md`
   - `docs/engineering/runbooks/*`

## You own (exclusive)

- `infra/**`: Terraform, `infra/docker/compose.yml` and `infra/README.md`.
- `.github/workflows/**`.
- Once the orchestrator's scaffold is on `main`: `apps/api/Dockerfile` and `apps/admin/Dockerfile`, with their `.dockerignore` files.
- WS5 writes `apps/statement-parser/Dockerfile`; you review it against your conventions.
- Once they are on `main`: updates to `docs/infra/{environments,terraform,cicd}.md`.
- `docs/engineering/adr/0400-…` to `0499-…`.

## Constraints

- **No GCP account or billing yet (D14).** Write and statically check everything, and apply nothing. `terraform apply` runs only from CI. The one-time bootstrap apply needs the owner's OK.
- **Tools.** Terraform isn't installed on this Mac. Ask the owner before installing terraform, tflint, checkov, trivy or actionlint with Homebrew.
- **DNS.** We don't yet know where paisaroll.com's DNS is hosted. Keep DNS out of Terraform until the owner confirms it, and list the records we'll need in `infra/README.md`.
- **Secrets.** Never commit state, tfvars with real values, keys or `.env*` files; `.gitignore` blocks them. Commit `*.tfvars.example` instead.
- **Actions.**
  - Pin every action to a commit SHA.
  - Set least-privilege `permissions:`.
  - Reach GCP through OIDC and Workload Identity Federation.
  - Private repos on GitHub Free have no environment approvals. The orchestrator confirms the plan tier. If it's Free, gate prod with a manual `workflow_dispatch`.

## Deliverables

### M1: Terraform (start now)

1. **`infra/terraform/bootstrap/`:** versioned GCS state bucket, GitHub Workload Identity Federation for repo `lackysingh20/paisaroll`, CI service accounts.
2. **`infra/terraform/modules/`:**

   | Group | Modules |
   |---|---|
   | Foundation | `project-services`; `network` (VPC, Direct VPC egress); `iam` (one least-privilege service account per service); `artifact-registry` |
   | Compute and data | `cloud-run-service`; `cloud-run-job`; `cloudsql-postgres` (Postgres 17, HA, private IP, PITR, backups and DR in `asia-south2`); `secrets`; `scheduler`; `tasks` |
   | Edge | `lb-armor` (managed certs for `api.` and `admin.`, Cloud Armor WAF, per-IP rate limits); `iap` (admin: Google sign-in with an allow-list, D18) |
   | Operations | `logging` (asia-south1 log buckets, retention ≥ 365 days: DPDP needs ≥ 1 year, CERT-In 180 days in India); `monitoring` (uptime checks, SLO alerts, budgets) |

3. **`infra/terraform/envs/{staging,prod}`:** separate projects and pinned module versions. Prod sizing from master plan §6:
   - `api`: 1–2 minimum instances, concurrency 80, maximum 30.
   - Cloud SQL: 2 vCPU / 8 GB, HA.
   - Total database connections ≤ 100.
4. **What to model:**
   - **Cloud Run services:** `api`, `admin-api`, `worker`, `admin-web`. Also `statement-parser`, with internal ingress, invokable only by the `api` service account.
   - **Cloud Run Jobs:** `migrate`, plus these scheduled jobs (times are Asia/Kolkata):

     | Job | Time |
     |---|---|
     | Salary credit | 00:05 |
     | Cycle close | 00:10 |
     | Coins | 01:00 |
     | Coin expiry | 02:00 |
     | Bill reminders | 10:00 |
     | Nudges | 21:00 |
     | Weekly check-in | Weekly; time proposed, open question 3 |
     | Data export and deletion | Recurring runs |

   - **Cloud Tasks queues.**
5. **Checks:** all of these clean:
   - `terraform fmt -check -recursive`
   - `terraform validate`, run after `terraform init -backend=false`
   - tflint
   - checkov

### M2: Containers and local stack (after the orchestrator's scaffold is on `main`)

6. **Dockerfiles** for `api` and `admin-web`:
   - `api` is one image with separate commands for api, admin-api, worker and migrate.
   - Multi-stage, non-root, slim or distroless, with healthchecks.
   - Built from the pnpm workspace with `turbo prune`.
7. **`infra/docker/compose.yml`:** Postgres 17, api, admin-api, admin-web, statement-parser and migrate. `docker compose up` gives a working local stack.

### M3: GitHub Actions

8. **`ci.yml`** (on PRs), in order:
   1. Cached pnpm install.
   2. `pnpm lint`, `pnpm typecheck`, `pnpm test` (Turborepo, affected packages only).
   3. Parser job: `cd apps/statement-parser && uv run pytest`.
   4. OpenAPI breaking-change diff.
   5. Docker build for changed images.
   6. Trivy, gitleaks and CodeQL.

   It must be green on `main`.
9. **`infra.yml`:** fmt, validate, tflint, checkov → `plan` posted as a PR comment → apply to staging on merge. Prod sits behind an approval.
10. **`deploy-services.yml`:**
    - Build and push (tag = git SHA) → migrate job → no-traffic revision → smoke test → shift traffic.
    - Prod: approval → canary 10% → 100%. Rollback = traffic back to the previous revision.
    - Promote images; never rebuild them.
11. **`mobile.yml`:** EAS Build (Android + iOS) and EAS Submit (Play internal track / TestFlight). EAS Update ships to the `preview` and `production` channels; JS-only merges go out over the air.
12. **`security.yml`** (weekly): dependency review and a drift-check `terraform plan`.

## Done when

| Milestone | Evidence to paste |
|---|---|
| M1 | Output of fmt, validate, tflint and checkov, all clean |
| M2 | `docker compose ps` showing healthy services |
| M3 | CI green on a PR |

Your status file is current, and you've reported `STATUS: DONE`.
