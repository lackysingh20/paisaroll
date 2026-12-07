# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`, on its branch until merged.

_Last updated: 2026-12-07 IST_

## Workstreams

| WS | Name | Wave | State | Branch | Notes |
|---|---|---|---|---|---|
| 0 | Phase 0 foundation (orchestrator) | 0 | In progress | `main` | Landed 2026-12-06: contracts v0 (app + admin + parser mirror), DB schema v0 (14 platform tables, migration `0000_platform`), API and admin scaffold. Still to do: domain contracts and tables (pass 2), docs review, guardrails, GitHub repo |
| 1 | Engine | 1 | M3 merged 2026-12-07; next: engine-spec reconciliation | new branch from `main` | 346 tests. Start with the review follow-ups below |
| 2 | Backend platform | 1 | M1 merged 2026-12-07; next: M2 | new branch from `main` | 146 tests. Fix the log leak below before any deploy |
| 3 | Mobile foundation + design system | 1 | M1 and M2 steps 11–12 merged 2026-12-07; next: steps 13–15 | new branch from `main` | 63 + 50 tests. Consent screen rework before any release |
| 4 | Infra & CI/CD | 1 | M2 and M3 workflows merged 2026-12-07; next: deploy and mobile workflows | new branch from `main` | The public-repo fixes below come before any repo variable or GCP bootstrap |
| 5 | Statement parser | 1 | M1–M3 merged | `ws5/statement-parser` | 172 tests; container healthy. Bank templates stay provisional until real statements arrive |
| 6 | Backend domain | 2 | Waiting | — | Needs WS1 M2 (done) and WS2 core |
| 7 | Mobile: onboarding → Home | 2 | Waiting | — | Needs WS3 and WS1 |
| 8 | Mobile: Spends, Goals, Insights, Rewards, You | 2 | Waiting | — | Needs WS3 and contracts |
| 9 | QA, performance & release | 3 | Waiting | — | Needs waves 1–2 |
| 10 | Admin console | 2 | Waiting | — | Needs WS2 core and contracts |

## Merged into `main` (owner-approved, 2026-12-05)

| Branch | Merge commit | Checks re-run on `main` after merging |
|---|---|---|
| `ws4/infra` | `39e6639` | `infra/scripts/check.sh all`: fmt clean, 17/17 valid, tflint clean, checkov 85 passed / 0 failed / 9 skipped |
| `ws5/statement-parser` | `eef0d16` | `uv run pytest`: 172 passed |
| `ws1/engine` | `e58da0c` | Engine lint, typecheck and test through turbo: 3/3 green; benchmark `--check` up to date. The lockfile was resolved by the standard rule |

WS4 has yet to review the statement-parser Dockerfile.

## Merged into `main` (owner-approved, 2026-12-07)

`ws4/infra`, `ws1/engine`, `ws2/backend-platform` and `ws3/mobile-foundation` were merged on an integration branch, checked, then fast-forwarded into `main`. The lockfile conflict was resolved by the standard rule; a clean install needed `'@parcel/watcher': false` in `pnpm-workspace.yaml` (prebuilt binaries are used). WS2's `cpu-features`, `protobufjs` and `ssh2` denials are accepted.

Checks on `main` after the last change: frozen install, lint 8/8, typecheck 8/8, format clean, tests 8/8 (engine 345 + 1 skipped, api 146, design-tokens 92, mobile 63, ui 50, contracts 19, db 6, admin 1), statement-parser 172.

The repo is going public (conflict log 68). The benchmark workbook moves to the private `paisaroll-business` repo; the engine's workbook check and `export.py --check` now read it from `PAISAROLL_BUSINESS_REPO` (or a sibling `paisaroll-business` folder) and report "skipped" without it.

**Start every new workstream branch from the new `main`** (`git switch -c ws<N>/<topic> main`). `main`'s history was rewritten before the first push to drop the business source documents, `costs.md` and `accounts-checklist.md`, which now live in the private [`lackysingh20/paisaroll-business`](https://github.com/lackysingh20/paisaroll-business) repo. The old `ws1/engine` … `ws5/statement-parser` branches still carry them: never push them or merge them into a new branch. A local pre-push hook refuses them.

### Review follow-ups (first items of each workstream's next task)

