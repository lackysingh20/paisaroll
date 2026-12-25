# Architecture decision records (ADRs)

An ADR records one decision: why it was needed, what we chose, what follows from it, and what we turned down. The master plan's decisions (C1–C9, D1–D20) are settled and are not reopened here; ADRs 0001–0014 write down the engineering choices behind plan §6–§7 so later sessions can see the reasoning.

## Numbering

Parallel sessions must never pick the same number, so each owner has a range:

| Range | Owner |
|---|---|
| 0001–0099 | Orchestrator |
| N×100 to N×100+99 | Workstream N |

| WS | Range | WS | Range |
|---|---|---|---|
| WS1 Engine | 0100–0199 | WS6 Backend domain | 0600–0699 |
| WS2 Backend platform | 0200–0299 | WS7 Mobile: onboarding → Home | 0700–0799 |
| WS3 Mobile foundation | 0300–0399 | WS8 Mobile: Spends … You | 0800–0899 |
| WS4 Infra & CI/CD | 0400–0499 | WS9 QA, performance & release | 0900–0999 |
| WS5 Statement parser | 0500–0599 | WS10 Admin console | 1000–1099 |

Rules:

- Take the next free number in **your own** range. File name: `NNNN-short-title.md`.
- Numbers are never reused. A replaced ADR stays, marked `Superseded by NNNN`.
- Add your ADR to the index below in the same PR.
- A decision that changes a shared package (`packages/contracts`, `packages/db`, `packages/design-tokens`) or a root config goes through a `contract-change` issue first (CLAUDE.md §8).

## Index

