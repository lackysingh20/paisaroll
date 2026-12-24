# PaisaRoll

PaisaRoll is a money-habits coach for salaried Indians; its earlier name was Shugyo. Website: [paisaroll.com](https://paisaroll.com).

- A five-step quiz turns a monthly salary into a plan and a money identity.
- Daily tracking, goals, streaks and coins turn that plan into a habit.

This monorepo holds:
- the Android + iOS app
- the API and scheduled jobs
- the bank-statement parser
- the internal admin console
- the infrastructure as code
- every product, design, engineering and compliance doc

> **Status:** the V1 app, api, parser and admin console are built and being tested. Nothing is deployed yet.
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

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24 LTS (`.nvmrc`) | Node 26 works locally; CI and containers use 24 |
| pnpm | 12 | `npm install -g pnpm@12`. In this repo it switches itself to the version in `package.json` |
| Python | ≥ 3.13 | Statement parser. Its container runs 3.13 |
| uv | latest | Python environments and dependencies |
| Docker | Desktop or Engine, running, with Compose | The api's integration tests, the local Compose stack and `infra/scripts/check.sh` |
| JDK 17 and the Android SDK, or Xcode | | Only to build the app for an emulator or simulator ([`apps/mobile/README.md`](apps/mobile/README.md)) |
| Expo / EAS CLI | via `npx` | Mobile development and builds |
| Terraform, tflint | None needed | `infra/scripts/check.sh` runs pinned Docker images. Apply runs only in CI |
| gcloud | latest | Once the GCP account exists |

## Quick start

```bash
pnpm install
```

With Docker running (the api's tests start a Postgres):

```bash
pnpm lint && pnpm typecheck && pnpm test
```

### The local stack

Builds and starts Postgres, the api, admin-api, admin-web and the parser, and applies the migrations:

```bash
docker compose -f infra/docker/compose.yml up -d --build --wait
```

| Service | Address |
|---|---|
| api | `http://localhost:8080` (try `/health`) |
| admin-api | `http://localhost:8081`. Every `/admin/*` call answers 401: there is no Google sign-in locally |
| admin-web | `http://localhost:8082` |
| statement-parser | `http://localhost:8083` |
| Postgres | `localhost:54320` |

To sign in to the app, use `+91 90000 00001`, `…002` or `…003` with the code `246810`. No SMS is sent. To stop the stack (add `-v` to drop the database too):

```bash
docker compose -f infra/docker/compose.yml down
```

### The app

The app needs a development build, not Expo Go. Build it once, as [`apps/mobile/README.md`](apps/mobile/README.md) describes, then start Metro:

```bash
EXPO_PUBLIC_API_URL=http://localhost:8080 pnpm dev:mobile
```

On the Android emulator the address is `http://10.0.2.2:8080`. While the local stack is up, admin-api holds Metro's usual port (8081), so Metro uses another one.

### The api with live reload

`pnpm dev:api` reads its settings from the environment and stops at once without them, naming what is missing. To run it on the stack's database, in place of the stack's api:

```bash
docker compose -f infra/docker/compose.yml stop api
```

```bash
APP_ENV=local DB_HOST=localhost DB_PORT=54320 DB_NAME=paisaroll DB_USER=paisaroll \
  DB_PASSWORD=local-only DB_SSL=disable \
  JWT_SIGNING_KEY=local-only-not-a-secret-jwt-signing-00000000000000000000000000000 \
  PHONE_HMAC_KEY=local-only-not-a-secret-phone-hmac-000000000000000000000000000000 \
  PHONE_ENCRYPTION_KEY=local-only-not-a-secret-phone-encryption-0000000000000000000000000 \
  OTP_HMAC_KEY=local-only-not-a-secret-otp-hmac-00000000000000000000000000000000 \
  OTP_TEST_NUMBERS=+919000000001,+919000000002,+919000000003 OTP_TEST_CODE=246810 \
  STATEMENT_PARSER_URL=http://localhost:8083 pnpm dev:api
```

These are the throwaway values in `infra/docker/compose.yml`. Every setting is described in [`docs/infra/environments.md`](docs/infra/environments.md).

## Commands

| Command | What it does |
|---|---|
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | All workspaces through Turborepo. `test` needs Docker |
| `pnpm turbo run test --filter=@paisaroll/engine` | One package |
| `pnpm format` / `pnpm format:check` | Prettier write / check (CI runs the check) |
| `pnpm openapi` | Regenerate `packages/contracts/openapi/openapi.json` |
| `pnpm db:generate` | Generate a Drizzle migration from `packages/db` |
| `pnpm dev:api` | The api on port 8080. Needs settings: see [the quick start](#the-api-with-live-reload) |
| `pnpm dev:admin` | The admin console on port 5173. Sends `/admin` calls to the stack's admin-api |
| `pnpm dev:mobile` | Metro, for the app's development build |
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
| `ci.yml` | PRs, pushes to `main` | Lint, types, tests, sweeps, parser tests, image builds and security scans |
| `infra.yml` | Changes under `infra/`, manual runs | Terraform checks, plan, then apply |
| `deploy-services.yml` | Merges to `main`, manual runs | Builds, migrates and deploys to staging. Prod is a manual run |
| `mobile.yml` | Merges to `main` that touch the app, `mobile-v*` tags, manual runs | EAS Build, Submit and over-the-air Update |
| `security.yml` | Weekly, PRs that change a lockfile | Known vulnerabilities in the lockfiles; Terraform drift check |
| `e2e-nightly.yml`, `e2e-nightly-ios.yml` | Every night, by hand | The Maestro flows on an Android emulator and an iOS simulator |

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
