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
  | `rhysd/actionlint` image | 1.7.12 | lints every workflow, with shellcheck (`check.sh actionlint`) |
  | `ghcr.io/google/osv-scanner` image | v2.7.1 | known vulnerabilities in every lockfile |
  | Terraform, TFLint, Checkov images | ADR 0400 | `check.sh`, and `tf.sh` for plan and apply |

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
- **Code scanning stays a gap on Free.** CodeQL and GitHub secret scanning are unavailable on a Free private repo. `ci.yml` will use gitleaks for secrets, and CodeQL waits on the plan-tier decision.
