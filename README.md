# PaisaRoll

PaisaRoll is a money-habits coach for salaried Indians; its earlier name was Shugyo. Website: [paisaroll.com](https://paisaroll.com).

- A five-step quiz turns a monthly salary into a plan and a money identity.
- Daily tracking, goals, streaks and coins turn that plan into a habit.

This private monorepo holds:
- the Android + iOS app
- the API and scheduled jobs
- the bank-statement parser
- the internal admin console
- the infrastructure as code
- every product, design, engineering and compliance doc

> **Status:** Phase 0 (foundation) is in progress.
> - Source of truth: [`docs/plans/master-plan.md`](docs/plans/master-plan.md)
> - Progress: [`docs/plans/STATUS.md`](docs/plans/STATUS.md)
> - Rules for everyone working here: [`CLAUDE.md`](CLAUDE.md)

## What V1 does

| Area | In V1 |
|---|---|
| Assessment | 5-step quiz (skippable) → identity + ladder → monthly plan → what you might be missing → top-3 next steps → next milestone |
| Account | Phone OTP (SMS, with WhatsApp fallback), consents, one active device |
| Tracker | ₹ a day and left until salary. Manual and voice/text add (English + Hinglish, rules only). Bank-statement PDF upload. Bill and EMI reminders. Offline add with sync |
| Goals | Emergency fund and custom goals, deposits, milestones |
| Habits & rewards | Strict daily streak with a coin-bought freeze. Coins, badges, Wrap themes, referrals |
| Insights | Plan vs actual, money type, report grade, day-by-day heatmap, weekly check-in, monthly read |
| You | Profile, plan inputs, reminders, privacy and consents, data export and account deletion, help (WhatsApp, call, FAQ) |
| Admin (internal) | Support lookup, sessions, privacy request queue, coin adjustments, referral review, config and content, audit log |

Not in V1:
- Partner products (loans, credit score, cards)
- Paid Plus subscription switched on
- Hindi UI
- AI parsing
- Account Aggregator

See master plan §3.

Product rules hold everywhere: users never see a score, money is integer paise, unknown is never zero, the language is plain and kind, and no dark patterns. See `CLAUDE.md` §6.

## Architecture

```
Android / iOS app (Expo · React Native · TypeScript)
  • @paisaroll/engine runs on device (quiz, plan, text parser work offline)
  • Encrypted SQLite outbox · MMKV prefs · Keychain/Keystore tokens
        │ HTTPS
        ▼
api.paisaroll.com ── Load Balancer + Cloud Armor
        ├──▶ Cloud Run "api" (Hono) ──▶ Cloud SQL Postgres 17 (HA, private IP, PITR)
        │        ├──▶ Cloud Tasks ──▶ Cloud Run "worker"
        │        ├──▶ Cloud Run "statement-parser" (Python, internal, in-memory)
        │        └──▶ Secret Manager
admin.paisaroll.com ── Load Balancer + IAP (Google sign-in, allow-list)
        ├──▶ Cloud Run "admin-web" (static SPA)
        └──▶ Cloud Run "admin-api" (same image as api)
Cloud Scheduler ──▶ Cloud Run Jobs (salary credit, cycle close, coins, reminders, nudges, exports)
External: MSG91 SMS OTP · WhatsApp Business · Expo Push (FCM/APNs) · RevenueCat (off)
          · Sentry · PostHog (EU) · Play Integrity / App Attest
```

GCP Mumbai (`asia-south1`), with backups in Delhi (`asia-south2`). Everything ships as Docker images and every resource is Terraform. Details are in master plan §6–7.

## Repository map

```
apps/
  mobile/            Expo app (Android + iOS)
  api/               Hono API, admin API, worker and jobs (one image)
  admin/             Internal admin console (Vite + React)
  statement-parser/  Python service that reads statement PDFs in memory
packages/
  engine/            Pure financial logic shared by the app and the API
  contracts/         zod schemas → OpenAPI 3.1 + typed client
  db/                Drizzle schema, migrations, seeds
  design-tokens/     Light and dark tokens with contrast tests
  ui/                React Native components
data/                Benchmarks and the category dictionary, from the business workbook
infra/               Terraform (GCP) and Docker Compose
docs/                Business, product, design, engineering, infra, compliance, plans
```

Some of these folders arrive during Phase 0 and Wave 1.

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24 LTS (`.nvmrc`) | Node 26 works locally; CI and containers use 24 |
| pnpm | 12 | `npm install -g pnpm@12` |
| Python | ≥ 3.13 | Statement parser. Its container runs 3.13 |
| uv | latest | Python environments and dependencies |
| Docker | Desktop or Engine | Images and the local Compose stack |
| Expo / EAS CLI | via `npx` | Mobile development and builds |
| Terraform, tflint | 1.x | Infra checks. Apply runs only in CI |
| gcloud | latest | Once the GCP account exists |

## Quick start

```bash
pnpm install
```

```bash
pnpm lint && pnpm typecheck && pnpm test
```

```bash
pnpm dev:mobile
```

The local stack (Postgres, api, admin, parser) arrives with WS4. Start it with:

```bash
docker compose -f infra/docker/compose.yml up
```

## Commands

| Command | What it does |
|---|---|
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | All workspaces through Turborepo |
| `pnpm turbo run test --filter=@paisaroll/engine` | One package |
| `pnpm format` / `pnpm format:check` | Prettier write / check (CI runs the check) |
| `pnpm openapi` | Regenerate `packages/contracts/openapi/openapi.json` |
| `pnpm db:generate` | Generate a Drizzle migration from `packages/db` |
| `pnpm dev:api` / `pnpm dev:admin` / `pnpm dev:mobile` | Local dev servers |
| `cd apps/statement-parser && uv run pytest` | Parser tests |

## Environments

| Environment | Where | Mobile build profile |
|---|---|---|
| local | Docker Compose | `development` |
| staging | Its own GCP project, asia-south1 | `preview` (points at the staging API) |
| prod | Its own GCP project, asia-south1 | `production` |

Images are built once and promoted from staging to prod. Terraform applies only from CI.

## CI/CD

GitHub Actions workflows:

| Workflow | Runs on | What it does |
|---|---|---|
| `ci.yml` | PRs | Lint, types, tests, parser tests, OpenAPI diff, image builds and security scans |
| `infra.yml` | Changes under `infra/` | Terraform checks, plan, then apply |
| `deploy-services.yml` | Merges to `main` | Builds, migrates and deploys to staging, then prod |
| `mobile.yml` | Tags, manual runs, JS-only merges | EAS Build, Submit and over-the-air Update |
| `security.yml` | Weekly | Dependency review and Terraform drift check |

The mobile app is a store binary, built on EAS.

## How the work is organised

- **The orchestrator session** owns the plan, contracts, schema, design tokens and root config. It also reviews every branch.
- **Workstream sessions (WS1–WS10)** each own exclusive paths and work in their own git worktree and branch (`ws<N>/<topic>`).
  - Briefs and the shared protocol: [`docs/plans/workstreams/`](docs/plans/workstreams/)
- **The owner** approves merges and anything outward-facing.

## Docs

Start at [`docs/README.md`](docs/README.md), the index of every doc and when to read it. The business originals are kept byte-for-byte in [`docs/business/source/`](docs/business/source/).

## Roadmap

1. Phase 0: foundation
2. Wave 1: engine, backend platform, mobile foundation, infra, parser
3. Wave 2: backend domain, mobile features, admin
4. Wave 3: QA, performance, release
5. Android closed beta, and iOS TestFlight alongside
6. Phase 2: partner products, Plus, Hindi

There is no fixed launch date; quality comes first.

## Licence

Source-available, not open source. Copyright © 2026 PaisaRoll. All rights reserved. You may read this code; you may not copy, modify, distribute or use it to run a product or service without written permission. See [`LICENSE`](LICENSE) and [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
