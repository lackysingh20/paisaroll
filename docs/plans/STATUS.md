# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`, on its branch until merged.

_Last updated: 2026-12-14 IST_

## Workstreams

| WS | Name | Wave | State | Branch | Notes |
|---|---|---|---|---|---|
| 0 | Phase 0 foundation (orchestrator) | 0 | Pass 2 merged 2026-12-07 | `main` | Landed 2026-12-06: contracts v0, DB schema v0 (14 platform tables). Pass 2 (merged 2026-12-07): domain contracts (64 app paths), 32 domain tables (`0001_domain`), the `app_config` seed (`0002`), consent fixes, new tokens, WS6–WS10 briefs. pnpm supply-chain settings added 2026-12-08 (ADR 0021) |
| 1 | Engine | 1 | Engine-spec reconciliation merged 2026-12-12 (`745fabb`, `a729790`) | `ws1/engine-followups` | 504 tests (125 assert §17 vectors by ID). CL 61, 63, 70, 73–75 built. D-2, D-3, D-16 and WS1-37/38 still open |
| 2 | Backend platform | 1 | Follow-ups merged 2026-12-14 (`1aed21c`, `77ed668`): both log-leak fixes, R-2, the under-18 `requestDeletion`, and WS10's admin routes served from admin-api's entry point | `ws2/platform-m2` | The deploy blockers below are done except the phone-key pinning (WS4 request W2). WS6 uses the under-18 hook (on its branch) |
| 3 | Mobile foundation + design system | 1 | M2 steps 11–14 built on its branch; device check in progress, pausing after it (tip in `status/WS-3.md`): Android landscape, then iOS in both themes. Then Storybook (15, G1) | `ws3/mobile-m2` | Consent screen rework before any release. WS7's M2 waits on steps 13–14. Needs mains power and about 12 GB free for native builds |
| 4 | Infra & CI/CD | 1 | M2 and M3 workflows merged 2026-12-07; image CVE fixes merged 2026-12-14 (`916d709`: newer api runtime base, parser base pinned by digest via `mirror.gcr.io`); next: deploy and mobile workflows | new branch from `main` | The public-repo fixes below come before any repo variable or GCP bootstrap |
| 5 | Statement parser | 1 | M1–M3 merged; image CVEs and the uv 7-day cooldown merged 2026-12-14 (`916d709`) | `ws5/statement-parser` | 172 tests; Trivy clean on the image, Semgrep 0 findings. Bank templates stay provisional until real statements arrive |
| 6 | Backend domain | 2 | M2 so far merged 2026-12-14 (`c258044`): rewards, goals, bills and statements, the real under-18 deletion, `version_conflict`, the not-a-PDF check. Left in M2: referrals (step 11) and the skip path's custom-goal set-aside; then M3 | `ws6/backend-domain` | Six contract requests in `status/WS-6.md` (orchestrator) |
| 7 | Mobile: onboarding → Home | 2 | M1 merged 2026-12-12 (`4b3719f`, 149 mobile tests; PR #1 merged) | `ws7/mobile-onboarding` | M2 waits on WS3 M2 steps 13–14. Owner approved its edit of WS3's `app-shell.test.tsx` |
| 8 | Mobile: Spends, Goals, Insights, Rewards, You | 2 | Ready to start | `ws8/mobile-features` | M1 also needs WS3's outbox (or an in-memory fake until then) |
| 9 | QA, performance & release | 3 | Brief ready; waiting | `ws9/qa-release` | Needs waves 1–2 |
| 10 | Admin console | 2 | M1 and M2 merged 2026-12-14 (`56b111f`; PR #2 merged). M3 so far merged 2026-12-14 (`eb8237c`): privacy queue, content and audit lists, config and content saves. Left: A-11 staff, A-06 coins (WS6's module is on `main`), A-07 referrals (waits for WS6 step 11), the INTERIM adapters, CC-1 routes | `ws10/admin-console` | `forbidden` and `version_conflict` added (`45a1f5b`, `cc73bad`). The rest of CC-1 in its status file (orchestrator) |

## Latest merges and open items (2026-12-14)

Orchestration moves to a new session from here; this section is the handoff.

| Merged into `main` (owner-approved) | Commits | Checks on the merged tree |
|---|---|---|
| WS1 engine-spec reconciliation | `745fabb`, `a729790` | Engine 504 tests |
| WS2 follow-ups + WS10 M1–M2 | `1aed21c`, `56b111f` | api 448 tests incl. Testcontainers; admin 31 + client check; lint, typecheck, build; Prettier |
| Contracts: `forbidden`; `version_conflict` and `publishedBy` as a string | `45a1f5b`, `cc73bad` | contracts 36, admin 31, mobile 149, api 448 |
| WS2 admin routes (R-2) + image CVE fixes | `77ed668`, `916d709` | api 450 incl. Testcontainers; lint, typecheck, build; Prettier; parser 172; Semgrep 0; Trivy (HIGH/CRITICAL) clean on the linux/amd64 parser image and the api runtime base |

**Merged 2026-12-14 (owner-approved), after the handoff:** `ws2/platform-m2` `d35f84c` (`8341de3`), `ws6/backend-domain` `22a9500` (`c258044`), `ws10/admin-console` `c61376b` (`eb8237c`). Checked together on a scratch worktree from `main` first: `pnpm install --frozen-lockfile`; `pnpm turbo run lint typecheck test build --force --continue --concurrency=3` 26/26 tasks (api 600 incl. Testcontainers, admin 33, mobile 149, engine 503 + 1 skipped, design-tokens 101, ui 50, contracts 36, db 6); `pnpm format:check` clean. `main`'s tree equals the checked tree (`7477dfb`).

**Branches waiting:** `ws3/mobile-m2` (iOS device check, then Storybook). Each status file records where it stopped.

**Orchestrator queue:**
- WS6's six contract requests (`status/WS-6.md`): a parser-unavailable code, `statements.file_deleted_at`, a defaults-free `PATCH /bills/{id}` body, a retried-deposit store, a no-spend reversal `detail`, docs for the owner's 2026-12-12 statement rulings.
- WS10's remaining CC-1 items: `referral_not_pending`, `staff_exists`, `last_admin`, POST for user search, the config-history route.
- WS3 and WS6: `GET /entries` should state its pull window (contract change).
- Root decision on pnpm's "awaiting approval" skills folders (`expo-sqlite`, `@tanstack/react-router`); delete `minimumReleaseAgeExclude`.
- Accounts checklist: Sentry and PostHog vendor settings (server-side scrubbing, no IP). WS3 open question 13 (a random per-install Sentry ID before sign-in; proposed: accept) for the owner.
- Owner and legal: WS10's product calls, the name rule (CL 69), the release gates.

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
| WS2 | Any deploy | **Done** (merged `1aed21c`, `77ed668`; detail in `status/WS-2.md`): the `errorFields` and jobs log leaks, sign-up consents only, refresh grace window, DB TLS `verify-full`, attestation budget, `users.status` at sign-in, both Semgrep items; 429 and 503 were already in the contract. Still open: pin the phone key secret versions (Terraform, WS4 request W2) |
| WS3 | Any release (1); feature screens calling the API (rest) | Consent screen to `consents.md` §4.1 and PRD §5.4: itemised notice, "I'm 18 or older" tick, non-blocking invite code, in-app browser for links. `deviceId` as UUIDv7 in secure storage, excluded from backups. `signOut` must read the refresh token after any refresh. Act on `onSignedOut`. Pass `request.signal` and add timeouts. Clean pasted phone and code input before `maxLength`. Announce errors on iOS. Tests for the used-code back navigation, late 401 and `signOut`. Don't map every error to "offline". Write the Keychain before the memory cache. Landscape (CL 65) |
| WS4 | Setting any repo variable or bootstrapping GCP | Keep emails, members and the billing account out of workflow-level `env`. Print only the `Plan:` line on public surfaces. WIF: pin `event_name`, `job_workflow_ref` and `repository_id`. Filter plan comments to `github-actions[bot]`. Skip plan jobs for fork PRs. Compose: add fake local values for `JWT_SIGNING_KEY`, `PHONE_HMAC_KEY`, `PHONE_ENCRYPTION_KEY` and `OTP_HMAC_KEY` (`compose up` fails on `main` without them). Revisit ADR 0401: public repos on Free have environments, CodeQL and dependency review. gitleaks flags the 10 `DB_PASSWORD = "db-password"` secret-name mappings in `envs/*/main.tf` (false positives): allowlist them so CI's scan passes. Turbo's test cache doesn't see whether a sibling `paisaroll-business` folder exists, so after a workbook change run `export.py --check` (uncached) |
| WS5 | Next image build | **Done** 2026-12-14 (`916d709`): base images pinned by digest via `mirror.gcr.io`, HIGH CVEs cleared, uv 7-day cooldown. Semgrep 0 findings and Trivy clean on the merged tree |
| Orchestrator | — | Done in pass 2 (below): WS2's contract and schema requests, the name rule (CL 69, Proposed), consent ids. Done 2026-12-08: pnpm supply-chain settings (ADR 0021). **After 2026-12-11:** delete `minimumReleaseAgeExclude` from `pnpm-workspace.yaml` and check a frozen install |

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
| WS2 | Accept `marketing` in `VerifyOtpRequest.consents` (conflict-log 64). (The server streak item that was listed here belongs to WS6, which owns `streaks`; it is in the WS6 brief) |
| WS3 | Remove the `"orientation": "portrait"` lock and check every screen in landscape (conflict-log 65). Change the marketing tick copy to "Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time." (`consents.md` §4.6, Proposed; drop "money tips"). Read `docs/design/*`: OTP stays `TextField variant="code"`; the success haptic is for the reveal and level-up only (conflict-log 66); the ShareCard shows identity and milestone only (conflict-log 67). The tonal IconButton's dark pressed alias is now `tint.pressed` (pass 2) |
| WS4 | `docs/infra/costs.md` uses Tier 1 request-based Cloud Run prices; staging lands at about US$110–120 against the ₹10,000 budget. No promotional SMS templates until `regulatory-boundaries.md` §8 is done |

## Contracts and schema pass 2 (merged into `main`, owner-approved, 2026-12-07)

What it adds:
- **Contracts:** assessment and plan, tracker, entries sync, goals, bills, statements, insights, streak, coins, badges, themes, referrals, check-ins, notification preferences, one-time moments, parser corrections, anonymous funnel counters, web account deletion. 64 app paths. Shared `ErrorCode` list (clients tolerate unknown codes), `Idempotency-Key` on coin and money actions, cursor paging. Auth: 503 on send, `retryAfterSeconds`, `attemptsLeft`, `ageConfirmed`, `referralCode`. Account: three new consent types, `locale` on grants, `MAJOR.MINOR` versions, `Me.deletionScheduledFor`, the wider name rule (CL 69, Proposed). See `docs/engineering/api.md`.
- **Schema:** 32 domain tables (`0001_domain`); `consents` gains `locale`, `actor`, `surface`, `text_sha256`, `request_id` and restricts deletes; App Attest columns on `devices`; `staff_users.sub`. Seed `0002_seed_app_config`. See `docs/engineering/data-model.md`.
- **Tokens:** `onError` (destructive button label) and `tint.pressed` (tonal IconButton, pressed), both Proposed and tested in both themes.
- **Integration edits in other workstreams' files** (one separate commit, so the owner or the workstream can veto it): the three new public routes added to WS3's `PUBLIC_ROUTES` (`apps/mobile/src/core/api/auth-fetch.ts`) and WS2's authz test `PUBLIC` list; WS3's generated `schema.d.ts` regenerated. Without them `main` would fail those workstreams' contract-sync tests.

Checks on the branch after the last change: lint, typecheck and test 24/24 tasks (engine 346, api 254, design-tokens 101, contracts 36, mobile 63, ui 50, db 6, admin 1); migrations applied twice to Postgres 17.12 (46 tables, second run no-op) with the constraint checks in `data-model.md`.

After it merges, merge `main`, then:

| WS | Act on |
|---|---|
| WS1 | Coin reason `weekly_checkin` is in the contract (`CoinEarnReason`); add it to `COIN_RULES`. `eating_out` as before |
| WS2 | Build the new platform routes: `GET /me/moments`, `PUT /me/moments/{moment}` (users), `POST /web/privacy/delete/otp` and `POST /web/privacy/delete` (privacy; same answer whether or not the number has an account), `POST /metrics/funnel` (new `metrics` module writing `funnel_counters`; no user, device or IP). Return `deletionScheduledFor` on `GET /me`. Honour `users.status` at sign-in. Accept `reminders`, `analytics` and `parser_improvement` on `PUT /consents/{type}` and record `locale`, `actor` and `surface`. Require `ageConfirmed` for new users (`400 age_confirmation_required`). The deletion job must pseudonymise `users`: the `consents` foreign key now refuses a delete. Type `AppError.code` as `ErrorCode` once every code you throw is in the list. The seed publishes consent versions as `"1.0"` |
| WS3 | Read consent versions from `/config` (`consent.<type>.version`); the hard-coded `CONSENT_DOCUMENT_VERSION = '2026-12-01'` will get `consent_version_outdated` against the seed. Send `ageConfirmed: true` and `locale` with the sign-up consents. `consents_required` is `400` as built (consents.md §12 C3 said 422). Review the orchestrator's `PUBLIC_ROUTES` edit and the regenerated `schema.d.ts`. Use `onError` for destructive buttons and `tint.pressed` for the tonal IconButton. The name check follows CL 69 once the owner confirms it |
| WS6 | Start (brief `WS-6.md`). The server streak is yours (it was listed under WS2 before). `entries.change_seq` must take `nextval('entry_change_seq')` on every update and delete, not only on insert |
| WS7, WS8 | Start (briefs `WS-7.md`, `WS-8.md`). One-time "seen" flags use `/me/moments` |
| WS10 | Start (brief `WS-10.md`). `staff_users.sub` exists. Raise `contract-change` requests for the admin routes the PRD needs and the admin contract lacks: A-11 staff management, A-05 retry and notes, A-02 tabs, A-09 draft and publish, A-10 CSV export |

Still waiting on the owner: the name rule (CL 69), the orchestrator's edit in WS2's and WS3's files (commit `7112e2b`), and `consents_required` as 400.

Doc conflicts found while writing the briefs (owner or orchestrator to settle):

| # | Conflict | Proposal |
|---|---|---|
| 1 | Coin adjustments: PRD §13.1 lets support adjust within ±500 coins (Proposed); the admin contract allows admins only | Keep admin-only until the owner decides |
| 2 | Actor label for staff actions on consents: PRD §13.5 says "support"; consents.md §6 and the schema use `staff:<id>` | `staff:<id>`, which names the person |
| 3 | `engine-spec.md` §17.8 uses vector IDs S-9 and S-10 twice | Done 2026-12-11: the second pair is now S-16 and S-17 |
| 4 | `testing.md` §2.4 and §5 still describe the repo as private (CL 68 made it public) | Orchestrator doc fix |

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
| 2026-12-08 | pnpm installs a dependency version only once it is 7 days old, refuses trust downgrades and blocks git or tarball sub-dependencies (ADR 0021). A version too new to install needs an exact-version exception from the orchestrator; never switch the settings off or set `trustLockfile` |

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not created yet. Checklist: `accounts-checklist.md` (being written) |
| 3D/Rive art | Business (D15) | To commission. Brief: `docs/design/art-direction.md` (being written) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 to confirm the templates |
| Legal and financial-professional validation | Business | Release gate. Includes Q8 and Q9 |
| Where paisaroll.com's DNS is hosted (Q7) | Owner | Unknown. Needed by WS4 |
| Admin sign-in mode (Q12) and infra values (Q11) | Owner | Proposals ready |
