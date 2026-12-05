# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`, on its branch until merged.

_Last updated: 2026-12-05 23:30 IST_

## Workstreams

| WS | Name | Wave | State | Branch | Notes |
|---|---|---|---|---|---|
| 0 | Phase 0 foundation (orchestrator) | 0 | In progress | `main` | Root toolchain and mobile template landed. Still to do: API and admin scaffold, contracts v0, DB schema v0, guardrails, GitHub repo |
| 1 | Engine | 1 | M1 + M2 merged; M3 next | `ws1/engine` | 208 tests, 100% branch coverage on allocation, score and identity. Parity with paisaroll.com. Rules awaiting sign-off: Q8, Q9 |
| 2 | Backend platform | 1 | Waiting | — | Needs contracts v0, DB schema v0 and the API scaffold |
| 3 | Mobile foundation + design system | 1 | Ready to start | `ws3/mobile-foundation` | M1 (shell, tokens, theming, components) can start now. M2 after contracts v0 |
| 4 | Infra & CI/CD | 1 | M1 merged; M3 partly started | `ws4/infra` | Terraform statically clean (checkov 85/0). Next: `infra.yml` and `security.yml`, then Dockerfiles, Compose and CI after the scaffold lands |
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

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not created yet. Checklist: `accounts-checklist.md` (being written) |
| 3D/Rive art | Business (D15) | To commission. Brief: `docs/design/art-direction.md` (being written) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 to confirm the templates |
| Legal and financial-professional validation | Business | Release gate. Includes Q8 and Q9 |
| Where paisaroll.com's DNS is hosted (Q7) | Owner | Unknown. Needed by WS4 |
| Admin sign-in mode (Q12) and infra values (Q11) | Owner | Proposals ready |
