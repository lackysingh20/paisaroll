# Testing strategy

> Status: v1 spec, Phase 0 (2026-12-05). Owner: orchestrator; each workstream owns the tests for its paths, WS9 owns `e2e/` and `load/`.
> Sources: plan §6 (Testing row), §7 (`ci.yml`), §10 (workstream "done when"), §11 (verification); research §9; CLAUDE.md §7; WS1 `packages/engine/vitest.config.ts`; WS5 `statement-parser.md`; ADR 0101, 0400, 0401, 0501. Items marked **Proposed** go beyond those sources and need orchestrator sign-off.

---

## 1. Principles

1. **Red, then green.** Logic is written test-first: write the failing test, see it fail, then make it pass (CLAUDE.md §7).
2. **Tests are never weakened to pass.** No deleting, skipping or editing a test to make it green. A test that looks wrong is raised with the orchestrator (CLAUDE.md §7).
3. **Fresh evidence.** "Done" means the exact command and its output, run after the last change (CLAUDE.md §7).
4. **Most tests are fast and pure.** The engine and other pure logic carry the bulk; integration tests use a real Postgres; end-to-end tests cover the journeys in plan §11, not every branch.
5. **Deterministic time.** Code that depends on "now" takes it as an input (engine) or uses an injectable clock (API, app). Tests pin both the instant and the zone (Asia/Kolkata), and include IST midnight and salary-day boundaries.
6. **Synthetic data only** (§6).

## 2. Layers

| Layer | Tools | Lives in | Owner |
|---|---|---|---|
| Engine | Vitest 5 + fast-check 4 | `packages/engine/test` | WS1 |
| API and jobs | Vitest + Testcontainers (Postgres 17) | `apps/api` | WS2, WS6, WS10 |
| Mobile | Jest 30 + jest-expo + React Native Testing Library 14 | `apps/mobile` | WS3, WS7, WS8 |
| End-to-end | Maestro | `e2e/` | WS9 |
| Load | k6 | `load/` | WS9 |
| Statement parser | pytest (run with uv) | `apps/statement-parser/tests` | WS5 |
| Admin SPA | Vitest + Testing Library | `apps/admin` | WS10 |
| Contracts, tokens | Vitest | `packages/contracts`, `packages/design-tokens` | Orchestrator |
| Infrastructure | `infra/scripts/check.sh` | `infra/` | WS4 |

Tool versions come from plan §6 and research §9; WS1 pinned Vitest 5.1.2, `@vitest/coverage-v8` 5.1.2 and fast-check 4.11.0 (ADR 0101).

### 2.1 Engine

`@paisaroll/engine` is pure TypeScript with no I/O: its `src/` compiles without Node or DOM types, so an I/O call is a type error (ADR 0101).

| Suite | What | Source |
|---|---|---|
| Unit | Each module: benchmarks, allocation, Roll, assessment (score, identity, caps), EMI, money, text parser, habits, insights | plan §6 engine table |
| Golden | The 16 xlsx scenarios, BRD §08 cases, identity criteria, bridge rules, D5 attribution and D6 freeze cases, as fixed input → expected output files (`test/golden`) | plan §10 WS1; `engine-spec.md` |
| Boundaries and invariants | Every spec threshold just below, at and just above it (`test/conformance/boundaries.conformance.test.ts`); seeded invariants over whole quiz profiles (`test/invariants.test.ts`); EMI, goal and emergency-fund maths to the paisa; dates and cycles at the calendar's edges | `engine-spec.md` |
| Parity | At least 10 paisaroll.com quiz results reproduced exactly (`test/parity`), including the plan §11 example (The Grinder; Essentials ₹23,500 / Emergency ₹7,500 / Lifestyle ₹5,000 / Roll ₹2,500 / Investing ₹11,500) | plan §10, §11 |
| Property (fast-check) | Amounts never negative; allocations sum exactly to salary; identity caps never exceeded; the Roll never negative; split amounts add up exactly (largest remainder); unknown answers make results provisional, never zero; streak and coin rules idempotent | plan §10 WS1; research §9; product rules 2–4 |
| Text parser | Hinglish and English examples from plan §6 ("Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol") plus a fast-check fuzz that the parser never throws and never returns a non-integer amount | plan §6 |