| ADR | Title | Status | Owner |
|---|---|---|---|
| [0001](0001-monorepo-pnpm-turborepo.md) | Monorepo with pnpm and Turborepo | Accepted — 2026-12-05 | Orchestrator |
| [0002](0002-expo-react-native.md) | Expo and React Native for Android and iOS | Accepted — 2026-12-05 | Orchestrator |
| [0003](0003-hono-zod-openapi-contracts.md) | Hono with zod-openapi contracts | Accepted — 2026-12-05 | Orchestrator |
| [0004](0004-postgres-drizzle.md) | Cloud SQL Postgres 17 with Drizzle | Accepted — 2026-12-05 | Orchestrator |
| [0005](0005-gcp-cloud-run-terraform-docker.md) | GCP Cloud Run, Docker and Terraform | Accepted — 2026-12-05 | Orchestrator |
| [0006](0006-jobs-scheduler-and-cloud-tasks.md) | Cloud Scheduler, Cloud Run Jobs and Cloud Tasks | Accepted — 2026-12-05 | Orchestrator |
| [0007](0007-no-redis-at-launch.md) | No Redis at launch | Accepted — 2026-12-05 | Orchestrator |
| [0008](0008-offline-outbox-sync.md) | Custom offline outbox sync | Accepted — 2026-12-05 | Orchestrator |
| [0009](0009-rules-only-parsing.md) | Rules-only parsing | Accepted — 2026-12-05 | Orchestrator |
| [0010](0010-expo-push-service.md) | Expo Push Service | Accepted — 2026-12-05 | Orchestrator |
| [0011](0011-posthog-analytics-own-flags.md) | PostHog analytics, our own flags and config | Accepted — 2026-12-05 | Orchestrator |
| [0012](0012-revenuecat-store-billing.md) | RevenueCat on store billing, flag off | Accepted — 2026-12-05 | Orchestrator |
| [0013](0013-admin-behind-iap.md) | Admin console behind IAP | Accepted — 2026-12-05 | Orchestrator |
| [0014](0014-runtime-versions.md) | Runtime versions: Node 24 LTS, Python 3.13 | Accepted — 2026-12-05 | Orchestrator |
| [0020](0020-scaffold-dependencies.md) | Scaffold dependencies for contracts, database, API and admin | Accepted | Orchestrator |
| [0021](0021-pnpm-supply-chain-settings.md) | pnpm supply-chain settings | Accepted | Orchestrator |
| [0100](0100-xlsx-export-openpyxl.md) | Export the benchmark workbook with Python and openpyxl via uv | Accepted (owner), 2026-12-05 | WS1 |
| [0101](0101-engine-dev-tooling.md) | Engine test and lint tooling | Accepted | WS1 |
| [0200](0200-sign-in-sessions-and-keys.md) | Sign-in, sessions and key handling in the api | Accepted (owner decisions 1–4, 2026-12-06); the rest are WS2 decisions awaiting orchestrator review | WS2 |
| [0201](0201-database-tls-and-key-pinning.md) | Database TLS verification and pinned phone keys | Proposed (WS2), 2026-12-10 | WS2 |
| [0202](0202-data-export-storage-and-links.md) | Data export storage and download links | Proposed (WS2), 2026-12-14; format and transport per the owner's Q2 ruling of 2026-12-10 | WS2 |
| [0203](../../decisions/0203-server-side-error-reporting.md) | PROPOSED: server-side error reporting | Proposed, 2026-12-25 | WS2 |
| [0300](0300-mobile-i18n-i18next.md) | Mobile i18n with i18next | Accepted (owner), 2026-12-05 | WS3 |
| [0301](0301-plus-jakarta-sans-font-package.md) | Plus Jakarta Sans from @expo-google-fonts, embedded at build time | Accepted (owner), 2026-12-05 | WS3 |
| [0302](0302-mobile-test-and-lint-tooling.md) | Mobile and UI test, lint and haptics tooling | Accepted | WS3 |
| [0303](0303-mobile-api-client-and-device-storage.md) | Mobile API client, token storage and device id | Accepted | WS3 |
| [0304](0304-sign-in-native-modules.md) | Sign-in native pieces: local SMS Retriever module, expo-screen-capture, expo-application | Accepted (owner chose the local module), 2026-12-06 | WS3 |
| [0305](0305-in-app-browser-expo-web-browser.md) | In-app browser for legal documents: expo-web-browser | Accepted | WS3 |
| [0306](0306-local-database-expo-sqlite-sqlcipher-drizzle.md) | Local database: expo-sqlite with SQLCipher, and Drizzle | Accepted | WS3 |
| [0307](0307-connection-events-expo-network.md) | Connection events: expo-network | Accepted | WS3 |
| [0308](0308-crash-reporting-sentry-react-native.md) | Crash reporting: @sentry/react-native | Accepted | WS3 |
| [0309](0309-product-analytics-posthog-react-native.md) | Product analytics SDK: posthog-react-native | Accepted | WS3 |
| [0310](0310-storybook-react-native.md) | Storybook for React Native for the on-device component catalogue (gate G1) | Accepted — 2026-12-20 | WS3 |
| [0311](0311-material-symbols-rounded-icon-fonts.md) | Icons from two small Material Symbols Rounded fonts, embedded at build time | Accepted (owner), 2026-12-22 | WS3 |
| [0312](0312-react-native-svg.md) | Art drawn in code: react-native-svg | Accepted (owner, conflict-log 97) | WS3 |
| [0313](0313-lottie-react-native.md) | Short vector animations: lottie-react-native | Accepted (owner, conflict-log 97) | WS3 |
| [0314](0314-certificate-pinning-native-config.md) | Certificate pinning with native configuration, no library | Accepted, 2026-12-24 (conflict-log 107) | WS3 |
| [0315](0315-root-warning-signal.md) | Where the root warning's signal comes from | Proposed | WS3 |
| [0316](0316-device-attestation-in-the-app.md) | Device attestation in the app (Play Integrity and App Attest) | Proposed (design note, conflict-log 107 C13) | WS3 |
| [0317](0317-tab-icons-without-expo-symbols.md) | Android tab icons as four small images, so expo-symbols can go | Proposed (the case only) | WS3 |
| [0400](0400-terraform-toolchain.md) | Terraform toolchain, pins and accepted check exceptions | Accepted (WS4), 2026-12-05 | WS4 |
| [0401](0401-github-actions-conventions.md) | GitHub Actions conventions and CI tools | Accepted (WS4), 2026-12-05; revised 2026-12-14 for the public repo (owner) | WS4 |
| [0402](0402-container-images.md) | Container images and the local stack | Accepted (WS4), 2026-12-06 | WS4 |
| [0403](0403-ci-security-scanners.md) | CI security scanners on GitHub Free | Accepted (WS4), 2026-12-06; amended 2026-12-14 (public repo) | WS4 |
| [0500](0500-python-multipart.md) | python-multipart for the statement parser | Accepted (WS5), 2026-12-05 | WS5 |
| [0501](0501-reportlab-test-fixtures.md) | reportlab for synthetic statement fixtures (dev only) | Accepted (WS5), 2026-12-05 | WS5 |
| [0502](0502-ruff-and-mypy-for-the-parser.md) | ruff and mypy for the statement parser (dev only) | Proposed (WS5), 2026-12-26 | WS5 |
| [0800](0800-document-picker.md) | Statement upload: expo-document-picker and expo-file-system | Accepted (owner), 2026-12-15 | WS8 |
| [0801](0801-expo-clipboard.md) | Copy code: expo-clipboard | Proposed, 2026-12-20 | WS8 |
| [0802](0802-bundled-licence-list.md) | Open-source licences: a list made from the build's source maps | Proposed, 2026-12-20 | WS8 |
| [0803](0803-voice-speech-recognition.md) | Speech recognition for the voice mic | Proposed (design note, conflict-log 107 C14) | WS8 |
| [0900](0900-maestro-e2e.md) | Maestro for end-to-end flows, nightly on GitHub-hosted runners | Accepted, 2026-12-16 | WS9 |
| [0901](0901-k6-load-tests.md) | k6 for load tests, run as a standalone tool | Accepted, 2026-12-16 | WS9 |
| [0902](0902-admin-browser-tests.md) | PROPOSED: browser end-to-end tests for the admin console | Proposed, 2026-12-26 | WS9 |
| [1000](1000-admin-api-auth-and-audit.md) | admin-api sign-in, roles and audit | Proposed (WS10), 2026-12-10; awaiting orchestrator review | WS10 |
| [1001](1001-admin-spa.md) | Admin console SPA | Proposed (WS10), 2026-12-11; awaiting orchestrator review | WS10 |

