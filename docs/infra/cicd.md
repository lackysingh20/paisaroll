# CI/CD

> Status: v2 (2026-12-14). Owner: WS4, who owns `.github/workflows/**` and keeps this doc current.
> Sources: plan §7 (workflows table, GitHub plan check), §9, §10, §11; WS4 brief (`docs/plans/workstreams/WS-4.md`); `infra/README.md`, ADR 0400, ADR 0401 (revised 2026-12-14 for the public repo), ADR 0403, and the workflows in `.github/workflows/`; CLAUDE.md §9–§10. Items marked **Proposed** go beyond those sources and need WS4 or orchestrator sign-off.
> Related: [environments](environments.md) · [terraform](terraform.md) · [deploy-and-rollback runbook](../engineering/runbooks/deploy-and-rollback.md) · [infra runbooks](runbooks/README.md).

---

## 1. Workflows

| Workflow | Triggers | Does |
|---|---|---|
| `ci.yml` | Pull requests; pushes to `main` | Prettier, lint, typecheck, tests, build, migrations check, parser tests, benchmark export, image builds + Trivy, gitleaks, Semgrep CE, CodeQL; dependency review on PRs (§3) |
| `infra.yml` | PRs touching `infra/**` or workflows; pushes to `main` touching Terraform; manual | Static checks → plan counts on the PR → staging apply on `main`; prod by manual run with approval (§4) |
| `deploy-services.yml` | Pushes to `main` that change a service; manual | Build once, deploy staging; promote the same digests to prod with a 10% canary; roll back (§5) |
| `mobile.yml` | Pushes to `main` touching the app; tags `mobile-v*`; manual | EAS Update or EAS Build by native fingerprint; production build and submit; production update (§6) |
| `security.yml` | Mondays 09:00 IST; PRs changing a lockfile; manual | OSV-Scanner on every lockfile; Terraform drift plan for staging and prod (§7) |

End to end:

```
PR ──> ci.yml (+ infra.yml / security.yml when their paths change) ──> review ──> merge
merge to main ──> deploy-services.yml: build, push, migrate, smoke, staging 100%
              ──> infra.yml: apply to staging (Terraform changes)
              ──> mobile.yml: EAS Update to "preview", or EAS Build when native code changed
manual run on main + owner's approval in `production`
              ──> deploy-services.yml (prod: deploy = canary 10%, then promote = 100%)
              ──> infra.yml (prod: plan, then apply)
manual run on main ──> mobile.yml (production build + submit, or production update)
```

## 2. Conventions (ADR 0401)