Failing fast-check seeds are copied into a named regression test before the fix (**Proposed**). WS1's current test count and coverage are in `docs/plans/STATUS.md`.

### 2.2 API

The API suite runs the Hono app in-process against a real Postgres 17 started by Testcontainers, with migrations from `packages/db` applied once per run and each test isolated in its own transaction or schema (**Proposed** isolation method; WS2 chooses).

| Suite | What | Source |
|---|---|---|
| Integration | Every endpoint: happy path, validation errors, domain rules | plan §11 |
| OpenAPI response validation | Every response produced in the suite is validated against `packages/contracts/openapi/openapi.json`. Schemas are strict, so an extra field such as `score` fails | plan §11 |
| No-score leakage | (1) A contracts test walks both OpenAPI documents and fails on any property named like score, weight, threshold, rank or plank, or exactly `level` (`api.md`, in place). (2) `apps/api/test/support/no-score.ts` reads every JSON body the api's integration tests get, from both apps, for the same names, points or paise "to next", a number under a level, tier or rating, "12/20" in words, and any fraction; a run of every file fails if a route in either document never answered 2xx | plan §10 WS6, §11; product rule 1 |
| Authorisation / IDOR matrix | Generated from the OpenAPI document: for every operation, no token → `401`; another user's resource → `404` (**Proposed**, so existence isn't revealed); revoked session → `401`; admin routes without a valid IAP assertion → `401`; wrong staff role → `403`. A new operation without a matrix entry fails the build | plan §8, §11 |
| Auth | OTP limits and lockouts, refresh rotation and reuse detection, one active device, fresh-OTP proofs ([auth-sessions §12](auth-sessions.md#12-tests-this-spec-requires)) | plan §11 |
| Referral fraud | Repeat device, repeat phone, failed attestation | plan §11 |
| Sync | Concurrent pushes, cursor completeness, idempotent replays, conflict rules ([offline-sync §16](offline-sync.md#16-failure-and-fault-injection-test-plan)) | plan §6 |
| Jobs | Each scheduled job run twice for the same IST day gives the same result; runs at 23:59 and 00:00 IST; salary days 29–31 in short months (SH §10.7) | plan §6 ("every handler idempotent") |
| Workers | Cloud Tasks handlers are idempotent on redelivery | plan §6 |
| Webhooks | RevenueCat webhook: bad authorisation rejected; duplicate events harmless | plan §6 |
| Redaction | Captured logs and Sentry events contain no phone number, OTP, token, IAP assertion, note text or amount ([observability §2](observability.md#2-logging)) | plan §8 |

External services are replaced by **test adapters** (OTP, push, attestation, billing) selected by configuration; the API refuses to start with a test adapter when `APP_ENV` is `staging` or `prod` (plan §8 risks; **Proposed** guard, architecture §5).

### 2.3 Mobile

| Suite | What | Source |
|---|---|---|
| Component and screen (RNTL) | Every screen's states: loading, empty, error, offline, pending, rejected; forms with zod validation; accessibility labels and roles | plan §6, §11 |
| Logic (Jest) | Outbox, compaction, backoff, token refresh single-flight, IST date helpers | [offline-sync §16](offline-sync.md#16-failure-and-fault-injection-test-plan) |
| Storybook | Every `packages/ui` component in light and dark (gate G1) | plan §10 WS3 |
| Device checks | Each UI PR shows screenshots from an Android emulator and an iOS simulator, light and dark | CLAUDE.md §7 |
| Accessibility audit | TalkBack and VoiceOver; 200% text | plan §11 |
| Accessibility in code (Jest, on every PR that touches the app) | In `apps/mobile/src/features`, over every screen of screens.md (`testing/every-screen.tsx`): `touch-targets` (48 × 48 dp), `largest-text` (Android 200%, iOS 312%), `still-screens` (Reduce Motion), `contrast` (both themes), `reading-order` and `keyboard` (the busiest screens), `errors-announced` (one test per message). `every-screen.test.tsx` fails when a screen is added to screens.md and not to the list. In `packages/ui/test`: `story-states`, `reduced-motion`, `pairs`. By hand, on the nightlies' screenshots: `e2e/sweeps/contrast.mjs` | [accessibility.md](../design/accessibility.md) §6–§11 |
| Performance | Cold start under 2 s on a mid-range Android; screens under 1 s | SH §18.3; plan §11 |
| Size budget | App under 30 MB, checked in CI. Each PR that touches the app: `apps/mobile` `build` exports both platforms (`expo export`) and `e2e/sweeps/bundle-size.mjs` fails a platform's JS bundle plus assets over 10 MB (**PROPOSED**). `e2e/sweeps/bundle-growth.mjs` fails a platform's JS more than 2% over `apps/mobile/bundle-baseline.json`, which says how to raise it on purpose. The nightly Android run prints the APK's size (one processor type, an emulator build) and fails on nothing. A check of the store build's full size is **planned** | SH §18.3; plan §8 risks |

**Proposed:** no large snapshot tests; assert on what the user sees and can do.

### 2.4 End-to-end (Maestro)

The plan §11 flow runs on an Android emulator and an iOS simulator:

> quiz (slider + amount box) → reveal → OTP (test adapter) → setup → voice/text add → offline add → sync → goal → freeze purchase → monthly read → referral share; plus the skip path.

| Item | Rule |
|---|---|
| Backend | The local Compose stack or staging, with the OTP test adapter accepting a fixed code for listed test numbers only (§6) |
| Selectors | Stable `testID` props, never visible text (copy changes would break tests) (**Proposed**) |
| Offline step | Where Maestro can't switch the network on a platform, a debug-build-only switch in the API client simulates offline (**Proposed**) |
| Where it runs | Nightly on `main` (`e2e-nightly.yml`, `e2e-nightly-ios.yml`; ADR 0900), not on each PR, because simulator runs are slow. The repo is public (master plan C9; conflict log 68), so GitHub-hosted runners, macOS included, cost no Actions minutes. On a release candidate, someone starts both by hand; nothing starts them by itself |

### 2.5 Load (k6)

**Target:** 500 requests per second with p95 under 300 ms (plan §6, §11). The capacity model behind it is in architecture §7.

| Item | Rule |
|---|---|
| Mix (**Proposed**) | Weighted by the plan §6 estimate of 3 sessions × 15 calls a day: `/config`, `/auth/refresh`, `POST /entries` (1–20 events), `GET /entries`, tracker summary, insights, goals, coins |
| Shapes | Steady 500 rps for 15 minutes; a salary-day morning spike; the 21:00 nudge spike |
| Thresholds | `http_req_duration` p95 < 300 ms for successful requests; failed requests < 0.1% (**Proposed**, stricter than the 99.5% SLO). `steady.js` and `reads.js` also hold each route to its own p95, twice what was measured (`load/README.md`) |
| Abuse scenario | OTP send flood from a few IPs against staging with the OTP test adapter: Cloud Armor returns `429` above 30/min per IP and the API limits hold ([auth-sessions §2.5](auth-sessions.md#25-rate-limits-and-lockouts)) |
| Environment | Staging is sized for cost (api max 4 instances, 1 vCPU database; WS4 `envs/staging/env.tf`) and can't take 500 rps. **Proposed:** before launch, a Terraform PR raises staging to prod sizing for the test window and reverts afterwards |
| Edge limits | Cloud Armor allows 1,200 requests a minute per IP (WS4), about 20 per second, so a single load generator would be throttled. **Proposed:** the same PR adds a temporary higher-priority allow rule for the generator's IP |
| Data | About 10,000 synthetic users with a few months of entries, made by a seed script in `load/` (**Proposed**) |

### 2.6 Statement parser

`cd apps/statement-parser && uv run pytest` (WS5; CLAUDE.md §10). 172 tests at merge (`docs/plans/STATUS.md`). Statements are synthetic PDFs generated in the tests with reportlab (ADR 0501), covering the five provisional bank templates, the generic parser, password-protected files, dates, money, categorisation, masking and the HTTP contract (`statement-parser.md`). Real anonymised statements from the business will become fixtures when they arrive (plan §10 external blockers). The api's side of uploads (5 a day, consent tick, apply flow) is tested in the API suite.

### 2.7 Admin console

The SPA uses Vitest with Testing Library for components and route guards. admin-api is tested in the API suite: IAP assertion checks, roles per endpoint, masked responses, reason-logged reveal and the audit log ([auth-sessions §8](auth-sessions.md#8-admin-sign-in-iap)). A browser end-to-end tool for admin would be a new dependency and needs an ADR (CLAUDE.md §7).

### 2.8 Contracts and design tokens

| Check | Source |
|---|---|
| Generated OpenAPI files match the committed ones (contracts test `matches the committed file`) | `api.md` |
| Every `…paise` property is an integer; every route except the listed public ones requires auth | `api.md` |
| **Planned**, not in CI yet: OpenAPI breaking-change diff against `main` | plan §7 `ci.yml` |
| Light and dark token pairs meet WCAG AA contrast | plan §7, §10; SH §18.3 |

### 2.9 Infrastructure

| Check | When | Source |
|---|---|---|
| `infra/scripts/check.sh all`: fmt, validate, test, tflint, checkov, actionlint | Every PR touching `infra/**` or workflows | ADR 0400, 0401 |
| Read-only plan for staging and prod, its change counts posted on the PR | Same (skipped until bootstrap) | `infra.yml` |
| Drift plan | Weekly (skipped until bootstrap) | `security.yml` |
| Smoke test of each deploy | Every deploy (skipped until bootstrap) | [infra/cicd §5](../infra/cicd.md#5-deploy-servicesyml) |
| Rollback drill | Before beta | plan §11; [deploy-and-rollback](runbooks/deploy-and-rollback.md) |
| Database restore drill | Before beta, then quarterly (**Proposed**) | plan §11; [database-restore](runbooks/database-restore.md) |
| Signed-in users (**Proposed**) | The api's `load-seed` entry creates or reuses synthetic users (`+915…` numbers, which no Indian mobile has) and issues sessions directly, because staging refuses the OTP test adapter. Refused in prod. See `load/README.md` |

## 3. Cross-cutting rules

| Rule | Tested by |
|---|---|
| The score never leaves the engine | §2.2 no-score leakage |
| Money is integer paise; ₹ shown rounded with Indian grouping (₹1,00,000) | Engine property tests; formatter unit tests; API schema (integers only) |
| Days are IST; storage is UTC | Fixed-clock tests at IST midnight; a test run with the process time zone set to something other than Asia/Kolkata (**Proposed**) |
| Offline sync converges | [offline-sync §16](offline-sync.md#16-failure-and-fault-injection-test-plan) |
| Nothing personal in logs, crash reports or analytics | §2.2 redaction; PostHog event schema test (no free-text or exact amounts) |
| Copy has no shame, comparisons or false urgency | Dark-patterns checklist on each UI PR (plan §8) |
| No securities, funds, insurers or policies are named | **Proposed** content lint over i18n strings and `content` seeds |

## 4. Coverage targets

Coverage is a floor, not a goal.

| Area | Target | Enforced |
|---|---|---|
| Engine `allocation.ts`, `assessment/score.ts`, `assessment/identity.ts` | 100% branches, statements, functions, lines | Yes, Vitest thresholds (WS1) |
| Rest of the engine | 90% branches (**Proposed**) | To add |
| API | Every operation in the authorisation matrix and response validation; 80% lines (**Proposed**) | To add |
| Mobile logic (`src/core`, feature hooks and state) | 70% lines (**Proposed**) | To add |
| Statement parser | 90% lines (**Proposed**) | To add |
| Admin SPA | 70% lines (**Proposed**) | To add |

## 5. CI gates

The repo is public (master plan C9; conflict log 68) and on GitHub Free. Public repos on Free can protect `main` and require these checks; ADR 0401 is to be revisited for that (STATUS, WS4 follow-ups). Until it is switched on, "required" means: the orchestrator merges only with every listed check green (plan §10 coordination protocol). Workflow details are in [infra/cicd](../infra/cicd.md).

| Check | Workflow | Trigger |
|---|---|---|
| Prettier; lint, typecheck, unit tests and build (Turborepo, affected packages on a PR, all on `main`) | `ci.yml` | Every PR and push to `main` |
| Generated migrations match the schema | `ci.yml` | Every PR and push to `main` |
| Engine golden tests and coverage thresholds | `ci.yml` (part of `pnpm test`) | Every PR touching the engine |
| Token contrast | `ci.yml` (part of `pnpm test`) | PRs touching the tokens; every push to `main` |
| Parser tests (`uv run pytest`); the benchmark export matches the workbook | `ci.yml` | Every PR and push to `main` |
| Docker builds of all three images; Trivy; gitleaks | `ci.yml` | Every PR and push to `main` |
| Dependency review: a new dependency with a known vulnerability fails | `ci.yml` | Every PR |
| Sweeps (`e2e/sweeps/`, each with its `*.test.mjs`): `no-score.mjs` (no score shown), `copy-words.mjs` (banned copy words), `flow-ids.mjs` (every Maestro flow `id:` exists in the app), `flow-order.mjs` (every ordered flow is one its config picks up), `flow-text-selectors.mjs` (every selector by words has a reason it uses no testID), `a11y.mjs` (touchables have a role, a label and a 48 target), `doc-links.mjs` (every relative link and anchor in the docs resolves), `env-docs.mjs` (environments.md lists exactly the variables the apps read), `test-data.mjs` (no real-looking personal data in flows and fixtures); `user-text.mjs` is the shared text reader. Elsewhere: `bundle-size.mjs`, `bundle-growth.mjs` and `bundle-modules.mjs` (Sentry's web replay and feedback stay out of the bundle) run in the `apps/mobile` build, `android-manifest.mjs` and `ios-info-plist.mjs` in the nightly e2e jobs. By hand, with only their own tests in CI: `contrast.mjs` (words against their background on the nightlies' screenshots), `licences.mjs` (every production dependency's licence), `alert-runbooks.mjs` (every alert has its runbook section), `glossary.mjs` (every ID has a row) and `native-libs.mjs` (known vulnerabilities in the native libraries a build uses) | `ci.yml` | Every PR and push to `main` |
| Maestro flows on an Android emulator against the local Compose stack (ADR 0900) | `e2e-nightly.yml` | Nightly, 03:10 IST; by hand |
| Maestro flows on an iOS simulator against the same services, run without Docker | `e2e-nightly-ios.yml` | Nightly, 03:40 IST; by hand |
| App bundle: both platforms export, and each stays under its size budget and within 2% of its baseline | `apps/mobile` `build` through turbo in `ci.yml` | PRs that touch the app; every push to `main` |
| Semgrep CE; CodeQL (job `codeql`) | `ci.yml` | Every PR and push to `main` (ADR 0401, ADR 0403) |
| Lockfile vulnerabilities (OSV-Scanner) | `security.yml` | PRs changing a lockfile; weekly |
| Terraform and workflow static checks; plans (the plans are skipped until bootstrap) | `infra.yml` | PRs touching `infra/**` or workflows |
| k6, restore drill, MASVS checklist, accessibility audit | Manual | Before beta and before public launch |

### 5.1 What CI does not do yet

_Checked 2026-12-26 and again 2026-12-27: every step this page and master plan §7 claim, against `.github/workflows/`._

| Claimed in | Step | State |
|---|---|---|
| Master plan §7; §2.8 | OpenAPI breaking-change diff | **Planned.** No tool chosen; [infra/cicd §10](../infra/cicd.md#10-open-points) |
| Master plan §7 | Renovate | **Planned.** ADR 0401 makes updates by hand; still an open point there |
| §2.3 | A limit on the store build's full size (30 MB) | **Planned.** CI limits the JS bundle and assets only |
| §3 | A test run in another time zone | **Planned** (Proposed) |
| §3 | A content check for named securities, funds, insurers and policies | **Planned** (Proposed). `copy-words.mjs` looks for banned words, not product names |
| §4 | Coverage limits outside three engine files | **Planned** (Proposed) |
| Master plan §7; §2.9 | Terraform plan, apply and drift; service deploys and smoke tests | Written. Skipped until `GCP_WIF_PROVIDER` is set |
| Master plan §7 | EAS builds, submits and updates | Written. Skipped until `EXPO_TOKEN` is set |

## 6. Test data rules

1. **No real personal data anywhere outside prod.** No copies of prod data in staging, CI or laptops (CLAUDE.md §9).
2. **Phone numbers in tests** are a configured list of test numbers that get a fixed code: `OTP_TEST_NUMBERS` (comma-separated, `+91` and 10 digits) and `OTP_TEST_CODE` (6 digits). The api refuses both unless its providers are the test adapters, so never in staging or prod. Limits still apply. The local Compose stack lists four numbers (**Proposed**); the fourth is for the wrong-code flow only, which locks it for 15 minutes.
3. **Statements** are synthetic (ADR 0501) or anonymised by the business with consent (plan §8 risks).
4. **Amounts** are integer paise; fixtures use realistic Indian salaries and the plan §11 example.
5. **Benchmarks** come from `data/benchmarks/v1`, never hand-edited in tests.
6. **Restore drills on prod backups** restore into a temporary instance inside the prod project and delete it afterwards ([database-restore §7](runbooks/database-restore.md#7-restore-drill)).

## 7. Running tests locally

```bash
pnpm install
pnpm lint && pnpm typecheck && pnpm test                  # all workspaces (Turborepo)
pnpm --filter @paisaroll/engine test -- allocation        # one package, one pattern
cd apps/statement-parser && uv run pytest                 # parser
infra/scripts/check.sh all                                # Terraform + workflows (Docker required)
```

API integration tests need Docker running for Testcontainers. Maestro and k6 are installed by the owner when WS9 starts; each needs its ADR (CLAUDE.md §7).

### Memory of the mobile tests

Jest's workers keep memory from one test file to the next, and the mobile suite now has 229 files. So its `test` script passes `--workerIdleMemoryLimit=1GB`: a worker that is above 1 GB when it finishes a file is replaced by a new one. No test is skipped or changed.

Measured on 2026-12-25 on a machine with 4 cores and 16 GB, the size of CI's runner: 3 workers, an empty cache, all 3,660 tests passing each time. Memory is for all the processes together, sampled while they ran.

| `--workerIdleMemoryLimit` | Peak memory | Largest process | Average memory | Time |
|---|--:|--:|--:|--:|
| none, first run | 8.0 GB | 3.0 GB | 5.8 GB | 239 s |
| none, second run | 8.9 GB | 3.5 GB | 6.0 GB | 224 s |
| **1 GB, first run** | **4.6 GB** | 1.9 GB | 2.6 GB | 257 s |
| **1 GB, second run** | **4.6 GB** | 1.7 GB | 2.6 GB | 232 s |
| 512 MB | 4.1 GB | 1.6 GB | 1.9 GB | 283 s |

512 MB saves little more and takes longer. A process can pass the limit, because Jest only looks between two files.

## 8. Flaky tests

A flaky test is a bug. Open an issue the day it is seen, find the cause (time, ordering, shared state, network) and fix it. A test may be quarantined only with the owner's approval, with the issue linked in the code, never silently skipped (CLAUDE.md §7).

## 9. Sources

- Master plan §6, §7, §8, §9, §10, §11; SH §10.7, §18.3; CLAUDE.md §7, §9, §10.
- Research §9 (Vitest, fast-check, Jest, RNTL, Maestro, paise storage).
- WS1 `packages/engine/vitest.config.ts`, ADR 0101; WS4 ADR 0400, 0401, `envs/staging/env.tf`; WS5 `docs/engineering/statement-parser.md`, ADR 0501; `docs/plans/STATUS.md`.