## Proposed, with the code already on `main`

Their status is still Proposed, so each waits for a yes. Checked 2026-12-25 at `main` `3a257cbb`.

| ADR | What waits | Who |
|---|---|---|
| [0801](0801-expo-clipboard.md) | Sign-off for the `expo-clipboard` dependency. The owner agreed to building it on 2026-12-20 | Owner |
| [0802](0802-bundled-licence-list.md) | Sign-off for how the licence list is made | Owner |
| [0201](0201-database-tls-and-key-pinning.md), [0202](0202-data-export-storage-and-links.md) | Review | Orchestrator |
| [1000](1000-admin-api-auth-and-audit.md), [1001](1001-admin-spa.md) | Review, and the owner's answers on the values marked PROPOSED | Orchestrator, owner |

The other Proposed ones (0315, 0316, 0502, 0803, 0902) have nothing installed yet.

## Dependencies without an ADR

_Checked 2026-12-26 against the history of every `package.json` and the parser's `pyproject.toml`: 88 npm packages have been added, and 84 are still in use._ Most are named in an ADR. The rest came in with the first scaffolds (2026-12-05 to 2026-12-11):

| Packages | Where | What covers them |
|---|---|---|
| `expo-constants`, `expo-image`, `expo-linking`, `expo-splash-screen`, `expo-status-bar`, `expo-system-ui`, `react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-screens`, `react-native-worklets` | mobile, ui | **No ADR names them.** They came with the Expo SDK 58 app template ([0002](0002-expo-react-native.md) chooses the SDK) |
| `prettier` | root | **No ADR.** `CLAUDE.md` §10 has its command |
| `fastapi`, `uvicorn`, `httpx`, `pytest` | statement parser | **No ADR chooses them.** [0003](0003-hono-zod-openapi-contracts.md) and [0500](0500-python-multipart.md) take FastAPI as given |
| `react-native`, `react-native-reanimated` | mobile, ui | [0002](0002-expo-react-native.md), by product name |
| `@tanstack/react-query`, `@tanstack/react-router` | admin | Master plan §6; [1001](1001-admin-spa.md), by product name |
| `typescript`, `eslint`, `@eslint/js`, `globals`, `vitest` | everywhere | [0101](0101-engine-dev-tooling.md), by product name, for the engine |
| `jest`, `@testing-library/react-native`, `@types/jest` | mobile, ui | [0302](0302-mobile-test-and-lint-tooling.md), by product name |
| `@types/react`, `@types/react-dom` | mobile, ui, admin | Types for React ([0020](0020-scaffold-dependencies.md)) |

Four have since been removed: `@expo/ui`, `expo-glass-effect` and `react-native-web` (from the template, no ADR), and `expo-device`. `expo-clipboard` is in the app while its ADR ([0801](0801-expo-clipboard.md)) is still Proposed, "needs sign-off".

## Template

```markdown
# ADR NNNN: <decision in a few words>

- **Status:** Proposed | Accepted — YYYY-MM-DD | Superseded by NNNN
- **Date:** YYYY-MM-DD
- **Owner:** Orchestrator | WS<n>

## Context
What problem or force makes a decision necessary. Facts with sources.

## Decision
What we chose, specifically enough to check in code or config.

## Consequences
What becomes easier, what becomes harder, what we must now do.

## Alternatives considered
Each option and why it lost.

## Sources
Plan sections, research, docs, URLs.
```

## One-line dependency ADRs

CLAUDE.md §7: no new dependency without a one-line ADR. A short form is enough:

```markdown
# ADR NNNN: <package> for <purpose>

- **Status:** Accepted — YYYY-MM-DD
- **Owner:** WS<n>

**Decision.** Add `<package>` <version> (<licence>) as a <runtime | dev> dependency of `<path>` to <purpose>. **Why not something else:** <one line>.
```