| Rule | Detail |
|---|---|
| Pinning | Actions pinned to a commit SHA with the version in a comment. Tool images pinned by tag and digest in `infra/scripts/images.sh`. CLIs installed by actions are pinned too (gcloud 595.0.0, eas-cli 28.2.0) |
| Permissions | Every workflow sets `permissions: {}`; each job asks only for what it needs. `id-token: write` only for jobs that reach GCP; `pull-requests: write` only for the plan comment; `security-events: write` only for CodeQL |
| Untrusted input | Event fields reach scripts only through `env:`, never `${{ }}` inside `run:` (actionlint enforces it). Manual inputs are validated (a SHA must be 40 hex characters) |
| Public logs | The repo is public, so its logs, step summaries, PR comments and artifacts are too. Terraform output stays in the runner (§4). Values that point at people or money are secrets, which GitHub masks |
| Timeouts | Every job sets `timeout-minutes` |
| GCP access | OIDC to Workload Identity Federation; no keys. Each CI account is bound to one workflow file, ref and event, and the prod accounts to the `production` environment ([terraform §4](terraform.md#4-github-federation-and-ci-accounts)) |
| Prod gate | A manual run on `main` **and** the owner's approval: prod jobs run in the protected `production` environment |
| Before bootstrap | GCP jobs are skipped until the repository variable `GCP_WIF_PROVIDER` exists, so only static checks run. `mobile.yml` is skipped until `EXPO_TOKEN` and `apps/mobile/eas.json` exist |
| Forks | Jobs that reach GCP or write to the PR skip PRs from forks |
| Terraform | Runs through `infra/scripts/tf.sh` in the pinned image; it refuses `apply` outside GitHub Actions |
| Concurrency | Superseded PR runs are cancelled; applies and deploys are never cancelled half-way |
| Runners | `ubuntu-24.04` |

## 3. `ci.yml`

| # | Job | Detail |
|---|---|---|
| 1 | `node` | Cached pnpm install (frozen lockfile) on Node 24 (ADR 0014); `pnpm format:check`; `turbo run lint typecheck test build` (PRs: affected packages only); `pnpm db:generate` must leave git clean. Engine golden tests, contract tests and token contrast tests run inside `pnpm test` |
| 2 | `python` | `export.py --check` (benchmark export matches the workbook; skipped without the private repo) and `uv run pytest` for the statement parser |
| 3 | `images` | Build `api`, `admin-web` and `statement-parser` (no push) with a GitHub-cache layer cache, then Trivy: fails on HIGH or CRITICAL with a fix available |
| 4 | `secrets` | gitleaks over the full history, with the narrow allowlists in `infra/ci/gitleaks.toml` |
| 5 | `semgrep` | Semgrep CE `p/default` (PRs: only findings the PR introduces; ADR 0403) |
| 6 | `codeql` | CodeQL for `actions`, `javascript-typescript` and `python`, `build-mode: none`; results in code scanning. Keep code scanning on advanced setup: GitHub's default setup makes these uploads fail |
| 7 | `dependency-review` | PRs only: fails on a new dependency with a known vulnerability of any severity |

The OpenAPI breaking-change diff from plan §7 isn't in `ci.yml` yet (WS4 open question 5). It must be green on `main` (WS4 brief).

## 4. `infra.yml`

| Trigger | Jobs |
|---|---|
| PR touching `infra/**` or `.github/workflows/**` | `checks` (`infra/scripts/check.sh all`: fmt, validate, test, tflint, checkov, actionlint) → `plan` for staging and prod with the read-only `tf-plan` account, `-lock=false`. One PR comment per environment, updated in place (only a comment by `github-actions[bot]`). Skipped for fork PRs |
| Push to `main` touching `infra/terraform/**`, `infra/scripts/**` or `infra.yml` | `checks` → `apply` to staging with `tf-apply-staging`: plan with the lock, then apply exactly that plan |
| Manual run on `main` | Inputs `environment` (staging, prod) and `action` (plan, apply). A prod apply runs in the `production` environment and waits for the owner's approval |

**What reaches public surfaces.** Plans show emails, IAP members and billing IDs, so Terraform's output is written to a file in the runner. The log, step summary and PR comment carry only the `Plan:` counts (or "No changes."), `Apply complete`, and on failure the `Error:` title lines. Read the full plan locally: `infra/scripts/tf.sh <env> plan` with your own login (`infra/CLAUDE.md` allows plans locally).

Details:

- Apply jobs allow 60 minutes because a first apply creates Cloud SQL.
- Terraform variables come from repository variables and secrets (§8), read only by the jobs that reach GCP.

## 5. `deploy-services.yml`

**Staging (every push to `main` that changes a service; or a manual run, environment `staging`, action `deploy`):**

| # | Step | Detail |
|---|---|---|
| 1 | Build once | Build `api`, `admin-web` and `statement-parser` and push them to `asia-south1-docker.pkg.dev/<ops project>/containers/<image>:<full git SHA>`, with `deploy-staging`. Tags are immutable, so a SHA that already has an image isn't rebuilt |
| 2 | Resolve | Each image's digest from its SHA tag; everything is deployed by digest |
| 3 | Migrate | Point the `migrate` job at the new `api` digest and execute it, waiting; a failure stops the deploy before anything moves |
| 4 | No-traffic revisions | `gcloud run services update <service> --image=<digest> --no-traffic --tag=sha-<12 chars>` for `api`, `admin-api`, `worker`, `admin-web` and `statement-parser` |
| 5 | Smoke test | Execute the `smoke` Cloud Run job (below) with the new revisions' tagged URLs; any non-2xx fails the deploy |
| 6 | Traffic | 100% to the tagged revisions |
| 7 | Jobs | Every Cloud Run job in the region gets the new `api` digest |

**Prod (manual run on `main`, environment `prod`, the SHA that staging runs; the owner approves the run in `production`):**

| Action | Does |
|---|---|
| `deploy` | Resolve the SHA's digests (**no rebuild**, plan §7) → migrate → no-traffic revisions → smoke test → **10% of `api` traffic** to the new revision; `admin-api`, `worker`, `admin-web` and `statement-parser` go to 100% (low or internal traffic). Jobs keep the old image. The step summary says what to watch |
| `promote` | `api` to 100% of the SHA, then every job to its `api` image |
| `rollback` | Every service's traffic to the revision tagged with an earlier SHA (its `sha-…` tag must exist, so it must have been deployed in that environment), and every job back to that SHA's `api` image. Also works in staging. Migrations are never undone ([runbook §6](../engineering/runbooks/deploy-and-rollback.md#6-database-migrations)) |

**The smoke job.** `api` accepts only load-balancer traffic and the other services are internal, so GitHub's runners can't reach them. The `smoke` Cloud Run job runs inside the VPC (Direct VPC egress, Private Google Access): Node from the `api` image with a short inline script in Terraform, no extra image or dependency. For each target it fetches an ID token for the service's URL from the metadata server, calls `/health` on the tagged URL (3 tries, 10 s each), and exits non-zero if any answer isn't 2xx. Its account `run-smoke` holds only `run.invoker` on the services. Tested 2026-12-14 in the real `api` image against a fake metadata server: healthy → 0, unreachable → 1, no targets → 2.

`deploy-prod` can pull but not push images. Terraform ignores `image` and `traffic` after the first deploy, so applies never undo deploys (`infra/README.md`).

## 6. `mobile.yml`

| Trigger | Action |
|---|---|
| Push to `main` touching `apps/mobile`, `packages/**`, `data/**` or the lockfile; manual `preview` | Expo's `continuous-deploy-fingerprint` action with profile `preview`: if no EAS build has this native fingerprint, it starts an EAS Build (Android + iOS); otherwise it publishes an EAS Update to the `preview` branch (staging) |
| Tag `mobile-v*`, or manual `production-build` | `eas build --profile production --platform all --auto-submit` → Play internal track and TestFlight (plan §7). The job only starts the build (`--no-wait`) |
| Manual `production-update` | `eas update --branch production`. With fingerprint runtime versions, it reaches only store builds whose native code matches |

The whole workflow is skipped (with a notice) until the `EXPO_TOKEN` secret is set and `apps/mobile/eas.json` exists. WS3 owns the app config: `eas.json`, `expo-updates` and `runtimeVersion: { policy: "fingerprint" }` (request in `status/WS-4.md`).

Not in the workflow yet (**Proposed**): Sentry source maps for every build and update ([observability §5](../engineering/observability.md#5-errors-sentry)); the 30 MB app-size budget (SH §18.3; WS9 chooses the measure); nightly Maestro E2E ([testing §2.4](../engineering/testing.md#24-end-to-end-maestro)).

**Credentials.** GitHub holds only `EXPO_TOKEN`. Signing keys, APNs and FCM credentials, the Play publishing credential and the App Store Connect API key live in EAS (plan §6). Two of those are Google service-account keys (FCM v1 for push, Play Console API for Submit). That conflicts with "no service-account keys anywhere" (`infra/CLAUDE.md`) unless the owner accepts them as a scoped exception (open question Q14; [security §3](../engineering/security.md#3-secrets)).

Store releases after Submit (closed beta, production, phased release) are done in the Play Console and App Store Connect by the owner (plan §11 release row).

## 7. `security.yml`

| Job | Trigger | Does |
|---|---|---|
| `dependencies` | Weekly (Mondays 09:00 IST), PRs changing `pnpm-lock.yaml` or `uv.lock`, manual | OSV-Scanner v2.7.1 over every lockfile; **fails on any known vulnerability**. Accepted findings are listed with a reason in `osv-scanner.toml`. Also catches advisories published after a merge, which dependency review on PRs can't |
| `drift` | Weekly and manual (not on PRs), after bootstrap | Read-only plan for staging and prod; any difference fails the job ("someone changed GCP outside Terraform, or `main` has an unapplied change"). Only the `Plan:` counts are printed |

Plan §7 also lists Renovate in `security.yml`; ADR 0401 makes pin bumps manual. Open point (§10).

## 8. Secrets and variables inventory

Names only; no values in the repo.

**GitHub repository variables** (identifiers; `infra/README.md`):

| Variable | From |
|---|---|
| `GCP_WIF_PROVIDER` | bootstrap output `workload_identity_provider` |
| `GCP_SA_TF_PLAN`, `GCP_SA_TF_APPLY_STAGING`, `GCP_SA_TF_APPLY_PROD`, `GCP_SA_DEPLOY_STAGING`, `GCP_SA_DEPLOY_PROD` | bootstrap output `ci_service_accounts` |
| `GCP_REGISTRY` | bootstrap output `registry_url` |
| `GCP_PROJECT_OPS`, `GCP_PROJECT_STAGING`, `GCP_PROJECT_PROD` | bootstrap output `project_ids` |
| `IAP_OAUTH2_CLIENT_ID` | Gmail admin mode only |

**GitHub secrets:**

| Secret | Used by |
|---|---|
| `GCP_BILLING_ACCOUNT` | `infra.yml`, `security.yml` (budgets) |
| `ALERT_EMAILS` | `infra.yml`, `security.yml` (HCL list) |
| `ADMIN_ALLOWED_MEMBERS` | `infra.yml`, `security.yml` (HCL list of IAP members) |
| `IAP_OAUTH2_CLIENT_SECRET` | `infra.yml`, `security.yml` (Gmail admin mode only) |
| `EXPO_TOKEN` | `mobile.yml` |
| `SENTRY_AUTH_TOKEN` | Source-map upload (**Proposed**; could live in EAS instead) |

**GitHub environments:** `production` (required reviewer: the owner; deployment branches: `main` only), created once by the owner in repo settings. `staging` has no rules; GitHub creates it on first use.

**EAS (Expo):** Android upload key, iOS certificates and profiles, APNs key, FCM v1 credential, Play publishing credential, App Store Connect API key, per-profile public build variables (API URL, Sentry DSN) ([environments §7](environments.md#7-mobile-build-profiles-and-update-channels)).

**GCP Secret Manager** (per environment project): see [security §3](../engineering/security.md#3-secrets).

## 9. The GitHub plan

The repo is **public** (conflict log 68) on **GitHub Free**. On a public repo, Free includes:

| Feature | Use here |
|---|---|
| Protected environments with required reviewers | `production` gates prod applies and deploys |
| Code scanning (CodeQL) and dependency review | `ci.yml` (§3), beside Semgrep CE, gitleaks, Trivy and OSV-Scanner |
| Branch protection and required checks | Available; the owner decides whether to turn them on for `main` |
| Unlimited Actions minutes on standard runners | No minute budget for Linux jobs |

What public means for CI: logs, step summaries, PR comments and artifacts are readable by anyone. Hence the rules in §2 and §4.

## 10. Open points

| Point | Owner |
|---|---|
| Branch protection and required checks on `main` | Owner |
| Renovate or Dependabot (plan §7) vs manual pin bumps (ADR 0401) | Orchestrator, WS4 |
| Google service-account keys held by EAS for FCM and Play Submit (§6) | Owner |
| Where Maestro runs: GitHub runners or EAS Workflows (§6) | WS9 |
| OpenAPI breaking-change diff in `ci.yml` (§3) | Owner, WS4 |
| Cloud Run revision tags accumulate (one `sha-…` tag per deploy); prune old ones before they reach Cloud Run's limit | WS4 |
