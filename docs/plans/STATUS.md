# Status board

Where the project stands. The orchestrator owns this page; each workstream and lane keeps its own detail in [status](status/). Open questions are in the [owner questions index](owner-questions.md) (`OD-n` below) and in [open-questions.md](../business/open-questions.md) (`Qn`).

_Last updated: 2026-12-25 IST, from `origin/main` 3a257cbb and `origin/ws9/batch-9` 315dfc34. Taken from git and the integrator's log ([WS-9](status/WS-9.md), "Batch 9 (integrator)"); no run was repeated for this page._

## In short

- **V1 is built, and nothing is live.** There is no cloud project, store account or signed build recorded here yet. Every test so far ran in CI, on emulators and simulators, or on a developer's machine.
- **`main` is at 3a257cbb** (owner, 25 December). It holds batches 1 to 8 and the first part of batch 9.
- **Batch 9 is 238 commits ahead** (394 with merges) and is still taking branches. The next step to `main` needs a full nightly pair on its head and the owner's approval.
- **The launch waits mainly on accounts, legal review and real bank statements**, not on features. See [Launch blockers](#launch-blockers).

## Where the code is

| Ref | Head | What it holds | Evidence |
|---|---|---|---|
| `main` | 3a257cbb | Batches 1 to 8, and batch 9 up to adb4cb05, plus one iOS workflow fix. Database migrations up to 0009 | Android nightly on adb4cb0: 73/73, screenshots 9/9 in both themes, test clock 2/2. iOS on 3a257cbb: 59/61, screenshots 9/9 in both themes, aged account 21/21. The two failures are flow faults, not app faults (below) |
| `ws9/batch-9` | 315dfc34 | All of `main` (the iOS fix is there as 51196795) and the work listed next. Adds migration 0010, foreign-key indexes | Pair on 46ba7a96, before tonight's merges. Android: 74/74, screenshots 9/9, one aged flow failed. iOS: 60/62, screenshots 9/9, aged 23/27. **No device run yet on 315dfc34** |

**The device failures, as triaged by the integrator:**

| Flow | Where | Cause | Fix |
|---|---|---|---|
| Rewards badges | iOS | iOS hides the coin picture from the test tool. Known (N18) | `ws9/rewards-badges-ios`, held for the owner |
| Premium field | iOS | The flow's tap didn't land | On batch 9 (owner, F-D6) |
| J7 monthly read | Both | The flow expected Home at the top; Home now keeps its place | On batch 9 (owner, F-D6) |
| Three aged flows | iOS | The run crossed midnight IST, so its dates were a month out | `ci/nightly-cycle-from-close`, not merged |

## On batch 9 and not on `main`

| Area | What changed |
|---|---|
| Api | Rules tested one by one: coins, goals, streaks, bills, statements, insights, notifications, referrals, webhooks. Retried writes and two-phone writes, list paging, deletion timeline, complete exports. New query indexes |
| Security | Token, one-time-code, upload and staff-privilege tests. Sentry scrubbing, least privilege and data at rest in Terraform, a secret-leak runbook, a security launch checklist |
| App | Focus returns after an action, statement retry for locked PDFs, faster start, reconnecting outbox, bundle budget |
| Admin console | Lists that load more, CSV, keyboard and screen-reader work, robustness |
| Tests in CI | Text-selector, test-data and other sweeps; error, state-matrix and aged-account flows |
| Docs | PRD and screens traces, data map, glossary, ADR index, job runbooks, onboarding, store data-safety draft, owner questions index |

The full list is in the [batch 9 release notes](../releases/batch-9.md).

## Held, and why

Nothing here is lost: every branch is pushed.

**Waiting for the owner**

| Branch | Why it waits |
|---|---|
| `proposal/db-idle-error` | Shared package. **Fixes the api stopping when the database closes an idle connection** (OD-2) |
| `proposal/approve-admins-only`, with lane S's `ws2/referral-approve-role` (not pushed yet) | Existing tests change (OD-3). Merge them together |
| `proposal/paging-goals`, `-history`, `-account`, `-admin`, and `-admin-console` | Contracts. Merge each with its app or console half, and before the first store build (OD-146) |
| `proposal/goal-deposits-paging` and `-mobile`, `proposal/coin-history-list` | Contracts |
| `proposal/dependency-audit` | Accepts 13 advisories until 6 March 2027 (OD-8). `security.yml` stays red until then |
| `proposal/inline-requires`, `proposal/licence-check`, `proposal/native-libs-nightly`, `proposal/copy-match-ci`, `proposal/day5-sweeps-ci` | Root config or CI |
| `ws9/rewards-badges-ios` (N18), `ws9/j18-card-check` (N19), `ws9/e2e-testid-switch-2` (N97) | They edit existing flows |
| `docs/lane-h-approvals` (N111) | Approvals wording |

**Decided by the owner, not merged yet**

| Branch | What it does |
|---|---|
| `docs/owner-decisions-o1-o5` | Conflict-log 108: offline actions, delete with Undo, the saved-data line. The app work follows from it |

**Waiting for the integrator's clearance**

| Lane | Branches |
|---|---|
| A (error states, accessibility) | `proposal/lane-a-day-six-paging` holds all of days five and six; its parts are also on `ws3/*` |
| F (engine and parser) | `ws1/engine-coverage`, `ws1/spec-examples`, `ws5/*`, `docs/lane-f-day-five` |
| G (offline store, sync, sessions) | `ws3/refresh-race`, `ws3/fetch-body-timeout`, `ws3/sync-soak`, `ws3/sync-fake-fix`, `ws3/db-key`, `ws3/app-lifecycle`, `ws3/cache-freshness`, `ws3/client-contract`, `ws3/push-token`, `ws3/telemetry-queue`, `docs/lane-g-day-five` |
| P (performance) | `ws2/cold-start`, `ws2/memory-growth`, `ws2/n-plus-one`, `ws6/jobs-at-scale`, `ws3/long-lists`, `ws3/render-counts`, `ws9/k6-admin`, `docs/connection-budget`, `docs/lane-p-day-five` |
| E and CI | `docs/e2e-screens-check`, `ci/nightly-cycle-from-close` |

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
| The api stops on an idle database disconnect (OD-2) | Any restart of the database takes the api down | Owner to approve; ready |
| Paging merged before the first store build (OD-146) | Installed apps would show only a list's first page | Owner to approve; app halves with lane A |

**Before production**

| Blocker | What it stops | Owner |
|---|---|---|
| Real bank statements, anonymised, from 5 banks | Bank templates stay provisional | Business, then WS5 |
| A financial professional checks scoring, caps, insurance and allocation (G-8, Q9) | The plan and identity shown to members | Business |
| Legal review of copy, disclaimers and notices (G-9) | The production release | Counsel |
| Web deletion page published (OD-87) | Google Play's form asks for its address | Owner to name someone |
| Retention rules for ten tables (OD-78) | The retention policy | Owner and counsel |
| Separate database login for migrations (OD-70) | Least privilege in production | Owner to approve; lane S |
| Certificate pinning checked on real phones (ADR 0314) | Every store build: a wrong pin locks members out | WS9 |
| Outside penetration test (G-12) | The production release | Owner |
| WhatsApp fallback and the OTP outage switches (OD-77) | People can't sign in while SMS is down. Today the fallback doesn't help: the api allows 3 codes in 10 minutes and the app offers WhatsApp only after the third | Owner to decide; lanes A and H |

The complete gates, with their evidence, are in the [release checklist](../qa/release-checklist.md) and the [security launch checklist](../engineering/security-launch-checklist.md).

## Workstreams

What each has left. Their own files are older than this page: the last changes were between 17 and 23 December, except WS-9.

| WS | Name | On `main` | Left |
|---|---|---|---|
| 0 | Orchestrator | Contracts, decisions up to CL 107 | CL 108; the held proposals |
| 1 | Engine | M1 to M3 | Sign-off of the proposed rules (Q9); OD-1, a goal deposit raising "left until salary" |
| 2 | Backend platform | Sign-in, consent, export, deletion, notices | Live providers; api Sentry (E-7) |
| 3 | App foundation | Design system, art, offline store | `eas.json`; lanes A, F and G to clear |
| 4 | Infra and CI | Terraform, workflows, alerts | First apply, blocked on the account |
| 5 | Statement parser | M1 to M3 | Real statements |
| 6 | Backend domain | Plan, goals, coins, streaks, jobs | Lane H's catch-up for a missed cycle close (OD-121) |
| 7 | App: onboarding to Home | Built | Phone checks |
| 8 | App: Spends to You | Built | CL 108's offline actions |
| 9 | QA and release | Nightly flows, sweeps, checklists | A green pair on batch 9's head; checks on real phones |
| 10 | Admin console | M1 to M3 | Admin-only approval; staff-side export and deletion (OD-93) |

Batch-by-batch history up to batch 8 is in this page's git history, and in [WS-9](status/WS-9.md).
