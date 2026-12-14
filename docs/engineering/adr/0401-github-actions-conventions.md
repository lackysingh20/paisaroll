# ADR 0401: GitHub Actions conventions and CI tools

- **Status:** Accepted (WS4), 2026-12-05. Revised 2026-12-14 for the public repo (owner's decisions; "Revision" below).
- **Owner:** WS4

## Context

The workflows must be written before there's a GCP account (D14), on a private repo that may be on GitHub Free. Free private repos have no environment approvals and no GitHub Advanced Security. That rules out CodeQL, secret-scanning alerts and the dependency-review action.

## Decision

- **Third-party code is pinned to exact bytes.**
  - Actions are pinned to a commit SHA, with the version in a comment.
  - Tool images are pinned to tag plus multi-arch digest, in one file, `infra/scripts/images.sh`, which both scripts and workflows source.

  | Pin | Version | Used for |
  |---|---|---|
  | `actions/checkout` | v7.0.1 (`3d3c42e…`) | every job, with `persist-credentials: false` |
  | `google-github-actions/auth` | v3.0.0 (`7c6bc77…`) | OIDC → Workload Identity Federation; no keys |
  | `pnpm/action-setup` | v6.1.1 (`73e4699…`) | pnpm from `packageManager` (`ci.yml`) |
  | `actions/setup-node` | v7.2.0 (`8fccf15…`) | Node from `.nvmrc`, with the pnpm store cached |
  | `astral-sh/setup-uv` | v10.4.2 (`36300ba…`) | uv 0.11.26 for the parser tests and the benchmark check |
  | `docker/setup-buildx-action` | v4.4.1 (`f87e599…`) | BuildKit for the image builds |
  | `docker/build-push-action` | v7.4.0 (`c3c9e26…`) | image builds with a GitHub-cache layer cache |
  | `actions/cache` | v6.1.0 (`55cc834…`) | Trivy's vulnerability database, refreshed daily |
  | `github/codeql-action` (`init`, `analyze`) | v4.39.6 (`8195958…`) | CodeQL in `ci.yml` (revision below) |
  | `actions/dependency-review-action` | v5.0.1 (`bbc44d1…`) | dependency review on PRs (`ci.yml`) |
  | `google-github-actions/setup-gcloud` | v3.0.1 (`aa5489c…`), gcloud 595.0.0 | `deploy-services.yml` |
  | `expo/expo-github-action` (setup, `continuous-deploy-fingerprint`) | 9.0.2 (`5273c21…`), eas-cli 28.2.0 | `mobile.yml` (EAS Build, Submit, Update) |
  | `rhysd/actionlint` image | 1.7.12 | lints every workflow, with shellcheck (`check.sh actionlint`) |
  | `ghcr.io/google/osv-scanner` image | v2.7.1 | known vulnerabilities in every lockfile |
  | Terraform, TFLint, Checkov images | ADR 0400 | `check.sh`, and `tf.sh` for plan and apply |
  | Semgrep, gitleaks, Trivy images | ADR 0403 | `ci.yml` |

  No tool image is pulled from Docker Hub; its anonymous pull limit stalled runs on 2026-12-06. Each image comes from the vendor's registry, or else from Google's Docker Hub mirror at the same digest.

- **Least privilege.**
  - Each workflow sets `permissions: {}`, and each job asks for only what it needs.
  - `id-token: write` is granted only to the jobs that reach GCP. `pull-requests: write` is granted only to the plan job, which posts the plan.
  - Untrusted event fields reach scripts only through `env:`, never through `${{ }}` inside `run:` (actionlint enforces this).
- **Every job has `timeout-minutes`.** A stalled network fetch can't hold a runner for hours: the statement-parser build once hung for 95 minutes at `uv sync`.
- **Terraform in CI runs through `infra/scripts/tf.sh`.**
  - It uses the same pinned image as the local checks.
  - It refuses `apply` outside GitHub Actions.
  - PR and drift plans use the read-only `tf-plan` account. That account can't write the state lock, so those plans run with `-lock=false`.
  - Applies take the lock and apply exactly the saved plan.
- **Prod gate.** A prod apply or deploy needs a manual `workflow_dispatch` on `main`, in the protected `production` environment (revision below). Workload Identity Federation enforces the same rules on GCP's side.
- **Dependency review on Free.** OSV-Scanner runs weekly, and on any PR that changes a lockfile. It fails on any known vulnerability, and an accepted one must be listed with a reason in `osv-scanner.toml`. It covers both pnpm and uv, which the dependency-review action wouldn't do on Free anyway.
- **GCP jobs are skipped until bootstrap.** Until the repository variable `GCP_WIF_PROVIDER` exists, only the static checks run, so CI stays meaningful before GCP exists.

## Consequences

- **Bumps are manual edits.** The digest and SHA pins aren't updated by Dependabot. When a bump is wanted, edit `images.sh` or the `uses:` line, then run `infra/scripts/check.sh all`.
- ~~The owner keeps GitHub Free (2026-12-06), so there's no CodeQL.~~ Superseded by the revision: the repo is public, so CodeQL runs beside Semgrep CE, gitleaks and Trivy (ADR 0403).

## Revision, 2026-12-14: the repo is public

The repo went public (conflict log 68) and stays on GitHub Free. On a public repo, Free includes protected environments with required reviewers, CodeQL and dependency review. Workflow logs, step summaries, PR comments and artifacts are public too. The owner chose:

- **A `production` environment gates prod.** Prod applies (`infra.yml`) and prod deploys (`deploy-services.yml`) run in it, and the owner is its required reviewer (set once in repo settings). Federation for `tf-apply-prod` and `deploy-prod` also requires the token's `environment` claim to be `production`. Staging applies and deploys run in an unprotected `staging` environment, for the deployment history only.
- **CodeQL and dependency review run on PRs** (`ci.yml`). CodeQL covers TypeScript/JavaScript, Python and the workflows (`build-mode: none`), and adds the cross-file dataflow that Semgrep CE lacks. Dependency review fails a PR that adds a dependency with a known vulnerability. Semgrep, gitleaks, Trivy and OSV-Scanner stay: OSV-Scanner also covers `uv.lock` and catches advisories published after a merge. Code scanning must stay on advanced setup (this workflow); turning on GitHub's default setup makes the uploads fail.
- **Identifiers that point at people or money are secrets, not variables:** `GCP_BILLING_ACCOUNT`, `ALERT_EMAILS` and `ADMIN_ALLOWED_MEMBERS`. GitHub masks secrets in logs. They're read only by the jobs that reach GCP, never at workflow level.
- **Terraform output stays off public surfaces.** Plans and applies write to a file in the runner. The log, step summary and PR comment show only the `Plan:` counts, `Apply complete`, and on failure the `Error:` title lines (which name the problem, not variable values). The full plan is read locally: `infra/scripts/tf.sh <env> plan`, with the owner's own login.
- **PR plan jobs skip PRs from forks,** and the plan comment updates only a comment written by `github-actions[bot]`.
- **CLIs follow the 7-day release cooldown** that pnpm uses (ADR 0021): eas-cli 28.2.0, not the 2-day-old 28.3.1.
- **Federation is pinned per CI account** to the repository ID, the allowed events (`pull_request`, `push`, `workflow_dispatch`, `schedule`; never `pull_request_target` or `workflow_run`) and its workflow file through `job_workflow_ref` (`docs/infra/terraform.md` §4).
