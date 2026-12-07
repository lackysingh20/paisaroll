# ADR 0401: GitHub Actions conventions and CI tools

- **Status:** Accepted (WS4), 2026-12-05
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
- **Prod gate.** A prod apply needs a manual `workflow_dispatch` on `main`. Workload Identity Federation enforces the same rule on GCP's side, through the `main_dispatch` attribute. If the plan becomes Team or above, add a protected `production` environment as well.
- **Dependency review on Free.** OSV-Scanner runs weekly, and on any PR that changes a lockfile. It fails on any known vulnerability, and an accepted one must be listed with a reason in `osv-scanner.toml`. It covers both pnpm and uv, which the dependency-review action wouldn't do on Free anyway.
- **GCP jobs are skipped until bootstrap.** Until the repository variable `GCP_WIF_PROVIDER` exists, only the static checks run, so CI stays meaningful before GCP exists.

## Consequences

- **Bumps are manual edits.** The digest and SHA pins aren't updated by Dependabot. When a bump is wanted, edit `images.sh` or the `uses:` line, then run `infra/scripts/check.sh all`.
- **The owner keeps GitHub Free (2026-12-06), so there's no CodeQL.** Semgrep CE, gitleaks and Trivy run in `ci.yml` instead (ADR 0403).
