# CI/CD

> Status: v1 spec (2026-12-05). Owner: orchestrator → WS4, who owns `.github/workflows/**` and updates this doc as workflows land.
> Sources: plan §7 (workflows table, GitHub plan check), §9, §10, §11; WS4 brief (`docs/plans/workstreams/WS-4.md`); WS4 `infra/README.md`, ADR 0400, ADR 0401, `.github/workflows/infra.yml` and `security.yml` (branch `ws4/infra`); CLAUDE.md §9–§10. Items marked **Proposed** go beyond those sources and need WS4 or orchestrator sign-off.
> Related: [environments](environments.md) · [terraform](terraform.md) · [deploy-and-rollback runbook](../engineering/runbooks/deploy-and-rollback.md).

---

## 1. Workflows

| Workflow | State | Triggers | Does |
|---|---|---|---|
| `ci.yml` | Written (WS4, as on `ws4/infra`; lands on `main` with WS4's PR) | Pull requests; pushes to `main` | Lint, typecheck, tests, parser tests, OpenAPI diff, image builds, Trivy, gitleaks, Semgrep CE (§3; ADR 0403) |
| `infra.yml` | **Written** on `ws4/infra` | PRs touching `infra/**` or workflows; pushes to `main` touching Terraform; manual | Static checks → plans posted on the PR → staging apply on `main`; prod by manual run (§4) |
| `deploy-services.yml` | Planned (WS4 M3) | Pushes to `main`; manual for prod | Build once, deploy staging; promote the same digests to prod with a canary (§5) |
| `mobile.yml` | Planned (WS4 M3) | Tags, manual, merges touching the app | EAS Build and Submit, or EAS Update when the native fingerprint is unchanged (§6) |
| `security.yml` | **Written** on `ws4/infra` | Mondays 09:00 IST; PRs changing a lockfile; manual | OSV-Scanner on every lockfile; Terraform drift plan for staging and prod (§7) |

End to end:

```
PR ──> ci.yml (+ infra.yml / security.yml when their paths change) ──> orchestrator review ──> merge
merge to main ──> deploy-services.yml: build, push, migrate, smoke, staging 100%
              ──> infra.yml: apply to staging (Terraform changes)
              ──> mobile.yml: EAS Update to "preview", or EAS Build when native code changed
manual run on main ──> deploy-services.yml (prod: canary 10% → 100%)
                   ──> infra.yml (prod: plan, then apply)
                   ──> mobile.yml (production build / submit / update)
```

## 2. Conventions (ADR 0401)

| Rule | Detail |
|---|---|
| Pinning | Actions pinned to a commit SHA with the version in a comment (`actions/checkout` v7.0.1, `google-github-actions/auth` v3.0.0). Tool images pinned by tag and digest in `infra/scripts/images.sh` |
| Permissions | Every workflow sets `permissions: {}`; each job asks only for what it needs. `id-token: write` only for jobs that reach GCP; `pull-requests: write` only for the plan comment |
| Untrusted input | Event fields reach scripts only through `env:`, never `${{ }}` inside `run:` (actionlint enforces it) |
| Timeouts | Every job sets `timeout-minutes` |
| GCP access | OIDC to Workload Identity Federation; no keys ([terraform §4](terraform.md#4-github-federation-and-ci-accounts)) |
| Before bootstrap | GCP jobs are skipped until the repository variable `GCP_WIF_PROVIDER` exists, so only static checks run |
| Terraform | Runs through `infra/scripts/tf.sh` in the pinned image; it refuses `apply` outside GitHub Actions |
| Concurrency | Superseded PR runs are cancelled; applies are never cancelled half-way |
| Runners | `ubuntu-24.04` |

## 3. `ci.yml`

Planned by WS4 (brief M3; plan §7). Order from the brief:

| # | Job | Detail |
|---|---|---|
| 1 | Install | Cached pnpm install (frozen lockfile) on Node 24 (ADR 0014) |
| 2 | JS checks | `pnpm format:check` (CLAUDE.md §10), `pnpm lint`, `pnpm typecheck`, `pnpm test`, limited to affected packages by Turborepo. Engine golden tests and coverage thresholds run inside `pnpm test` ([testing §2.1](../engineering/testing.md#21-engine)) |
| 3 | Parser | `cd apps/statement-parser && uv run pytest` |
| 4 | Contracts | Contracts tests (generated OpenAPI matches the committed file, no score-like fields, integer paise; `api.md`) run in `pnpm test`; OpenAPI breaking-change diff against `main` (plan §7); token contrast tests |
| 5 | Images | Docker build of changed images (`api`, `admin-web`, `statement-parser`), no push; layers cached in Artifact Registry once GCP exists (WS4 `infra/README.md`) |
| 6 | Scans | Trivy on the built images; gitleaks on the diff and history |
| — | CodeQL | Not available on GitHub Free; Semgrep CE runs instead (owner ruling 2026-12-06; ADR 0403) |

It must be green on `main` (WS4 brief).

## 4. `infra.yml`

Written on `ws4/infra` (WS4; ADR 0401):

| Trigger | Jobs |
|---|---|
| PR touching `infra/**` or `.github/workflows/**` | `checks` (`infra/scripts/check.sh all`: fmt, validate, tflint, checkov, actionlint) → `plan` for staging and prod with the read-only `tf-plan` account, `-lock=false`, posted as one PR comment per environment and updated in place |
| Push to `main` touching `infra/terraform/**`, `infra/scripts/**` or `infra.yml` | `checks` → `apply` to staging with `tf-apply-staging`: plan with the lock, then apply exactly that plan |
| Manual run (`workflow_dispatch`) on `main` | Inputs `environment` (staging, prod) and `action` (plan, apply). **A prod apply is only possible this way; running it is the approval** |

Details:

- GCP jobs need `vars.GCP_WIF_PROVIDER`; until bootstrap they are skipped.
- Workload Identity Federation enforces the same rules on GCP's side: the staging apply account needs `ref = main`; the prod apply account needs `ref = main` **and** a `workflow_dispatch` event (`attribute.main_dispatch`) ([terraform §4](terraform.md#4-github-federation-and-ci-accounts)).
- Apply jobs allow 60 minutes because a first apply creates Cloud SQL.
- Terraform variables come from repository variables (§8); the only secret is `IAP_OAUTH2_CLIENT_SECRET`, used in the Gmail admin mode.

**Prod procedure** (WS4 `infra/README.md`): Actions → infra → Run workflow on `main`, environment `prod`, action `plan`; read the plan; run again with `apply`.

## 5. `deploy-services.yml`

Planned by WS4 (brief M3; plan §7). **Proposed** design, consistent with WS4's accounts and registry:

**Staging (on every push to `main` that changes a service):**

| # | Step | Detail |
|---|---|---|
| 1 | Build once | Build each changed image; tag with the git SHA; push to `asia-south1-docker.pkg.dev/<ops project>/containers/<image>` as `deploy-staging`. Tags are immutable (WS4 `artifact-registry`) |
| 2 | Migrate | Update the `migrate` job's image to the new digest and execute it, waiting for the result; stop on failure |
| 3 | No-traffic revisions | `gcloud run deploy <service> --image=<image>@sha256:<digest> --no-traffic --tag=sha-<short>` for each changed service; update job images |
| 4 | Smoke test | **Proposed:** execute a `smoke` Cloud Run job inside the VPC against the tagged revision URL. `api` accepts only load-balancer traffic, so GitHub runners can't reach tagged revision URLs; a job with Direct VPC egress can ([Cloud Run private networking](https://docs.cloud.google.com/run/docs/securing/private-networking)). The job doesn't exist in Terraform yet (WS4 to add) |
| 5 | Traffic | 100% to the new revision in staging |

**Prod (manual run on `main`, input: the git SHA running in staging; Proposed inputs):**

| # | Step | Detail |
|---|---|---|
| 1 | Resolve | Look up each image's digest from its immutable SHA tag. **No rebuild** (plan §7) |
| 2 | Migrate | As in staging, with `deploy-prod` |
| 3 | No-traffic revisions and smoke test | As in staging |
| 4 | Canary | 10% of `api` traffic to the new revision (plan §7); watch for 15 minutes (**Proposed**) |
| 5 | Promote | 100%. Low-traffic and internal services go straight to 100% after their smoke checks |
| — | Rollback | Input `action = rollback`: traffic back to the previous revision (plan §7; [runbook](../engineering/runbooks/deploy-and-rollback.md#5-roll-back)) |

`deploy-prod` can only be used by a manual dispatch on `main` (WS4 federation), and it can pull but not push images. Terraform ignores `image` and `traffic` after the first deploy, so applies never undo deploys (WS4 `infra/README.md`).

## 6. `mobile.yml`

Planned by WS4 with WS3 (brief M3; plan §7). **Proposed** design:

| Trigger | Action |
|---|---|
| Merge to `main` touching `apps/mobile` or a package it uses | Compute the native fingerprint (Expo's fingerprint tooling, runtime version policy `fingerprint`, plan §6). **Unchanged** → `eas update` to the `preview` channel (staging). **Changed** → EAS Build with the `preview` profile for Android and iOS |
| Tag `mobile-v*` or manual run with `profile = production` | EAS Build (Android + iOS) with the `production` profile → EAS Submit to the Play internal track and TestFlight (plan §7) |
| Manual run with `update = production` | `eas update` to the `production` channel, only if the fingerprint matches the production build in the stores |
| Nightly (**Proposed**) | Maestro E2E on a preview build ([testing §2.4](../engineering/testing.md#24-end-to-end-maestro)) |

Also in the workflow (**Proposed**): upload source maps to Sentry for every build and update ([observability §5](../engineering/observability.md#5-errors-sentry)); fail when the app exceeds the 30 MB budget (SH §18.3; plan §8 risks; WS9 chooses the size measure).

**Credentials.** GitHub holds only an Expo token (`EXPO_TOKEN`). Signing keys, APNs and FCM credentials, the Play publishing credential and the App Store Connect API key live in EAS (plan §6). Two of those are Google service-account keys (FCM v1 for push, Play Console API for Submit). That conflicts with "no service-account keys anywhere" (`infra/CLAUDE.md`) unless the owner accepts them as a scoped exception (open question Q14; [security §3](../engineering/security.md#3-secrets)).

Store releases after Submit (closed beta, production, phased release) are done in the Play Console and App Store Connect by the owner (plan §11 release row).

## 7. `security.yml`

Written on `ws4/infra` (WS4; ADR 0401):

| Job | Trigger | Does |
|---|---|---|
| `dependencies` | Weekly (Mondays 09:00 IST), PRs changing `pnpm-lock.yaml` or `uv.lock`, manual | OSV-Scanner v2.7.1 over every lockfile; **fails on any known vulnerability**. Accepted findings are listed with a reason in `osv-scanner.toml`. Replaces GitHub's dependency review, which this plan doesn't offer |
| `drift` | Weekly and manual (not on PRs), after bootstrap | Read-only plan for staging and prod; any difference fails the job ("someone changed GCP outside Terraform, or `main` has an unapplied change") |

Plan §7 also lists Renovate in `security.yml`; ADR 0401 makes pin bumps manual. Open point (§10).

## 8. Secrets and variables inventory

Names only; no values in the repo.

**GitHub repository variables** (identifiers, not secrets; WS4 `infra/README.md`):

| Variable | From |
|---|---|
| `GCP_WIF_PROVIDER` | bootstrap output `workload_identity_provider` |
| `GCP_SA_TF_PLAN`, `GCP_SA_TF_APPLY_STAGING`, `GCP_SA_TF_APPLY_PROD`, `GCP_SA_DEPLOY_STAGING`, `GCP_SA_DEPLOY_PROD` | bootstrap output `ci_service_accounts` |
| `GCP_REGISTRY` | bootstrap output `registry_url` |
| `GCP_PROJECT_OPS`, `GCP_PROJECT_STAGING`, `GCP_PROJECT_PROD` | bootstrap output `project_ids` |
| `GCP_BILLING_ACCOUNT` | Billing account ID |
| `ALERT_EMAILS` | HCL list of alert addresses |
| `ADMIN_ALLOWED_MEMBERS` | HCL list of IAP members |
| `IAP_OAUTH2_CLIENT_ID` | Gmail admin mode only |

**GitHub secrets:**

| Secret | Used by | State |
|---|---|---|
| `IAP_OAUTH2_CLIENT_SECRET` | `infra.yml`, `security.yml` (Gmail admin mode only) | WS4 |
| `EXPO_TOKEN` | `mobile.yml` | **Proposed** |
| `SENTRY_AUTH_TOKEN` | Source-map upload | **Proposed** (could live in EAS instead) |

**EAS (Expo):** Android upload key, iOS certificates and profiles, APNs key, FCM v1 credential, Play publishing credential, App Store Connect API key, per-profile public build variables (API URL, Sentry DSN) ([environments §7](environments.md#7-mobile-build-profiles-and-update-channels)).

**GCP Secret Manager** (per environment project): see [security §3](../engineering/security.md#3-secrets).

## 9. The GitHub plan

The private repo stays on **GitHub Free** (owner ruling, 2026-12-06, `docs/plans/STATUS.md`). What that means, from GitHub's documentation:

| Feature (private repo) | Free | Pro / Team | Enterprise | Source |
|---|---|---|---|---|
| Branch protection | No | Yes | Yes | plan §7 |
| Environments, environment secrets, deployment-branch rules | No | Yes | Yes | [Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) |
| Required reviewers, wait timers, custom protection rules | No | **No** | Yes | same |
| Code scanning (CodeQL), dependency review | No | Pro: no. Team: with the paid GitHub Code Security add-on | With GitHub Code Security | [About GitHub Advanced Security](https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security) |
| Actions minutes | 2,000 a month | Pro: 3,000 | | plan §7 |

Consequences:

- **Prod approval is the manual dispatch on `main`**, enforced on GCP's side by Workload Identity Federation (WS4). This stays true even on Pro or Team, because required reviewers on private repos need Enterprise. ADR 0401 and `infra/README.md` suggest adding a protected `production` environment "if the plan becomes Team or above": that would add deployment-branch rules and environment secrets, but **not** an approval step.
- **Required checks** can't be enforced on Free. Until branch protection exists, the orchestrator merges only with every check green (plan §10).
- **CodeQL** isn't available; Semgrep CE, gitleaks, Trivy and OSV-Scanner run instead, and cross-file dataflow analysis stays a known gap (ADR 0403; [security §10](../engineering/security.md#10-supply-chain-and-scanning)).
- **macOS minutes** (iOS simulators for Maestro) are counted at a multiple of Linux minutes on private repos, so iOS E2E runs nightly, not per PR (**Proposed**, [testing §2.4](../engineering/testing.md#24-end-to-end-maestro)).

## 10. Open points

| Point | Owner |
|---|---|
| Revisit GitHub Pro (branch protection) before public launch (owner ruling 2026-12-06) | Owner |
| In-VPC `smoke` job for deploy smoke tests (§5) | WS4 |
| Renovate (plan §7) vs manual pin bumps (ADR 0401) | Orchestrator, WS4 |
| Google service-account keys held by EAS for FCM and Play Submit (§6) | Owner |
| Where Maestro runs: GitHub runners or EAS Workflows (§6) | WS9 |
