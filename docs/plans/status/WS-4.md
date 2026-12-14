# WS-4 status: Infrastructure and CI/CD

_Branch `ws4/deploy` · worktree `../paisaroll-ws4-deploy` · updated 2026-12-14_

The old `ws4/infra` branch and `../paisaroll-ws4` worktree hold pre-rewrite history: never merge or push them. Work continues on `ws4/deploy`, cut from `main` at `f622ab5`.

## Milestone

**M1 Terraform: DONE** and on `main`. Nothing is applied (D14).
**M2 Containers and local stack: DONE** and on `main`. The Compose stack needs the local keys added in this pass to start again (below).
**M3 GitHub Actions: in progress.**
- On `main`: `ci.yml`, `infra.yml`, `security.yml`, and the image CVE fixes (`916d709`). CI on GitHub is green on `main` (handoff 2026-12-14).
- This pass: the public-repo hardening, WS2's and WS6's requests, then `deploy-services.yml` and `mobile.yml`.

## This pass (2026-12-14), in order

| # | Item | State |
|---|---|---|
| 1 | Public-repo hardening (STATUS.md, review follow-ups, WS4 row) | In progress |
| 2 | WS2 W1 (DB TLS), W2 (pin phone keys), W3 (exports bucket); WS6 parser URL and `run.invoker`; `notifications-dispatch` and `nudges` schedules; Cloud SQL instance name per environment | To do |
| 3 | `deploy-services.yml` with an in-VPC smoke job; `mobile.yml` | To do |

Already on `main` before this pass:
- **gitleaks allowlist** for the `DB_PASSWORD = "db-password"` secret-name mappings (`infra/ci/gitleaks.toml`, narrow: rule, path and exact value).
- **WS6's parser request:** `STATEMENT_PARSER_URL` is the parser's deterministic `https://` Cloud Run URL, and `run-api` holds `roles/run.invoker` on the parser (`invoker_members`).

## Owner decisions (2026-12-14)

- **ADR 0401 revisit:** prod jobs use a protected `production` environment, with the owner as required reviewer (set in repo settings), and prod federation also checks the environment claim. CodeQL and dependency review run on PRs. Semgrep and OSV-Scanner stay.
- **Prod canary:** two dispatches. `deploy` ends at 10% on `api`; `promote` moves it to 100%; `rollback` moves traffic back.
- **`mobile.yml`:** Expo's GitHub action, pinned by SHA. It skips until `EXPO_TOKEN` and `apps/mobile/eas.json` exist. A proposed `eas.json` goes to WS3.
- **Billing account, alert emails, IAP members:** GitHub secrets, not variables, so they're masked in public logs.

## Blocked

- **Bootstrap apply and any repo variable or secret:** no GCP account yet (D14). Both need the owner's OK.
- **The `production` environment:** the owner creates it in repo settings, with the owner as required reviewer.

## Open questions

1. **Q7:** where is paisaroll.com's DNS hosted?
2. **Q12:** admin sign-in: a Workspace org, or Gmail?
3. **Q11:** the PROPOSED values in `infra/README.md`.
4. **Q14:** the Google service-account keys EAS holds for FCM and Play Submit.
5. **OpenAPI breaking-change diff in CI** (handoff: WS4 open question 5).

## Requests

None open from WS4 yet in this pass.
