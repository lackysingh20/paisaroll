# ADR 0403: CI security scanners on GitHub Free

- **Status:** Accepted (WS4), 2026-12-06. GitHub plan: the owner keeps Free (no CodeQL). **Amended 2026-12-14:** the repo is public, so CodeQL and dependency review now run in `ci.yml` as well (ADR 0401, revision). Everything below still runs; the CodeQL gap in "Gaps that remain" is closed.
- **Owner:** WS4

## Context

The repo is private on GitHub Free, so CodeQL, GitHub secret scanning and dependency review aren't available. The owner chose Semgrep's free scanner plus gitleaks in `ci.yml`. The brief adds Trivy for images.

## Decision

| Scanner | Version (digest in `infra/scripts/images.sh`) | Runs | Fails on |
|---|---|---|---|
| Semgrep CE (`semgrep scan`, registry rules `p/default`) | 1.188.0 | `ci.yml`, every PR and push to `main` | Any finding. On PRs, only findings the PR introduces (`--baseline-commit`); on `main`, all findings. |
| gitleaks | v8.30.1 | `ci.yml`, full history | Any leak not allowlisted in `infra/ci/gitleaks.toml` |
| Trivy (`image`, vuln scanner) | 0.77.0 | `ci.yml`, each built image | HIGH or CRITICAL with a fix available (`--ignore-unfixed`) |
| OSV-Scanner | v2.7.1 | `security.yml` (ADR 0401) | Any known vulnerability not accepted in `/osv-scanner.toml` |

- **No accounts and no telemetry.** Semgrep runs without login and with `--metrics=off`. Its rules are fetched from the public registry at run time.
- **Suppressions are explicit and reasoned.**
  - Semgrep: `# nosemgrep: <rule>` on the line, with the reason beside it.
  - gitleaks: an `[[allowlists]]` entry scoped to rule, path and exact value.
  - OSV: an `[[IgnoredVulns]]` entry with a reason and an expiry of 90 days at most.
  - Trivy: none yet. If one is ever needed, use a `.trivyignore` entry with a reason.

## Consequences

- **Semgrep's rules aren't pinned.** The registry's rules change, so `main` can turn red without a code change. That's intended: it's a new finding to fix or suppress with a reason.
- **gitleaks can pass by seeing nothing.** It reports "no leaks found" on an empty or unreadable history, which happens in a git worktree whose `.git` isn't mounted. `ci.yml` asserts the history isn't empty first.
- **Gaps that remain** compared with GitHub Advanced Security: no cross-file dataflow analysis (CodeQL), and no push-time secret blocking.
