# Status board

Where the project stands. The orchestrator owns this page; each workstream and lane keeps its own detail in [status](status/). Open questions are in the [owner questions index](owner-questions.md) (`OD-n` below) and in [open-questions.md](../business/open-questions.md) (`Qn`).

_Last updated: 2026-12-25, 08:00 IST, from `origin/main` 3a257cbb and `origin/ws9/batch-9` 87822230. Taken from git and the integrator's log ([WS-9](status/WS-9.md), "Batch 9 (integrator)"); no run was repeated for this page._

## In short

- **V1 is built, and nothing is live.** There is no cloud project, store account or signed build recorded here yet. Every test so far ran in CI, on emulators and simulators, or on a developer's machine.
- **`main` is at 3a257cbb** (owner, 25 December). It holds batches 1 to 8 and the first part of batch 9.
- **Batch 9 is red, and nothing has merged since 01:45 IST.** Two pairs of merged branches disagree in two api tests; the merged behaviour is right. `proposal/batch-9-green` fixes it and waits for the owner (OD-147), because it edits existing tests.
- **Batch 9 is 300 commits ahead** of `main` (496 with merges). The next step to `main` needs a green gate, a full nightly pair on its head and the owner's approval.
- **The launch waits mainly on accounts, legal review and real bank statements**, not on features. See [Launch blockers](#launch-blockers).

## Where the code is

| Ref | Head | What it holds | Evidence |
|---|---|---|---|
| `main` | 3a257cbb | Batches 1 to 8, and batch 9 up to adb4cb05, plus one iOS workflow fix. Database migrations up to 0009 | Android nightly on adb4cb0: 73/73, screenshots 9/9 in both themes, test clock 2/2. iOS on 3a257cbb: 59/61, screenshots 9/9 in both themes, aged account 21/21. The two failures are flow faults, not app faults (below) |
| `ws9/batch-9` | 87822230 | All of `main` (the iOS fix is there as 51196795) and the work listed next. Adds migration 0010, foreign-key indexes. The newest code is 0c090c8a | **Gate red:** two api tests (OD-147). Nightlies on this code. Android: 84/91, screenshots 9/9, one aged flow failed. iOS: 66/69, screenshots 9/9, then cut off at 240 minutes |

**The device failures, as triaged by the integrator and lanes A and B:**

| Flow | Where | Cause | Fix |
|---|---|---|---|
| Four offline flows: add sheet, coin history, export, plan | Android | **The app** doesn't yet do what screens.md says offline | `proposal/lane-a-held`. `screen-states/05-you` also waits for the wrong button |
| Goal date and amount chips (J16) | iOS | Not known: "Add money" isn't found. Passes on Android | Open, lanes E and G |
| Four more new flows: insights offline, empty insights, log out with two changes, largest text | Android | Likely the flows | Lane E |
| Refused spend (J4) | iOS | iOS hides the row's icon from the test tool | Lane E |
| Premium field | iOS | The test tool can't read "checked" on iOS | `ws9/e2e-fix-premium-field`, held for the owner (OD-185) |
| Rewards badges | iOS | iOS hides the coin picture from the test tool. Known (N18) | `ws9/rewards-badges-ios`, held for the owner |

## On batch 9 and not on `main`

| Area | What changed |
|---|---|
| Api | Rules tested one by one: coins, goals, streaks, bills, statements, insights, notifications, referrals, webhooks. Retried writes and two-phone writes, list paging, deletion timeline, complete exports. New query indexes |
| Security | Token, one-time-code, upload and staff-privilege tests. Sentry scrubbing, least privilege and data at rest in Terraform, a secret-leak runbook, a security launch checklist |
| App | Focus returns after an action, statement retry for locked PDFs, faster start, bundle budget. Sessions, sync and the phone's database hardened (lane G's day five). Certificate pinning; the push token is registered once there is an EAS project |
| Speed | Scheduled jobs fit their time at 100,000 members; long lists and queries made lighter (lane P's day five) |
| Statement parser | Balance checks, UPI merchant names, more date forms (lane F's day five) |
| Admin console | Lists that load more, CSV, keyboard and screen-reader work, robustness |
| Tests in CI | Text-selector, test-data and other sweeps; error, state-matrix and aged-account flows |
| Docs | PRD and screens traces, data map, glossary, ADR index, job runbooks, onboarding, store data-safety draft, owner questions index |

The full list is in the [batch 9 release notes](../releases/batch-9.md).

## Held, and why

Every branch is pushed unless it says otherwise.

**Merge order, once the owner says yes**

1. `proposal/batch-9-green`. Drop `proposal/declared-503`, `proposal/statement-upload-overlap` and `proposal/upload-overlap-test`: they are the same edits.
2. `proposal/lane-a-held` and `proposal/lane-h-held`. Each is one gated stack of that lane's work and contains 1. **Three Android flows must change with lane A's** (OD-183).
3. The rest, below.

**Waiting for the owner**

| Branch | Why it waits |
|---|---|
| `proposal/approve-admins-only` with `proposal/referral-approve-role` | Existing tests change (OD-3). Merge them together |
| `proposal/paging-goals-mobile`, `-history-mobile`, `-account-mobile` and `-admin-console` | Contracts. Each contains its api half. All before the first store build (OD-146) |
| `proposal/goal-deposits-paging` and `-mobile`, `proposal/coin-history-list` | Contracts |
| `proposal/cycle-close-catch-up` | An existing test changes (OD-121) |
| `proposal/refresh-grace` (OD-167), `proposal/migration-login` (OD-70), `proposal/index-order` | **All three add migration 0011.** The orchestrator gives each its own number |
| `proposal/idempotent-creates`, `proposal/error-conformance` | Contracts and one test (OD-124) |
| `proposal/bucket-map-error`, `proposal/testids-overnight`, `proposal/permission-prompt-event`, `proposal/offline-wording` | Existing tests change (OD-177, OD-178) |
| `proposal/offline-persist`, `proposal/retry-after-jitter` | Existing tests change (OD-56, OD-153) |
| `proposal/amount-words` | Engine tests change (OD-5). `proposal/spec-diffs`, `proposal/goal-deposit-balance` (OD-1) and `ws1/engine-properties` are built but **not pushed**: they wait for 1 |
| `proposal/dependency-audit` | Accepts 13 advisories until 6 March 2027 (OD-8). `security.yml` stays red until then |
| `proposal/bundle-secrets-sweep`, `proposal/inline-requires`, `proposal/licence-check`, `proposal/native-libs-nightly`, `proposal/copy-match-ci`, `proposal/day5-sweeps-ci`, `proposal/api-doc-sweep` | Root config, CI or the app's build |
| `proposal/referral-number-change` | Counsel first (OD-170) |
| `ws9/rewards-badges-ios` (N18), `ws9/j18-card-check` (N19), `ws9/e2e-testid-switch-2` (N97), `ws9/e2e-fix-premium-field` | They edit existing flows |
| `docs/lane-h-approvals` (N111) | Approvals wording |

**Waiting for the integrator's clearance**

| Lane | Branches |
|---|---|
| F (parser) | `ws5/bill-detect-speed`, `ws5/parser-memory`, `ws5/parser-fuzz`, `ws5/corpus-report-2`, `docs/engine-rounding-lines` |
| G (offline store, sync) | `ws3/offline-persist`, `ws3/storage-full`, `ws3/clock-skew`, `ws3/retry-policy`, `ws3/network-switch`, `ws3/outbox-payload`, `ws3/local-db-upgrade`, `ws3/sync-soak-2`, `ws3/analytics-signout` |
| P (performance) | `ws2/upload-timeouts`, `ws4/staging-connections`, `ws6/jobs-full-runs` (contains `ws6/checkin-faster`), `ws3/bundle-cuts` |
| Q (console and docs) | `ws10/admin-states`, `docs/onboarding-windows`, `docs/otp-runbook-truth`, `docs/adr-glossary-refresh`, `docs/screens-trace-2`, `docs/prd-trace-2`, `docs/owner-questions-2`, `docs/batch-9-notes-4` |
| R (release check) | `ws9/api-journeys`, `docs/onboarding-findings`, `docs/command-check`. The five `ws9/rc-repro-*` tests fail on purpose until their fault is fixed: don't merge them alone |
| S (security) | `ws4/job-alerts`, `ws2/otp-enumeration`, `ws2/export-links`, `ws2/referral-fraud`, `ws2/admin-headers-2`, `docs/server-error-reporting`, `docs/rotation-drill-2`, `docs/masvs-tests` |

**Not to be merged:** `ws7/bridge-v2` and `ws8/coin-badges-ladder` (CL 101); `ws9/e2e-day4-trial`, `ws9/e2e-day5-fixes`, `ws9/e2e-ios-files*`, `ws9/launch-probe` and the `ws9/e2e-coverage-red-check*` branches (trials); `ws2/sessions-device-index` (its migration is on `main` as 0008).

## Launch blockers

**Before the closed beta**

| Blocker | What it stops | Owner |
|---|---|---|
| Google Cloud account, first Terraform apply, and the `production` environment in the repo settings | Staging, production, every check that needs them (E-13) | Owner, then WS4 |
| Play Console and App Store Connect accounts | Any store build or tester | Owner |
| Expo: `EXPO_TOKEN`, signing keys, then `eas.json` | App builds; `mobile.yml` skips until then (E-1, E-2) | Owner, then WS3 |
| MSG91, DLT registration and templates, and the WhatsApp Business account | Signing in with a real number | Teammate (D14) |
| DNS for paisaroll.com (Q7) | The api and console addresses, app links (E-11) | Owner |
| Privacy policy live, Grievance Officer named, processor contracts, invite text, crash-report basis, CERT-In details (G-1 to G-6) | Inviting anyone | Owner and counsel |
| SEBI and IRDAI positioning opinion (G-7, Q5) | The beta, as proposed | Counsel |
| Sentry project and its settings | Crash reports from testers (E-7) | Owner, then WS3, WS2 and WS4 |
| Paging merged before the first store build (OD-146) | Installed apps would show only a list's first page | Owner to approve; every half is built |

**Before production**

| Blocker | What it stops | Owner |
|---|---|---|
| Real bank statements, anonymised, from 5 banks | Bank templates stay provisional | Business, then WS5 |
| A financial professional checks scoring, caps, insurance and allocation (G-8, Q9) | The plan and identity shown to members | Business |
| Legal review of copy, disclaimers and notices (G-9) | The production release | Counsel |
| Web deletion page published (OD-87) | Google Play's form asks for its address | Owner to name someone |
| Retention rules for ten tables (OD-78) | The retention policy | Owner and counsel |
| Separate database login for migrations (OD-70) | Least privilege in production | Owner to approve; built on `proposal/migration-login` |
| Certificate pinning checked on real phones (ADR 0314) | Every store build: a wrong pin locks members out | WS9 |
| Outside penetration test (G-12) | The production release | Owner |
| WhatsApp fallback and the OTP outage switches (OD-77) | People can't sign in while SMS is down. Today the fallback doesn't help: the api allows 3 codes in 10 minutes and the app offers WhatsApp only after the third | Owner to decide; lane H's design is `docs/otp-outage` |

The complete gates, with their evidence, are in the [release checklist](../qa/release-checklist.md) and the [security launch checklist](../engineering/security-launch-checklist.md).

## Workstreams

What each has left. Their own files are older than this page: the last changes were between 17 and 23 December, except WS-9.

| WS | Name | On `main` | Left |
|---|---|---|---|
| 0 | Orchestrator | Contracts, decisions up to CL 107 | The held proposals |
| 1 | Engine | M1 to M3 | Sign-off of the proposed rules (Q9); OD-1, a goal deposit raising "left until salary" |
| 2 | Backend platform | Sign-in, consent, export, deletion, notices | Live providers; api Sentry (E-7) |
| 3 | App foundation | Design system, art, offline store | `eas.json`; lanes A and G's held work |
| 4 | Infra and CI | Terraform, workflows, alerts | First apply, blocked on the account |
| 5 | Statement parser | M1 to M3 | Real statements |
| 6 | Backend domain | Plan, goals, coins, streaks, jobs | `proposal/lane-h-held`, and the catch-up for a missed cycle close (OD-121) |
| 7 | App: onboarding to Home | Built | Phone checks |
| 8 | App: Spends to You | Built | CL 108's offline actions, built on `proposal/lane-a-held` |
| 9 | QA and release | Nightly flows, sweeps, checklists | A green pair on batch 9's head; checks on real phones |
| 10 | Admin console | M1 to M3 | Admin-only approval; staff-side export and deletion (OD-93) |

Batch-by-batch history up to batch 8 is in this page's git history, and in [WS-9](status/WS-9.md).