| WS | Before | Follow-ups |
|---|---|---|
| WS1 | WS6 uses these modules | `eating_out` (CL 61): swiggy, zomato and restaurants map to it, and `bucketOf('eating_out')` must not throw. "No spend today" counts in the salary-credit look-back (CL 33). Late-entry window `entryDateStatus` (CL 63). A salary change applies from the next salary day (§11.3 rule 3). Parser: `t in DAY_WORDS` matches inherited keys ("constructor"). First grade on the 4th salary day (CL 32; the code gives the 5th). `goal_milestone` needs a ₹2,000 target and no 100% grant. Add `weekly_checkin`. Day map: `no_spend` vs `empty` |
| WS2 | Any deploy | `errorFields` logs `err.stack`, which carries Drizzle's query params (names, emails, IPs). Verify accepts only `terms_privacy`, `account_updates` and `marketing` consents. Refresh lost-response grace window. DB TLS `verify-full` with the server CA. Attestation after commit needs try/catch and a time budget. Pin the phone key secret versions until a re-key job exists. Honour `users.status` at sign-in. Declare 429 on refresh and 503 `config_unavailable` in the contract |
| WS3 | Any release (1); feature screens calling the API (rest) | Consent screen to `consents.md` §4.1 and PRD §5.4: itemised notice, "I'm 18 or older" tick, non-blocking invite code, in-app browser for links. `deviceId` as UUIDv7 in secure storage, excluded from backups. `signOut` must read the refresh token after any refresh. Act on `onSignedOut`. Pass `request.signal` and add timeouts. Clean pasted phone and code input before `maxLength`. Announce errors on iOS. Tests for the used-code back navigation, late 401 and `signOut`. Don't map every error to "offline". Write the Keychain before the memory cache. Landscape (CL 65) |
| WS4 | Setting any repo variable or bootstrapping GCP | Keep emails, members and the billing account out of workflow-level `env`. Print only the `Plan:` line on public surfaces. WIF: pin `event_name`, `job_workflow_ref` and `repository_id`. Filter plan comments to `github-actions[bot]`. Skip plan jobs for fork PRs. Compose: add fake local values for `JWT_SIGNING_KEY`, `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY` and `OTP_HMAC_KEY` (`compose up` fails on `main` without them). Revisit ADR 0401: public repos on Free have environments, CodeQL and dependency review. gitleaks flags the 10 `DB_PASSWORD = "db-password"` secret-name mappings in `envs/*/main.tf` (false positives): allowlist them so CI's scan passes. Turbo's test cache doesn't see whether a sibling `paisaroll-business` folder exists, so after a workbook change run `export.py --check` (uncached) |
| WS5 | Next image build | Pin `python:3.13-slim` and `uv` by digest via `mirror.gcr.io`; fix the 12 HIGH Trivy findings |
| Orchestrator | Contracts and schema pass 2 | WS2's contract and schema requests (503 on send, `retryAfterSeconds`/`attemptsLeft`, error codes, `app_config` seed, App Attest columns). The name rule `[A-Za-z ]{2,50}` blocks names like D'Souza and R.K. Sharma. Semgrep's pnpm supply-chain settings. Consent purpose ids in `consents.md` vs the contract |

## Docs landed on `main` (2026-12-06)

Reviewed and committed: `docs/product/*` (PRD, screens, journeys, categories, notifications, events, copy style), `docs/engineering/{architecture,auth-sessions,offline-sync,security,testing,observability}.md`, the runbooks, ADRs 0001–0014, and `docs/infra/{environments,terraform,cicd}.md`. Still being written or reviewed: `docs/engineering/engine-spec.md`, `docs/design/*`, `docs/compliance/*`, `docs/plans/accounts-checklist.md`, `docs/infra/website-setup.md`.

Merge `main`, then:

