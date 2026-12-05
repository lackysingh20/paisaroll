# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`.

_Last updated: 2026-12-05_

## Workstreams

| WS | Name | Wave | State | Branch | Notes |
|---|---|---|---|---|---|
| 0 | Phase 0 foundation (orchestrator) | 0 | In progress | `main` | Docs, scaffold, contracts, schema, tokens, guardrails, GitHub repo |
| 1 | Engine | 1 | Ready to start | `ws1/engine` | Owns its own package, so it can start before Phase 0 ends |
| 2 | Backend platform | 1 | Waiting | — | Needs contracts v0, DB schema v0 and the API scaffold |
| 3 | Mobile foundation + design system | 1 | Waiting | — | Needs the mobile shell, design tokens v0 and contracts v0 |
| 4 | Infra & CI/CD | 1 | Ready to start | `ws4/infra` | Terraform now. Dockerfiles, Compose and CI after the scaffold lands on `main` |
| 5 | Statement parser | 1 | Ready to start | `ws5/statement-parser` | Independent Python service |
| 6 | Backend domain | 2 | Waiting | — | Needs WS1 M2 and WS2 core |
| 7 | Mobile: onboarding → Home | 2 | Waiting | — | Needs WS3 and WS1 |
| 8 | Mobile: Spends, Goals, Insights, Rewards, You | 2 | Waiting | — | Needs WS3 and contracts |
| 9 | QA, performance & release | 3 | Waiting | — | Needs waves 1–2 |
| 10 | Admin console | 2 | Waiting | — | Needs WS2 core and contracts |

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not created yet. Checklist: `accounts-checklist.md` (being written) |
| 3D/Rive art | Business (D15) | To commission. Brief: `docs/design/art-direction.md` (being written) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 for real templates |
| Legal and financial-professional validation | Business | Release gate |
| Where paisaroll.com's DNS is hosted | Owner | Unknown. Needed by WS4 |
