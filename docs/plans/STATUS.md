# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`, on its branch until merged.

_Last updated: 2026-12-06 10:15 IST_

## Workstreams

| WS | Name | Wave | State | Branch | Notes |
|---|---|---|---|---|---|
| 0 | Phase 0 foundation (orchestrator) | 0 | In progress | `main` | Landed 2026-12-06: contracts v0 (app + admin + parser mirror), DB schema v0 (14 platform tables, migration `0000_platform`), API and admin scaffold. Still to do: domain contracts and tables (pass 2), docs review, guardrails, GitHub repo |
| 1 | Engine | 1 | M3 in progress (unblocked part done, reviewed 2026-12-06) | `ws1/engine` | 285 tests, 99.64% branch coverage. Owner answered no-spend day, first grade and WS1-14 (conflict log 32–34). Re-basing table R1–R12 approved to build as PROPOSED config |
| 2 | Backend platform | 1 | Ready to start | `ws2/backend-platform` | Brief: `workstreams/WS-2.md` |
| 3 | Mobile foundation + design system | 1 | M1 in progress | `ws3/mobile-foundation` | M2 (API client, auth screens) can start: contracts v0 is on `main` |
| 4 | Infra & CI/CD | 1 | M3 partial (reviewed 2026-12-06) | `ws4/infra` | `infra.yml` and `security.yml` written and checked. M2 (Dockerfiles, Compose) and `ci.yml` can start: the scaffold is on `main` |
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

## Cross-session rulings

| Date | Ruling |
|---|---|
| 2026-12-05 | Every service answers `GET /health`, never `/healthz`. Cloud Run reserves some paths ending in "z" |
| 2026-12-06 | WS4's environment contract (`infra/terraform/envs/staging/main.tf`) is the API's starting contract; WS2 confirms it |
| 2026-12-06 | OSV findings in development-only build tools (`minimatch` 10.2.6 via `@expo/fingerprint` 0.22.0, the latest; esbuild 0.18.20 via `drizzle-kit`) are accepted for 90 days, with the reason recorded in the scanner config. No fixed version exists in their dependency ranges, and neither reaches an app or image |
| 2026-12-06 | GitHub stays on the Free plan for now (owner): CI checks plus orchestrator review guard `main`; Semgrep's free scanner replaces CodeQL and gitleaks scans for secrets. Revisit before public launch |

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not created yet. Checklist: `accounts-checklist.md` (being written) |
| 3D/Rive art | Business (D15) | To commission. Brief: `docs/design/art-direction.md` (being written) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 to confirm the templates |
| Legal and financial-professional validation | Business | Release gate. Includes Q8 and Q9 |
| Where paisaroll.com's DNS is hosted (Q7) | Owner | Unknown. Needed by WS4 |
| Admin sign-in mode (Q12) and infra values (Q11) | Owner | Proposals ready |