| WS | Act on |
|---|---|
| WS1 | Add `eating_out` to `data/categories/v1/categories.json` (Lifestyle; move swiggy, zomato, restaurant and similar keywords from Food, per `docs/product/categories.md` §9.1). Apply conflict-log 32–34 and 63 in the engine. `engine-spec.md` follows when it lands |
| WS2 | Read `docs/engineering/auth-sessions.md` and `security.md`. JWT rotation must fit env-var secrets: propose two pinned versions (current and previous), `kid` from config (§4). `sid` is the session `family_id`. Count wrong OTPs per number. Deletion: cancellable for 30 days via sign-in, erased on day 30 (conflict-log 62). Schema gaps (staff `sub`, App Attest key columns) go to contracts/schema pass 2 |
| WS3 | Read `docs/product/*` and the design docs when they land. The sign-up flow in `prd-v1.md` §5.3–5.5 now matches what you built (consents and invite code on the second verify, name via `PATCH /me`, `/r/{code}`). The "I'm 18 or older" tick has no contract field yet (pass 2) |
| WS4 | Read `docs/infra/*` and the runbooks. Add Terraform schedules for `notifications-dispatch` (every 5 min) and `nudges` (every 15 min, replacing 21:00). Move the Cloud SQL instance name into a per-environment variable so `database-restore.md` §5 can cut over to a clone. Choose Dependabot or self-hosted Renovate (no third-party GitHub app without the owner's OK). Add an in-VPC smoke-test job |
| WS5 | The parser contract's `Category` now includes `eating_out` (`packages/contracts/src/common.ts`). Map restaurant and delivery merchants to it |

## Docs landed on `main` (2026-12-07)

Reviewed and committed: `docs/engineering/engine-spec.md`, `docs/design/*`, `docs/compliance/*`, `docs/plans/accounts-checklist.md`, `docs/infra/{costs,website-setup}.md`. Merge `main`, then:

| WS | Act on |
|---|---|
| WS1 | Read `engine-spec.md` §11–§13 and §20. Count "No spend today" days in `salaryCreditDue` (D-24, CL 33). Drop `balance_below_goal` once CL 40 is signed off (D-23). Use U+2212 for the minus sign (D-1, copy-style §8). The spec's readings in D-5 to D-8 and D-10 are change requests; keep the site's behaviour until the owner decides (CL 31) |
| WS2 | Server streak: close the last 3 IST days again on every push and in the 01:00 job, returning a freeze for a late entry within 48 hours (`engine-spec.md` §12.2 rule 3; vectors S-9, S-10). Accept `marketing` in `VerifyOtpRequest.consents` (conflict-log 64) |
| WS3 | Remove the `"orientation": "portrait"` lock and check every screen in landscape (conflict-log 65). Change the marketing tick copy to "Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time." (`consents.md` §4.6, Proposed; drop "money tips"). Read `docs/design/*`: OTP stays `TextField variant="code"`; the success haptic is for the reveal and level-up only (conflict-log 66); the ShareCard shows identity and milestone only (conflict-log 67). The tonal IconButton needs a dark pressed alias (`contract-change`) |
| WS4 | `docs/infra/costs.md` uses Tier 1 request-based Cloud Run prices; staging lands at about US$110–120 against the ₹10,000 budget. No promotional SMS templates until `regulatory-boundaries.md` §8 is done |

## Cross-session rulings

| Date | Ruling |
|---|---|
| 2026-12-05 | Every service answers `GET /health`, never `/healthz`. Cloud Run reserves some paths ending in "z" |
| 2026-12-06 | WS4's environment contract (`infra/terraform/envs/staging/main.tf`) is the API's starting contract; WS2 confirms it |
| 2026-12-06 | OSV findings in development-only build tools (`minimatch` 10.2.6 via `@expo/fingerprint` 0.22.0, the latest; esbuild 0.18.20 via `drizzle-kit`) are accepted for 90 days, with the reason recorded in the scanner config. No fixed version exists in their dependency ranges, and neither reaches an app or image |
| 2026-12-06 | GitHub stays on the Free plan for now (owner): CI checks plus orchestrator review guard `main`; Semgrep's free scanner replaces CodeQL and gitleaks scans for secrets. Revisit before public launch |
| 2026-12-06 | Eating out and food delivery get their own category, `eating_out` ("Eating out"), in the Lifestyle bucket; Food keeps groceries, milk and tiffin in Daily needs. D4 now has 11 categories (owner; conflict-log 61). The contract has it (`eeee641`) |
| 2026-12-06 | Account deletion is a cancellable 30-day wait: switched off and signed out at once; signing in within 30 days offers "Keep my account"; everything is erased on day 30, and only then can the number open a new account (owner; conflict-log 62) |
| 2026-12-06 | An entry dated in the cycle that just closed is accepted for 7 days after the close, whether made offline or typed later; that cycle's plan vs actual updates, its money type and grade stay locked (owner; conflict-log 63) |
| 2026-12-06 | `nudges` runs every 15 minutes (user-chosen reminder times) and `notifications-dispatch` every 5 minutes (conflict-log 60) |
| 2026-12-07 | The optional marketing tick at sign-up stays; nothing promotional is sent until DLT promotional templates, preference scrubbing and a legal check are done (owner; conflict-log 64) |
| 2026-12-07 | The app supports portrait and landscape (WCAG 2.2 AA 1.3.4) (owner; conflict-log 65) |
| 2026-12-07 | The success haptic is for the quiz reveal and a level-up only (owner; conflict-log 66) |
| 2026-12-07 | The share card shows the identity, tagline and next milestone only, never the money type or badges (owner; conflict-log 67) |

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not created yet. Checklist: `accounts-checklist.md` (being written) |
| 3D/Rive art | Business (D15) | To commission. Brief: `docs/design/art-direction.md` (being written) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 to confirm the templates |
| Legal and financial-professional validation | Business | Release gate. Includes Q8 and Q9 |
| Where paisaroll.com's DNS is hosted (Q7) | Owner | Unknown. Needed by WS4 |
| Admin sign-in mode (Q12) and infra values (Q11) | Owner | Proposals ready |
