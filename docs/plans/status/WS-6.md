# WS-6 status: Backend domain

_Branch `ws6/jobs` (from `ws6/backend-domain`, `main` merged in) · updated 2026-12-15_

## Milestone

**M1 Assessment, tracker and offline sync: DONE.** Brief steps 1–5 are built and tested. The owner's rulings on Q1–Q4 (2026-12-10) are applied. `main` is merged in (WS1's engine follow-ups, `d45d785`), and the temporary shim is gone. The under-18 deletion hook now calls WS2's real deletion (2026-12-14), which closes the release blocker.

**M2 Goals, bills, statements, habits and rewards: DONE** (2026-12-14). Brief steps 6–11 are built and tested, with the skip path's custom-goal set-aside (PRD §6.18 rule 5). Ready for the orchestrator to verify and merge: code at `dba0dd3`, on top of `main` at `f622ab5`.

**M3: in progress** (2026-12-15). Item 12 (insights) in part: money type, report card and day map are built and tested (`fd52f40`, on `main` at `8cc53aa`). The monthly read is built on `ws6/jobs` (below). The summary, today's insight and parser corrections are left (M3 item 12 below). Item 14 in part: the `salary-credit` and `cycle-close` jobs are built and tested on `ws6/jobs` (below); the other jobs are left.

M1 and M2 up to `22a9500` were merged into `main` on 2026-12-14. The branch was fast-forwarded to `main` (`f622ab5`) before this work. Nothing is pushed.

## Done (with evidence)

All under `apps/api/src/modules` unless noted. Every module has a public `index.ts`.

| Step | What |
|---|---|
| 2 Assessment and plan | `assessment`: `GET/PUT /profile/financial`, `GET /assessment`. Each save adds a versioned profile and an assessment storing the engine and benchmark versions and the internal part. The internal part is never returned. A stale `baseVersion` gets 409 `version_conflict`, the contract's shared stale-save code (orchestrator, 2026-12-14). Under 18 gets 422 `under_18`, saves nothing and starts WS2's account deletion (Q4): the 30-day wait, the sessions revoked. Assessment `createdAt` is strictly increasing per user. `plan`: `GET /plan/current` and `/plan/history` show the live Roll draw (D5). A plan-input change updates this cycle's plan at once. A salary change leaves the plan as it is until the next salary day (J15). |
| 3 Tracker | `tracker`: `GET/PUT /tracker/profile`. Setup asks for the salary only when none is known (skip path), pays +50 coins once and makes the cycle plan. Also `PUT /tracker/balance`, `GET /tracker/summary` (engine `currentBalance`, `leftUntilSalary`, `perDay`; set-aside; lifestyle left; beyond the Roll; stale and salary-not-credited) and `GET /cycles` (late-entry window, CL 63). A salary-day change waits for the next cycle (Proposed). The balance credits each salary edit from the next salary day after the IST day it was saved (§11.3 rule 3), and a "No spend today" tap, even a cleared one, counts in the salary-credit look-back (D-24; CL 70). `categories`: `GET/PUT /categories/map` stores only real changes. `eating_out` is Lifestyle in the engine (CL 61). |
| 4 Entries sync | `entries`: `POST /entries`, `GET /entries`, `GET /cycles/{start}/entries`, as in offline-sync §4–§13:<br>• per-event transactions under a per-user advisory lock, with `sync_events` replays answering `duplicate`<br>• `change_seq` bumped on insert, update and delete<br>• field-level last writer wins; tombstones, then `gone`<br>• server-made rows are read-only; statement rows take only amount, category and note<br>• clock correction, and the logged day for the streak<br>• the CL 63 entry-date window (engine `entryDateStatus`)<br>• limits: 403 `device_mismatch`, 413 over 100 events or 256 KB, 60 pushes a minute<br>• cursor `{epoch, seq, issued}`: a first sync starts from the previous cycle; another epoch or a cursor past 90 days gets 410<br>• pulls take the shared form of the user lock, so the cursor never passes an uncommitted change<br>• `day.no_spend` markers with their coins (CL 33)<br>• the authoritative streak and coins in every push response |
| Streaks (M2 step 9, pulled in) | `streaks`: `GET /streak`. Every push closes again from the last closed day, or the last 3 IST days if that is earlier, with the engine's `closeDay`. A freeze covers a day only if it was bought before that day ended. A late entry returns the freeze. Weekly coins are paid once per run and count. |
| Coins (M2 step 10) | `coins`: `award` (engine `earn`, unique award keys, the habit cap) and `reverseEarn` (CL 34). Ledger rows are stamped in order per user, so a reversal always follows its earn. `spendCoins` (engine `spend`) writes a `spend` row under an idempotency key. `GET /coins` returns the balance and up to 4 tasks (Proposed selection, below). `GET /coins/history` pages newest first with an opaque cursor. Every push response's `authoritative.coins` now carries the tasks too. |
| Freezes (M2 step 9) | `POST /streak/freezes` needs `Idempotency-Key`: engine `buyFreeze` (50 coins, at most 2 held). A retry with the same key returns the first result; the same key on another purchase gets 409 `idempotency_key_reused`. 409 `max_freezes_held` and `insufficient_coins`. |
| Themes (M2 step 10) | `themes`: `GET /themes`, `POST /themes/{theme}/purchase` (Idempotency-Key; Sunset 50, Royal Night 100, engine-spec §12.4 rule 4), `PUT /themes/selected`. Classic is always owned and is the default. 409 `theme_owned` and `theme_not_owned`. |
| Badges (M2 step 10) | `badges`: `GET /badges` lists every badge in contract order with `earnedAt` or null. Granted once each: `streak_7` with the streak week, `no_spend_hero` at 8 standing no-spend marks in a cycle (a cleared day never counts, CL 75), `goal_achiever` at a goal's 100%, `saver_10k` at ₹10,000 of net deposits. |
| Goals (M2 step 6) | `goals`: `GET/POST /goals`, `PATCH/DELETE /goals/{id}`, `GET/POST /goals/{id}/deposits`.<br>• the emergency fund is created only on request, opening at the quiz's emergency-fund amount; at most 5 active custom goals (409 `goal_limit_reached`)<br>• deposits and withdrawals need `Idempotency-Key`; a withdrawal above the saved amount gets 422; a date outside the current cycle gets 409 `cycle_closed`<br>• milestones 25/50/75 on first crossing only, with the engine's ₹2,000 floor; +coins for the first goal<br>• at 100%: achieved, the `goal_achiever` badge and the goal reward when `goalRewardCheck` passes (30 days, ₹2,000, 4 deposit days, balance updated within 7 days, 1 a month)<br>• deleting a goal or lowering its target reverses its milestone and reward coins earned in the last 30 days and still unspent (CL 34)<br>• each deposit is a read-only `goal_deposit` entry in the pull stream<br>• an emergency-fund deposit or deletion re-runs the assessment, with E = the goal's saved amount (PRD §4.10 rule 9)<br>• goal and deposit stamps strictly increase per user (under the user lock), so list order and replays never depend on a random id |
| Bills (M2 step 7) | `bills`: `GET/POST /bills`, `PATCH/DELETE /bills/{id}`, `POST /bills/{id}/paid`, `POST /bills/{id}/skip`.<br>• which due date a bill is on follows the owner's ruling below (`bills/occurrences.ts`, pure, for the M3 reminder jobs too); due day 31 is the last day of a short month<br>• mark paid: a spend in the bill's category with source `bill`, or a `card_bill_payment` record that leaves the balance alone (AC 10); the amount, category and date can be changed; 409 `bill_already_settled`<br>• the date must be in this cycle or the late-entry window (409 `cycle_closed`); needs the tracker (404 `tracker_not_set_up`)<br>• a bill spend clears that day's no-spend mark and its coins (CL 70); a card payment doesn't<br>• `Idempotency-Key`: the entry id is derived from the key (UUID v8 from a hash), so a retry returns the first result and the key on another body gets 409, with no key store<br>• `PATCH` changes only the fields sent (the contract's partial body fills in defaults)<br>• list: unpaid first, then by due date<br>• `GET /tracker/summary`: unpaid bills due from the cycle start to the next salary day come off left until salary (PRD §6.18 rule 6) |
| Statements (M2 step 8) | `statements`: `POST /statements`, `POST /statements/{id}/apply`, `GET /statements`, `DELETE /statements/{id}/data`, following the owner's rulings of 2026-12-12 below.<br>• upload: the statement tick with the live version on every upload (400 `consent_required`, `consent_version_outdated`); a file without `%PDF-` in its first 1024 bytes gets 422 `statement_not_pdf` (the parser's own check); over 10 MB gets 413 `statement_too_large`. Neither calls the parser, and a request far over that is cut off while it is still arriving (Hono `bodyLimit`, already a dependency)<br>• 5 parse attempts an IST day, failures included (429)<br>• each attempt stores a `statement_processing` grant and an audit row: `parsed` (bank, period, months, transaction count, pattern) or `failed` with the parser's code<br>• the PDF goes from memory to WS5's parser (`statements/parser.ts`, `POST /v1/parse`, 30 s timeout, `X-Request-Id`; an identity token from the metadata server for an https URL) and is never written; the password and statement text never reach a log<br>• the parser's refusals become 422 `statement_*` (413 for `too_large`) with its own message; a parser that is down or answers outside its contract gets 503<br>• the preview: the pattern, the found salary, bills and closing balance, and this cycle's spend debits with `likelyDuplicate` (not stored)<br>• apply: only the ticked items, in one transaction, once (409 `statement_already_applied`). Bills must be ones the statement found (400); spends must be in the CL 63 window (400). With no tracker, a ticked salary and balance set it up (+50 coins, the first plan); without them it's 400. With a tracker, a different salary is a salary change, a different day waits for the next cycle, and a ticked balance is a new base with source `statement`<br>• statement spends are expenses with source `statement`; each clears its day's no-spend mark (CL 70)<br>• delete data: its bills are deleted, its spends get tombstones with a new `change_seq` (so phones drop them on the next pull), the row becomes `data_deleted`, and the audit fields stay. Repeats are no-ops. `tracker/service.ts` now exports `setUpTracker`, `changeSalary`, `changeSalaryDay` and `setBalance` for this; `saveTrackerProfile` and `updateBalance` use them |
| Referrals (M2 step 11) | `referrals`: `GET /referrals`, and the decision at the friend's tracker setup (`qualifyReferral`, called from `tracker`'s setup, so a statement apply that sets up the tracker runs it too). Owner's rulings of 2026-12-14 below.<br>• the friend's facts for the engine's `referralCheck`: the phone is new unless WS2's fraud markers hold its `phone_hmac`; the device is new unless another account has a `devices` row for the install or a marker holds it; attestation is the active device's stored verdict, and only `passed` passes<br>• all pass: 100 coins to the inviter, award key `referral:<id>` (engine `earn`, 5 a calendar month) → `rewarded`; past the month's 5 → `not_eligible` with `monthly_cap`, never paid later (RF-3)<br>• phone or device seen → `not_eligible` at once, with its flags; otherwise (attestation failed or missing) → `pending_review`<br>• Squad Builder at 3 friends who passed every check (rewarded, approved, or past the cap)<br>• `GET /referrals`: code, link `https://paisaroll.com/r/{code}`, 100, this month's referral earns, and counts: Joined (everyone who signed up with the code), Finishing setup (no tracker yet, or held), Rewarded, Not eligible (failed, rejected, or past the cap)<br>• for WS10's A-07: `referralsForReview(db, { limit, after })` (held, oldest first; `createdKey` for a keyset cursor) and `decideReferral(tx, deps, { referralId, decision, reason, staff }, today)` inside WS10's audited transaction: approve pays if the month has room (`rewarded`), else `approved` with `monthly_cap`; reject → `rejected`; not held → 409 `version_conflict` (interim for `referral_not_pending`)<br>• an inviter whose account is erased gets no referral row |
| Skip path set-aside (PRD §6.18 rule 5) | `GET /tracker/summary` with no plan this cycle: each active custom goal with a target date sets aside the engine's `monthlyTarget`, from what was saved before the cycle and counted from the cycle start (or the goal's creation, if later), less this cycle's net deposits, floored at ₹0 per goal (`goals.customGoalSetAside`). Once the quiz makes a plan, the plan's rule applies. |
| 5 Tests | Domain integration tests (54 in M1; M2 adds `rewards.test.ts`, `goals.test.ts`, `bills.test.ts` and `statements.test.ts`, which runs a fake parser on `node:http` speaking WS5's wire format) in `apps/api/test/integration/domain/`, on Testcontainers Postgres 17 with `expectContract` on every response:<br>• an IDOR case for every new route (WS2's authz matrix already covers 401)<br>• the sync suite: replays, every conflict rule, concurrent pushes with pulls running at the same time and a complete cursor, 410s, the date window, clock skew<br>• the engine-spec §17.8 vectors S-9, S-10 (both sets), S-11 and S-12<br>• a no-score recorder (testing §2.2) on every response a domain test reads<br><br>Unit tests in `test/unit/engine-follow-ups.test.ts`: the engine's `eating_out` bucket, `entryDateStatus` on vectors T-10 to T-15, T-5a and T-5, and a salary change. These were the Q1 `it.fails` tests; they became normal tests when WS1's code landed. |

Evidence for M2, run after the last change (`dba0dd3`):

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  41 passed (41)
@paisaroll/api:test:       Tests  614 passed (614)
 Tasks:    4 successful, 4 total
$ pnpm exec prettier --check apps/api docs/plans/status/WS-6.md
All matched files use Prettier code style!
```

Mutation checks:
- M2 referrals (`referrals.test.ts`, 12 tests), each run once and restored:
  - no call from tracker setup: 8 tests red
  - every failed check held for review (no "certain" split): the 4 repeat-phone and repeat-device tests red
  - no Squad Builder grant: the RF-3 test red
- M2 set-aside: computing the monthly saving from today's saved amount (the rejected option) gives ₹1,334 for ₹1,500 and turns the test red.
- Removing the `change_seq` bump on update and delete turns the tombstone test red.
- The S-9 vector caught a real bug: `best` dropped when a run broke inside the close window. It is fixed in `5bd2b41`.
- Each `it.fails`, run once as a normal test, fails for its stated reason:
  - `eating_out` isn't in `CATEGORY_IDS`
  - `entryDateStatus` isn't a function
  - T-5a's credit is skipped
  - both credits use the old salary

- M2: the deposit replay test (two deposits in one instant, the second crossing 25%) fails before goal and deposit stamps were made strictly increasing per user: the retry picked up the other deposit's milestone.

- M2: the bills edit test fails when `PATCH` applies every parsed field: a rename resets `repeatsMonthly`, `remind` and `category` to the defaults.

- M2 statements, each turning exactly its own test red:
  - dropping the found-bill check
  - dropping the no-spend clear
  - before the PDF check, a non-PDF reached the parser and answered 200
  - with the inner 10 MB check loosened, the 12 MB upload is still refused with the request cap on, and gets through with it off

Commits: M1 `a506f26`, `b3aab76`, `5bd2b41`, `0fd2d1b`, `3a4a3e8`; M2 `82257c8` (coins, freezes, themes, badges), `4b439e3` (goals), `3d93cfe` (bills), `b4f306c` (statements), `3119704` (WS2's real deletion for under 18, `version_conflict`), `58769c0` (non-PDF statements refused before the daily count; WS2's consent fields). `main` merged in at `ad74cdc`, `2e03e4a` (WS2's platform M2, WS10's admin console) and `5ff2d20` (`version_conflict`), all 2026-12-14. M2 finished in `dba0dd3` (referrals, skip-path set-aside) after the fast-forward to `main` `f622ab5`. The run above is on `58769c0`, after those merges; the api suite now includes WS2's tests.

### M3 item 12: insights (2026-12-15)

Built in `insights` (`fd52f40`), on the previous session's data layer `insights/facts.ts`:

| Route | What |
|---|---|
| `GET /insights/money-type` | The engine's `moneyType` for this cycle so far. While locked, `spendsNeeded` and `daysNeeded` are the engine's `MONEY_TYPE_CONFIG` (10 spends, 15 days, SH §12.7 step 1) less what the engine counts: from the cycle start, or the tracking start if later. `history`: the types in `monthly_summaries`, newest first, at most 6, cycles with no type left out; the last 2 also feed step 4 ("3 months in a row"). Empty until cycle-close exists |
| `GET /insights/report-card?cycle=` | The engine's `reportCard`. A closed cycle is graded against the 3 full cycles before it; a full cycle is one tracked from its first day, so a setup on a salary day counts (GR-1) and a short first cycle doesn't (GR-1a). An open cycle never counts the setup cycle (CL 73: salary days count from after setup), so no grade shows before the 4th salary day (CL 32; PRD §8.12 AC 4). A closed cycle with a stored `monthly_summaries.report_card` returns that card, read as the contract's `ReportCard` (CL 63); until the close runs, it is graded as it closed |
| `GET /insights/daymap?cycle=` | The engine's `dayBand` for each day: against the cycle plan's daily plan (`dailyPlanOf`, R10), or the fixed bands without one (CL 74). Only standing "No spend today" marks (CL 70). Days after today are `future`. Also the biggest day, no-spend days, last cycle's (null in the first tracked cycle) and weekday averages |
| All three | `?cycle=` must be a cycle `GET /cycles` lists, otherwise 404 `not_found` (as `GET /cycles/{start}/entries`); a malformed date is 400. Report card and day map answer 404 `tracker_not_set_up` before setup |

`facts.ts` changes from the draft: `pastFullCycles` now counts a cycle that starts on the setup day (the draft skipped it, which breaks GR-1); `cycleFacts` takes today and works out `asOf`; it adds `dailyPlan`. The draft's `loggedDaysIn`, days logged, top category and top goal name are removed: no route used them yet, and the monthly read will build and test them.

Tests: `test/integration/domain/insights.test.ts`, 9 tests, with `expectContract` and the no-score recorder on every response: the 404s and cycle checks; money type locked counts, unlock and IDOR; history and "in a row"; GR-1 (3rd salary day building the baseline; on the 4th, the closed cycle graded against the setup cycle and this cycle so far); GR-1a; a stored card and IDOR; DM-1 with no plan (bands, today, future, a cancelled mark, weekday averages); R10 at its edges (₹354 and ₹355, ₹887 and ₹888 against ₹354.83 a day; a rent-only day is light), a past cycle, last cycle's no-spend days and IDOR.

Mutation checks, each run once and restored, each turning exactly its own test red:
- the setup cycle never counted (the draft's rule): GR-1
- no open-cycle rule: GR-1
- cancelled marks counted: DM-1
- days with nothing logged averaged as ₹0: DM-1
- the stored card ignored: the stored-card test
- no daily plan: the R10 test

Evidence, run on `fd52f40`:

```
$ pnpm install --frozen-lockfile
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force --concurrency=2
@paisaroll/api:test:  Test Files  47 passed (47)
@paisaroll/api:test:       Tests  758 passed (758)
 Tasks:    4 successful, 4 total
$ pnpm exec prettier --check apps/api docs
All matched files use Prettier code style!
```

Left in item 12:
- `GET /insights/summary`: not built. Its `tiles` need the engine's insight pool, which doesn't exist: how a tile is scored (engine-spec §13.3 rule 1; §19 G9 leaves tile strength open), "never the same insight two cycles in a row" (nothing in `packages/db` stores the tiles shown), merchant group (no merchant field or grouping rule) and subscriptions (§19 G12). The contract's empty `tiles` is right only below 10 spends, so sending it always would wrongly show "Add a few more spends". `goalTip`: the engine's `goalTip` exists, but which goal it is for (the emergency fund or one of up to 5 custom goals) and which monthly saving it starts from aren't defined. The other parts (buckets, saved, Roll, vs last cycle) can come from `facts.ts` once these are decided.
- `GET /insights/today`: needs the engine's pool with cooldowns (PRD §8.11 rules 2–3; the 7-day cooldown is Proposed; the early pool isn't in the engine).
- `GET /insights/monthly-read` and `/insights/monthly-reads`: wait for cycle-close, which makes and stores the read.
- `POST /parser/corrections`.
- The cycle-close draft (`closePlan` in `plan`, `outdatedDuring` in `tracker`) is not committed. It is kept in the stash "ws6 cycle-close draft: closePlan, outdatedDuring" for brief item 14.

Proposed in item 12 (needs sign-off):
- The report card's open and closed rules above, which reconcile GR-1 with PRD §8.12 AC 4. Counting the setup cycle for an open cycle too would show a "so far" grade on the 3rd salary day after a setup on a salary day.
- A weekday's average is over its days with data (a spend or a standing mark): a day with nothing logged is unknown, not ₹0 (product rule 2; CL 33). A weekday with no such day shows ₹0, because the contract's `averagePaise` can't be null. Half-up to the paisa.
- The engine's unlock counts days from the cycle start, so the money type is locked again for the first 14 days of every cycle. Should `current` show the last closed type until then?
- With no tracker the money type answers 200, locked at 10 spends and 15 days: the contract lists no 404 for it.
- Money type history is newest first.
- Until cycle-close stores a cycle's category map, a closed cycle uses today's map (categories §5 rule 3), and earlier cycles are walked back with today's salary day.
- Cycle-close must store the contract's `ReportCard` body in `monthly_summaries.report_card`.

### Edits to shared files

| File | Edit |
|---|---|
| `apps/api/src/app.ts` | One import and one mount line each for `assessment`, `plan`, `tracker`, `categories`, `entries` and `streaks` (M1), and `badges`, `coins`, `themes`, `goals`, `bills`, `statements` and `referrals` (M2), and `insights` (M3). |
| `apps/api/package.json`, `pnpm-lock.yaml` | Added `"@paisaroll/engine": "workspace:*"` (a workspace package, not a new external dependency). |

## M3 item 16: privacy hooks (2026-12-15)

**DONE_WITH_CONCERNS.** Branch `ws6/privacy-hooks`, cut from `main` at `ad8896c`. Commits: `ade3b88` (the hooks and their tests), `a60b8c4` (integration edit in WS2's files). Not merged, not pushed.

**What I found first.** WS2's `privacy-requests` job already erased and exported WS6's tables inline, in `modules/privacy/erasure.ts` and `export-document.ts`. It left no hook. This item moves that domain part into WS6's code (brief item 16; architecture §5 rule 4: a module writes only its own tables). The output stays the same, apart from one added field (below).

| Part | What |
|---|---|
| `eraseUserDomainData(tx, userId)` | `modules/domain-privacy/erase.ts`. Runs inside the caller's transaction. Deletes the user's rows in all 24 WS6 tables that have a `user_id` (retention §3.2, §7.3). Goal milestones and bill months go with their goal or bill (`on delete cascade`). The internal score goes with its assessment row. `referrals` is kept on both sides; only `coin_entry_id` is nulled where it pointed at this user's coins, so the other side keeps its history and coins (§3.2, owner 2026-12-14). Idempotent |
| `exportUserDomainData(db, userId)` | `modules/domain-privacy/export.ts`. Returns the domain sections of `paisaroll-data.json` (retention §8), field by field, moved unchanged from WS2's builder. One addition: each statement row now has `fileDeletedAt`, part of the audit row in §3.2. Never `assessments.internal` or `monthly_summaries.money_type_proof`. Referrals carry only status, attribution and date. `LEVEL_EXPLAINED` moved here with the money identity section; it is still PROPOSED (WS2's wording) |
| Guard lists | `DOMAIN_ERASED_TABLES`, `DOMAIN_EXPORTED_TABLES` and `DOMAIN_NOT_EXPORTED` (`sync_events`, with WS2's reason). WS2's `ERASED_TABLES`, `EXPORTED_TABLES` and `NOT_EXPORTED` are built from them, so WS2's guard tests pass unchanged |
| Integration edit (`a60b8c4`) | `privacy/erasure.ts`: the job writes fraud markers, then calls `eraseUserDomainData`, then deletes the platform rows (`user_moments`, `sessions`, `devices`, `entitlements`) and pseudonymises `users`. `privacy/export-document.ts`: spreads `exportUserDomainData` after `profile`. It keeps the platform sections (moments, consents, devices, Plus, privacy requests, processors). No WS2 test changed |
| Not touched | `parser_corrections`: it has no user link (consents §4.4). Purges while an account is active (tombstones after 90 days, the notification log after 90 days) are jobs, not erasure |

**Tests** (`test/integration/domain/privacy-hooks.test.ts`, 10, Testcontainers Postgres 17). The fixture fills every WS6 table for one user. It uses routes for the quiz, tracker, balance, sync, no-spend, category map, goal and deposit, bill paid, freeze and theme. It writes the M3 tables (check-ins, monthly reads, notifications, insights) and the statement row directly. The user has an inviter and an invited friend, each with data of their own.
- Erasure: the WS6 tables come from the migrated database (every table with a `user_id`, less WS2's), not from the code under test. Each one is non-empty before and empty after. The other two users' rows don't change, and neither do the users row, consents, devices or sessions. A guard checks the database list against `DOMAIN_ERASED_TABLES`. Referral rows and the coin links: checked. Idempotence: checked.
- Export: every section holds the user's data. `assertNoScoreNames` runs over the whole result. No value from `assessments.internal` and no `internal` or `moneyTypeProof` key appears (the fixture's proof holds a `steadyScore` key). No inviter or friend id or name appears. A guard checks that every erased table is exported or has a reason.
- Wiring: the file built by `buildExportDocument` carries each domain section exactly as the hook returns it. This test was red before the edit (`fileDeletedAt`). `eraseDueAccounts` erases every WS6 table and handles the referrals.

Mutation checks, each run once and restored:
- no referral coin nulling: 3 tests red
- `insight_impressions` left out of the erase list: 3 tests red (this first stayed green, while the test read the list from the code; the test was fixed to read the database)
- `internal` added to the export: the no-score test red
- a friend id in the referrals: 2 tests red
- the job without `eraseUserDomainData`: my wiring test and WS2's erasure test red
- the file without the domain sections: my wiring test and 2 of WS2's export tests red

Evidence, run after the last change:

```
$ pnpm install --frozen-lockfile        # Lockfile is up to date
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force --concurrency=2
@paisaroll/api:build: built dist/{server,admin,worker,migrate,jobs}.js
@paisaroll/api:test:  Test Files  47 passed (47)
@paisaroll/api:test:       Tests  759 passed (759)
 Tasks:    4 successful, 4 total
$ pnpm exec prettier --check apps/api docs
All matched files use Prettier code style!
```

**Open questions (item 16):**
1. **Ownership.** WS2 built the domain erasure and export on purpose (WS-2 status: "New user-linked tables must go in the erase or keep list in `modules/privacy/erasure.ts`… That is deliberate"). This item moves them to WS6. WS2 and the orchestrator should confirm. To drop the move, drop both commits together: `ade3b88` on its own would duplicate WS2's code.
2. **New folder.** `apps/api/src/modules/domain-privacy/` isn't in my brief's owned paths. The hooks span most of WS6's modules, from assessment to notifications, so none of the existing folders fits. The orchestrator could add it to the brief or name another place.
3. **`statements.file_deleted_at` is never written.** The column exists (migration 0003, my request 2), but `statements/service.ts` doesn't set it when the parse returns (retention §5 rule 4). The export shows `null` until it does. That is a fix in the statements module, out of this item's scope; I can make it next.
4. **The statement's consent id.** §3.2 lists it in the audit row, but it is left out of the file: the consent history in the file carries no ids, so on its own it would mean nothing to the user. Confirm.
5. `EXPORT_FORMAT_VERSION` stays 1 after adding `fileDeletedAt`, which only adds a field. WS2 owns that constant.

**Question 3 fixed (2026-12-15, `552bfe1`):** every upload that reaches the parser now sets `statements.file_deleted_at` as the parse returns, whether parsed, refused or with the parser unavailable; the new test in `statements.test.ts` was red first.

## M3 item 14: salary-credit and cycle-close jobs (2026-12-15)

Module `modules/cycle-close`, job files `jobs/salary-credit.ts` and `jobs/cycle-close.ts`, registered in `jobs/registry.ts`.

| Job | What it does |
|---|---|
| `salary-credit` 00:05 | Users whose salary date is today (salary days 29–31 on the last day of a short month), not `deletion_scheduled`. The engine's `currentBalance` already decides credited or skipped, so the job records a credit as a read-only `salary` entry (source `system`, id derived from user and date, so a re-run inserts nothing), or sets `outdated_reason = salary_not_credited`. The amount is the latest salary edit saved before that day (§11.3 rule 3). |
| `cycle-close` 00:10 | Same users. In one transaction per user: the salary step first (**PROPOSED**: in place of the per-user marker, so a slow 00:05 run can't leave a cycle closed before its salary); `closePlan` (D5: Roll spent, closing, excess); cycle coins; `reassess(..., 'cycle_close', { rollOpening: rollClosing })`; `ensureCurrentPlan` for the new cycle (opening = the closed plan's closing); the `monthly_summaries` row (actuals, category map, locked money type and report card from `cycleFacts`, days logged, no-spend days, identity before and after, selected theme, `lateEntriesUntil` = salary day + 6). An existing summary makes a re-run return early. |

- Cycle coins: `lifestyle_within_plan` when `lifestyleOverspend = 0` and the cycle has at least 10 expenses (**PROPOSED**, WS1-34; `CYCLE_CLOSE_POLICY` in `core/policy.ts`); `balance_fresh` when `outdatedDuring` (from the stash draft, now in `tracker/service.ts`) finds no outdated day from the cycle start, or tracking start if later. Award keys `<reason>:<cycle start>`.
- Not done: a pending salary-day change (`next_salary_day`) is left unapplied. It needs a stored cycle start, which changes data shape (open question Q27). The salary-day push is not built yet.
- `balanceNow` takes `Pick<AppDeps, 'clock'>` so the jobs can call it.

**Tests** (`test/integration/domain/cycle-close.test.ts`, 9, Testcontainers Postgres 17): salary days 28–31 on 28 February; credit at 00:00 and not at 23:59, twice with one entry; the skip path and its outdated reason; `deletion_scheduled` left out; close once (run twice) with D5 on the plan, the next plan's opening, the summary, one `cycle_close` assessment, both coins, user entries unchanged and `GET /cycles` reading the stored span; no `lifestyle_within_plan` after an overspend (Roll drawn to 0, excess recorded); no `balance_fresh` when stale; a mid-cycle joiner's summary.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  62 passed (62)
@paisaroll/api:test:       Tests  876 passed (876)
 Tasks:    4 successful, 4 total
```

## M3 item 12: monthly read (2026-12-15)

`GET /insights/monthly-read` and `GET /insights/monthly-reads` (`insights/monthly-read.ts`). A read is built from the summary the cycle close stored, so no new column is needed:

- Closed cycle: the report card and money type are the ones locked on salary day (CL 63). Spent, Biggest day, Top category and No-spend days, and the plan check, are worked out from the entries as they stand (engine-spec §13.7 rule 5, PROPOSED (engine) G27), so the read matches Insights after late entries. `inARow` counts back through closed cycles.
- Open cycle (no `cycle`, or the current one): "your month so far" from `cycleFacts`.
- Cards only with data: headline when something was saved or logged (the goal that took the most money is named); numbers when there is a spend; report card always ("building your baseline" before the 4th salary day); money type once unlocked; next month when the quiz is taken, with `levelChange` only when the level rose on salary day.
- A late entry accepted for the just-closed cycle (`late_closed`, CL 63) sets `updatedWithLateEntries` on that cycle's summary, after the event is applied (`entries/sync.ts`).

**Tests** (3 more in `cycle-close.test.ts`): so far before the close; a closed read with the money type equal to Insights' (PRD §8.12 AC 3), then a late spend that updates the numbers and the note but not the grade or type; IDOR and a cycle before tracking (404).

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  62 passed (62)
@paisaroll/api:test:       Tests  879 passed (879)
 Tasks:    4 successful, 4 total
```

## M3 item 13: weekly check-in (2026-12-15)

Module `modules/checkins`, job `jobs/weekly-checkin.ts`. `GET /checkins/current`, `POST /checkins/{id}/complete`.

- The first check-in is made on the first `GET /checkins/current` once the streak is 7 (PRD §9.6 rule 1), for the 7 days ending today. It lasts until the first Sunday 7 pm after its week (rule 1, "until the next").
- Job `weekly-checkin` (Sunday 19:00 IST, **PROPOSED** Q3, as in Terraform): one per tracker user who has had their first, not `deletion_scheduled`, for the week ending that Sunday, available for 7 days. Unique (user, week ending): a re-run, or the first's own Sunday, adds nothing. Any other day it does nothing.
- Cards are fixed when the check-in is made, each only with data (rule 3; **Proposed** content, rule 2): your week (days logged, streak); spending (this week; Lifestyle left this cycle, floored at 0); one win (goal deposits, else no-spend days, else a bucket within plan); try next (the first next step); coming up (up to 3 unpaid bills before salary, days to salary).
- Done: +10 coins, award key `weekly_checkin:<week ending>` (**Proposed**); 409 `checkin_already_completed`; 404 for another user's, or outside its window.
- `streakNow`, `closeRecentDays` and `trackerSummary` take `Pick<AppDeps, 'clock'>` so the job can use them. `bills` exports `unpaidBillsList`.

**Tests** (`checkins.test.ts`, 5): none before the streak, then the first with its cards and window; a bill in "Coming up"; Done once, 409, IDOR 404; the job on Sundays only, once per week, only after the first, and run twice; `deletion_scheduled` left out.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  63 passed (63)
@paisaroll/api:test:       Tests  884 passed (884)
 Tasks:    4 successful, 4 total
```

## M3 item 14: coins job (2026-12-15)

Job `coins` (01:00 IST, `jobs/coins.ts`): `closeAllStreaks` in `streaks` runs `closeRecentDays` for every tracker user who isn't `deletion_scheduled`, each in its own transaction under the user lock. So streak days close, held freezes are used for missed days and the weekly streak coins are paid for users who didn't open the app (brief item 9).

Not yet: the pushes these jobs feed (N13 freeze used, N16 money type ready, N17 coins expiring), and the `coin-expiry`, `bill-reminders` and `nudges` jobs. Their copy has placeholders (`{n}`, `{bill}`, `{date}`), and `PUSH_COPY` takes placeholder-free copy only. Next: fill them from the dedupe key at send time (for example `N07:<bill id>:<due date>`), so no column is added.

**Tests** (`coins-job.test.ts`, 3): weekly coins at 00:00 and 01:00 but not 23:59, for a user who logged 7 days and didn't open the app; a held freeze used for a missed day, run twice; `deletion_scheduled` left out.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  64 passed (64)
@paisaroll/api:test:       Tests  887 passed (887)
 Tasks:    4 successful, 4 total
```

## M3 items 14–15: bill reminders and push placeholders (2026-12-15)

- Job `bill-reminders` (10:00 IST, `jobs/bill-reminders.ts`, `notifications/bill-reminders.ts`): N08 for each bill due today and N07 for each due in 2 days, only for bills with `remind` on and an unpaid occurrence, users not `deletion_scheduled`. Dedupe key `N07|N08:<bill id>:<due date>`, so a re-run plans nothing. Sent at once (10:00); class T, so the dispatcher's rules decide the rest.
- Placeholders (`notifications/params.ts`): when a push is sent, `{bill}`, `{date}` and `{id}` are read from what its dedupe key names, so no column is added. A bill paid, skipped, deleted or muted by then is `skipped` / `not_relevant` (G5). A placeholder with no value fails as `missing_param`. The rupee check (G2) runs on the filled text, so a bill named with an amount is refused (P-BillEdit already says the name appears in reminders).
- N07 and N08 copy is notifications §2.2 word for word, in `PUSH_COPY`; the deep link is `paisaroll://bills/{id}`.
- `bills` exports `billsDueOn` and `unpaidBillName`.

**Tests** (`bill-reminders.test.ts`, 4): N07 two days before, planned once and sent with name, date and link; N08 dropped after Mark paid; none with reminders off or for `deletion_scheduled`; a name with an amount refused.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  65 passed (65)
@paisaroll/api:test:       Tests  891 passed (891)
 Tasks:    4 successful, 4 total
```

## M3 item 15: the remaining pushes and jobs `nudges`, `coin-expiry` (2026-12-15)

Producers are in `notifications/producers.ts`; each job plans rows and the 5-minute dispatcher sends them. Every producer leaves out `deletion_scheduled` users and is idempotent through its dedupe key.

| Push | Planned by | Key | When | Checked again at send (G5) |
|---|---|---|---|---|
| N12 daily log reminder | new job `nudges` (every 15 min): users whose `daily_time` (default 21:00) is this slot, `daily` on, nothing logged today | `N12:<day>` | the slot | still that day and still not logged; `{n}` = the closed streak, v3 only when it is 2 or more, else the next variant |
| N13 streak freeze used | job `coins` (01:00), after the streak close: yesterday's outcome is `frozen` | `N13:<day>` | 9:00 | the day is still frozen (a late entry may have logged it); `{n}` = the streak |
| N14 check-in ready | job `weekly-checkin` (Sun 19:00): each new weekly check-in. The first one is made in the app, so no push | `N14:<week ending>` | at once | not done, still open; `{id}` for the link |
| N16 money type ready | job `coins`: the first night the type is ready as yesterday stood | `N16:first` | 19:00 | — |
| N17 coins expiring | new job `coin-expiry` (02:00): lots expiring in 25–30 days (30 days, with a 5-day catch-up within §1.2's 25-day floor) | `N17:<expiry date>` | 10:00 | still ≥ 25 days before expiry, coins left; `{n}`, `{date}` |
| N09 / N10 salary day | job `cycle-close` (00:10), after the close: N10 when the balance is outdated, else N09 | `salary_day:<day>` (one key for both) | 9:00 | merged with the monthly read when the closed cycle has one (§3): `{month}` is the month the cycle's middle day falls in (Proposed), the link `paisaroll://monthly-read/<cycle start>`; the level-up wording when the identity rose |

- Copy is notifications §2 and §3 word for word. `PushCopy.alternates` holds the §3 merged texts; the params pick one with `copy`. The dispatcher now passes over a variant whose placeholders can't be filled (N12 v3).
- Job `coin-expiry` also writes the `expire` rows (`coins.expireCoins`, engine `expireDue`): what is left of each lot whose date has come, award key `expiry:<lot id>`, so it happens once.
- `streaks` exports `loggedOn`; `cycle-close` exports `salaryDayUsers`; `coins` exports `expireCoins` and `coinsExpiringOn`.
- All nine jobs now have handlers.

**Tests** (`pushes.test.ts`, 13): N12 at the default slot once, the user's own time and switch, `deletion_scheduled` left out, dropped after a log, v3 with a streak and v4 without; N13 at 9 am once; N16 on the first ready night only; N14 for a weekly check-in with its link, none for the first, dropped once done; N17 at 30 days with count and date; expiry rows once, balance and history; salary day merged (N09), outdated (N10), and first salary day with no read.

**Two existing tests changed with the owner's OK (2026-12-16):** `notifications-dispatch.test.ts` "fails a kind it has no copy for" and "gives the last free slot to the higher rank; a kind with no copy takes none" used N12 and N16 as kinds with no copy; both have copy now, so they use N15. N15 ranks 9, so the second test no longer shows a high-rank kind with no copy being passed over.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  67 passed (67)
 Tasks:    4 successful, 4 total
```

## M3: parser corrections route (2026-12-16)

- `POST /parser/corrections` (`modules/parser`): 403 `consent_required` unless the latest `parser_improvement` consent is granted; stores each phrase lower-case with single spaces, the category and the engine version, with no user link (consents §4.4). The contract already refuses digits and @. Mounted in `app.ts`; the authz matrix covers it automatically.
- `test/integration/domain/parser-corrections.test.ts` (3 tests): 403 until allowed and after withdrawing, 202 stored lower-case with no user link, 400 for digits or @. Passing in the 67-file run above.
- Concern for WS2: `currentConsents` picks the latest row by `createdAt` only, so a grant and a withdrawal stored in the same millisecond can come back in either order.

## M3: insights summary and today's insight (2026-12-16)

`GET /insights/summary` and `GET /insights/today` are mounted (`insights/summary.ts`, `today.ts`, `pool.ts`). Every contract route is now mounted. Shown insights are recorded in the existing `insight_impressions` table, so the data shape does not change.

| Rule | Built as | Label |
|---|---|---|
| Header change | Spend so far against the cycle before over the same number of days; null in the first cycle or when last cycle had no spend | PROPOSED |
| Tile strength (engine-spec §19 G9) | Observed ÷ its line: category jump ÷ 15%, vs usual ÷ 15%, biggest day ÷ average spend day, no-spend days ÷ last cycle's (or the count), days of work ÷ 1 day. Saving news first (PRD §8.11 rule 4), then strength | PROPOSED |
| "Usual" | The same number of days into each of 3 earlier full cycles (D-14); none until there are 3 | PROPOSED |
| Tiles, no repeat | A key shown as a tile in the cycle before is left out. Only reads of the current cycle are recorded | SH §12.6 |
| Home | One a day, the same all day, never yesterday's; 7-day cooldown (`INSIGHT_POLICY.cooldownDays`); when everything is resting, the strongest that wasn't yesterday's | PRD §8.11 rule 3; fallback PROPOSED |
| Early pool (under 10 spends) | Days to salary, streak, Roll left, next bill, goal progress (oldest active custom goal), emergency progress, in that order; each only when true | PRD §8.11 rule 2 (Proposed) |
| Goal share and goal tip | Against the oldest active custom goal; goal share is the top Lifestyle category's spend as a whole percent of the target, Home only; goal tip only for the open cycle | PROPOSED |
| Not built | Merchant group and subscriptions: entries hold no merchant name yet. `goal_tip` stays a summary field, not a Home insight | Open |

Tests: `insights-summary.test.ts` (8): 404/400 reads; the skip path; plan buckets, Roll and saving; tiles in strength order, goal tip, no repeat next cycle, closed cycle unrecorded, IDOR; today before tracking; early pool same-day, never yesterday, cooldown fallback; rotation to the goal and per-user picks (IDOR); main pool rotation and goal share values. API 915/915.

## Next

- Merchant group and subscriptions insights need a merchant on entries (a data-shape question for the owner). Q27 decides how a salary-day change is applied at the close.
  - Monthly read (engine-spec §13.7 rule 5, T-16, updated on `main` 2026-12-12; brief item 12): the api builds and stores the read and sets `lateEntries: true` after late entries, keeping the locked report card and money type. The engine returns only the recomputed facts.
- The brief's other WS1 follow-ups get their `it.fails` tests in the milestone that uses them: `goal_milestone`, `weekly_checkin`. The first grade on the 4th salary day and the day map are in the engine, so they are normal tests in `insights.test.ts`.

## Decided (owner, 2026-12-14)

| # | Ruling | Done |
|---|---|---|
| Referral counts | Joined is the total who signed up with the code; Finishing setup is those without a tracker yet or held for review; Rewarded and Not eligible are outcomes | `referralsOf` |
| Referral failures | Split by certainty: a phone or device seen before is Not eligible at once; a failed or missing attestation is held for support (A-07) | `qualifyReferral` |
| Monthly cap | Past the month's 5, a qualified friend pays nothing, now or later (RF-3), shows as Not eligible with `monthly_cap`, and still counts for Squad Builder | `qualifyReferral`, `decideReferral` |
| Skip path set-aside | A custom goal's monthly saving is fixed at the cycle start; this cycle's net deposits come off it | `customGoalSetAside` |

PRD §9.8, §6.18 rule 5 and journeys J9 need these rulings written in (orchestrator, request 7 below).

## Decided (owner, 2026-12-12)

| # | Ruling | Done |
|---|---|---|
| Statement data | Applied items only: keep the pattern summary and what the user ticks (salary, bills, today's balance, the optional this-cycle spends). Past transactions are never stored. CL 47, PRD §6.14–6.15 and consents §4.9 need the wording (orchestrator) | Only the pattern and the found bill keys are kept; no transaction is stored |
| Statement with no tracker | Apply sets up the tracker from the statement's salary day and the ticked balance (+50 setup coins and the first plan, like P-Setup); salary and balance are then required | `applyStatement` → `setUpTracker` |
| Upload cap | Every parse attempt counts toward the 5 a day, including wrong-password and failed attempts. Refusals before parsing (no tick, over 10 MB, not a PDF) don't count | The tick, size and PDF checks come first; `enforceLimit` just before the parser call |

## Decided (owner, 2026-12-11)

| # | Ruling | Done |
|---|---|---|
| Bills | A bill shows its next due date and can be marked paid early (from N07). Paid shows until that date passes, then next month's appears. A missed date shows "Not marked paid yet" until the next one arrives. This replaces PQ-29's proposal ("reset at the next due date"); PRD §6.16 and PQ-29 need updating (orchestrator) | `bills/occurrences.ts`, unit-tested |

## Decided (owner, 2026-12-10)

| # | Ruling | Done |
|---|---|---|
| Q1 | `it.fails('… [WS1 follow-up: …]')` pointed at the engine function itself. When one turns red, make it a normal `it` and delete the matching shim code in the same commit | Done, and all 4 are normal tests since WS1's merge (`d45d785`) |
| Q2 | One labelled temporary shim holding only decided behaviour, tested with T-10 to T-14 | The shim was deleted after WS1's merge; the api now uses the engine's `bucketOf`, `entryDateStatus`, `LATE_ENTRY_DAYS` and `ENGINE_VERSION` |
| Q3 | A spend dated on a marked day (that day or a CL 63 late entry) clears the mark and reverses its no-spend coins under CL 34; the streak day stays | Built; tests cover the same day, a late entry in the closed cycle, and a partial reversal |
| Q4 | 422 `under_18`, save nothing, call a named `requestDeletion` hook | `assessment/deletion-hook.ts` re-exports WS2's `requestDeletion` (2026-12-14); the test checks the audit row, `deletion_scheduled` and the next call's `session_revoked` |

## Open items

- New assessments are stamped with engine version `0.2.0`, up from `0.1.0`. Rows already saved keep `0.1.0`.

## Open questions (Proposed behaviour built as labelled code, needs sign-off)

M2, referrals and set-aside (2026-12-14):
- The referral row is written at the friend's setup, not at sign-up (WS2 records only `referred_by`), with `attribution` `typed`: the sign-up contract doesn't say how the code arrived (request 8).
- A device is "seen" if any other account, active or not, has a `devices` row for the install. A friend with no active device at setup counts as a seen device.
- An inviter whose account is erased gets no referral row; one waiting for deletion is still paid (the deletion can be cancelled).
- Approving a held referral for an erased inviter marks it `approved` and pays nothing.
- The set-aside counts a goal created mid-cycle from its creation day, and a goal with no target date sets nothing aside.
- The referral review list shows only `pending_review` rows. A-07's "monthly count" signal (WS10's `referrerMonthCount`) isn't exported yet.
- N18 (friend joined) and N19 (reward) pushes come with M3's notifications.

M2:
- Statements:
  - "This cycle's spends" are the parser's `spend` debits from the cycle start to today. The cycle is the tracker's or, with no tracker, the found salary day's; with neither there are none.
  - `likelyDuplicate`: a live expense of the same amount within 1 day (`statements/policy.ts`).
  - A parser outage (503) still uses up one of the day's 5 attempts and stores a `failed` row with `parser_unavailable`, because the ruling counts every attempt. Say if outages shouldn't count.
  - Apply with nothing ticked still marks the statement applied.
  - Only the found bill's key is checked; the user may change its name, amount, day and category before applying.
  - A ticked salary day equal to the current one cancels a pending salary-day change, as in P-Setup.
  - Statement spends don't count for the streak (server-made, like M1's rule).
  - "Delete data" keeps a salary or balance the statement set: they are the user's own answers now. On a statement never applied it still marks it `data_deleted`, and a later Apply gets 409 `statement_already_applied`.
- Bills:
  - A due date counts as settled when a paid or skipped row falls after the due date before it, up to it, so a payment made before a due-day edit still covers that month.
  - A one-off bill keeps its single due date and stays listed.
  - The bill spend's note is the bill's name; like other server rows, it's read-only on the phone.
  - Missed bills from earlier in this cycle still count in left until salary; earlier cycles' don't.
  - A bill spend doesn't count for the streak (server-made, like M1's rule).
- Coin tasks (`coins/tasks.ts`): up to 4, in this order: tracker setup and first goal (only until earned), streak week (progress `current % 7` of 7), no-spend day and referral (this month's standing earns against the monthly cap; hidden once full). A task earned today shows `earned`.
- Emergency fund (`goals/policy.ts`): the target steps up from 1× to 3× to 6× monthly salary above the opening amount; reaching 100% of a step moves to the next one, and only the 6× step completes the goal. Milestone coins are paid once per goal, not once per step. With no known salary, creating it gets 409 `quiz_not_taken`. Its target and name can't be edited (400).
- A custom goal edited so that saved ≥ target becomes achieved with no coins and no badge (the reward needs a deposit).
- An achieved goal refuses deposits with 409 `goal_not_active`.
- With no tracker, a deposit may only be dated today.
- ₹10K Saver counts net deposits on goals that aren't deleted.
- `goalRewardCheck` still returns `balance_below_goal`; the api ignores it, because engine-spec D-23 and CL 40 drop that check.

M1:

- Sync limits and clock rules: `entries/policy.ts`, all from offline-sync §6, §7 and §9.
- Refunds reduce their category's spend; investment entries are accepted (`ENTRY_POLICY`).
- `tracker.reserve_planned_investing` defaults to on.
- A salary-day change waits for the next cycle. The cycle-close job will apply it in M3.
- Streak details:
  - The day counts as soon as today is logged.
  - An entry deleted later still counts for the day it was logged.
  - Only phone-made expense and income entries count.
  - `freezesHeld` is capped at 2 even if a returned freeze would make it 3.
- Sync details:
  - An update or delete for an entity id the user doesn't own gets `invalid_entry`, not `gone`.
  - Edits and deletes need both the old and the new entry date to be inside the window.
  - A no-spend marker uses up one `change_seq` value so it has the contract's entity ref.
- `"No spend today"` follows the engine's rule (no expense that day). The contract text says "no entry".

## Added by others (with the owner's OK)

- **2026-12-15, coins (WS-10 R-5):** `adjustCoins` and `adjustmentByKey` in `modules/coins/ledger.ts`, exported from the module, for admin A-06. A grant is a `support_adjustment` earn that expires 12 months later, outside the habit cap; a removal is a `support_adjustment` spend, refused when it is more than the spendable balance. Both take the user lock and store the Idempotency-Key and `actor = staff:<id>`. Tested through `test/integration/admin-coins.test.ts`.
- **2026-12-15, referrals (WS-10 CC-1 C, under the orchestrator's rule for reads the contract defines):** `referralRowsOf(db, userId)` in `modules/referrals/service.ts`, exported from the module, for admin A-02's referrals tab. A read only: the user's referral rows as referrer and as friend, newest first, with status and flags, never the other person (`AdminUserReferral`). Tested through `test/integration/admin-user-tabs.test.ts`.
- **2026-12-20, referrals (WS-10 R-6, lane `ws10/admin-coins-staff`, `e283454`):** `referralErrors.notPending()` now answers 409 `referral_not_pending` (the contract's code since pass 3) in place of the interim `version_conflict`. The one assertion in `test/integration/domain/referrals.test.ts` (A-07 test) that named `version_conflict` now names `referral_not_pending`; the lane asked for that behaviour change.
- **2026-12-20, referrals (WS-10 A-07, same lane, `a3c0539`):** `referrerMonthCount(db, userId, today)` in `modules/referrals/service.ts`, exported from the module: referral rewards paid to the referrer in `today`'s calendar month. `referralsOf` now uses it for `rewardedThisMonth` (same query, moved; no behaviour change). New test in `domain/referrals.test.ts`.
- **2026-12-20, tracker and notifications (WS-10 R-8, lane `ws10/admin-routes-complete`, reads only):**
  - `trackerAdminSummary(db, deps, userId)` in `modules/tracker/service.ts`, exported from the module, for admin A-02's tracker tab. No amounts, notes or categories: the cycle (`cycleAt`), when the balance was last entered and whether it shows as outdated today (`balanceNow`, as the money card does), the streak as the nightly close left it (`streaks` row), the latest non-deleted entry date, entry counts (non-deleted; "last 30 days" by entry date, today and the 29 IST days before), and `lastSyncAt` (latest `sync_events.received_at`, kept 90 days). These definitions are PROPOSED (R-8 asked WS6 for them); change them here if WS6 rules otherwise.
  - `notificationRowsOf(db, userId, { limit, before? })` in `modules/notifications/store.ts`, exported from the module, for admin A-02's notifications tab: one user's rows newest first, keyset-paged on `(created_at, id)`, with kind, channel, status, planned and sent times and the skip reason. No message text (the table holds none).
  - Both tested through `test/integration/admin-user-tracker.test.ts`.

## Requests

- **WS1:**
  - The CL 39 balance terms (goal deposits, investments) in `currentBalance`. Until then a goal deposit doesn't lower the spending balance.
  - Drop `balance_below_goal` from `goalRewardCheck` (D-23, CL 40).
  - The brief's follow-up list.
- **WS2:**
  - Move the domain error codes into `core/errors.ts` if wanted. Today they live in each module's `errors.ts`.
  - Add engine `src` and data to `apps/api` turbo build inputs.
  - `toMe` onboarding flags can call `isQuizTaken` and `getTrackerRow`.
  - `users.status` and `referred_by` items from the brief.
  - **N05 (Q3), agreeing to WS2's proposed names:**
    - Mine: `sendDeletionNotice(deps, userId, { scheduledFor: Date })`, exported from `modules/notifications` (M3). It writes an N05 `notifications` row (channel `sms`, dedupe key `N05:<scheduledFor>`). Outside quiet hours it sends at once through your `sendSms`; in quiet hours (10 pm–8 am IST, notifications G3) it is due at the next 8 am and the dispatcher sends it then. It sends even though the user is `deletion_scheduled`.
    - Yours: `sendSms(deps, { phone, template, vars })` in `core`. Two asks: (a) could it take `userId` instead of `phone`, so only `core` decrypts `phone_enc`? If not, I'll decrypt with `core/crypto`. (b) For a deferred send, the notifications table has no params column, so the dispatcher needs the date again: please export `pendingDeletion(db, userId): { scheduledFor: Date } | null` from `modules/privacy`. If the deletion was cancelled overnight, the dispatcher skips N05.
- **Orchestrator (contract-change).** Done: `version_conflict` in `ErrorCode` (`cc73bad`, 2026-12-14); the api uses it for the stale-profile 409. Open, eight requests (7 and 8 are new, 2026-12-14):
  1. A code for the statement parser being unavailable (say `statement_parser_unavailable`). The api returns 503 `internal_error` today.
  2. Add `statements.file_deleted_at`.
  3. `PATCH /bills/{id}`: `BillInput.partial()` still fills in `repeatsMonthly`, `category` and `remind` (zod 4 applies defaults inside `partial`). Please give it a body without defaults. The api works around it by reading the raw keys.
  4. A store for retried-deposit answers. A retried goal deposit replays its deposit, milestones and coins from the database, but returns `levelChange: null` because the first answer isn't stored. Bills don't need it: their entry id is derived from the key.
  5. A reversal `detail` for a cancelled no-spend day. It is `null` today.
  6. Docs for the owner's 2026-12-12 statement rulings: PRD §6.13–6.15, CL 47 and consents §4.9. The owner chose these options, worded as below:
     - What is kept, "Applied items only": "Keep the pattern summary plus what the user ticks on review: salary, bills, today's balance. Past transactions are never stored. An optional 'Also add this cycle's spends' (off by default) adds only the ticked debits from this cycle. This is how the contract is already shaped." The owner first chose "Every transaction" (Shugyo BRD §11.6), then switched after I raised that it needs contract, schema and consent changes and risks double-counting logged spends, choosing: "Switch to the recommended rule. I build statements now on the current contract: pattern summary plus ticked salary, bills, balance and this cycle's ticked spends."
     - No tracker yet, "Apply sets it up": "Apply uses the statement's salary day and today's balance to set up the tracker, like P-Setup: +50 setup coins and the first plan. Salary and balance are then required. Matches J10's 'Your tracker is set up from your statement'."
     - The 5 uploads a day, "Every parse attempt": "Every upload that reaches the parser counts, including wrong-password and failed ones. This also caps PDF password guessing at 5 a day. Uploads refused earlier (no tick, over 10 MB, not a PDF) don't count."
  7. Docs for the owner's 2026-12-14 referral and set-aside rulings (Decided, above): PRD §9.8 (what each count means, the review split, the cap), journeys J9 step 10, PRD §6.18 rule 5 (fixed at the cycle start).
  8. A `referralSource` (`typed`, `install_referrer`, `link`) on `VerifyOtpRequest`, so `referrals.attribution` is real; WS2 would pass it through to WS6. Until then every row says `typed`.
- **Infra:** `STATEMENT_PARSER_URL` must be the parser's `https://` Cloud Run URL (it is also the identity-token audience), and `run-api`'s service account needs `roles/run.invoker` on the parser service.
- **WS2:** thanks for the deletion; the under-18 hook re-exports it (2026-12-14). The statement consent grant passes your new `locale`, `actor`, `surface` and `requestId` fields.
- **WS10 (information):** A-07 can call `referralsForReview` and `decideReferral` from `modules/referrals` (Done table, Referrals row). A decision on a referral that isn't held is 409 `version_conflict` until the contract has `referral_not_pending` (your CC-1 F).
- **WS2 (information):** a shared cursor helper in `core` would replace the copies in `entries` and `coins`.
- **WS2 (information):** `core` sets no request body limit. `statements` adds its own (10 MB + 64 KB on `/statements`); other routes read whole bodies before their own checks.

## Lane `ws6/insights-data` (2026-12-20): data for WS8's Insights and Rewards screens

_Branch `ws6/insights-data` from `origin/main` (`3ae5c47`). Additive contract changes only; no schema change, so no migration._

| Piece | What | For |
|---|---|---|
| Usual per category | `InsightsSummary.usual` (optional, nullable): `[{ category, usualPaise }]`. The average of the same full cycles the report card grades against (`facts.usualByCategory`), up to the same day of the cycle while it is open (engine `samePoint`), rounded half up. Null until 3 full cycles (the report card's baseline, CL 32; the setup cycle isn't one of them while a cycle is open, as for the grade). Categories with no usual spend are left out. | P-Bucket "18% more than usual · 14 spends" (PRD §8.3) |
| Year view | `GET /insights/year` → `BucketYear`: up to the last 12 tracked cycles, oldest first, the open one last with `soFar: true`, each with every bucket's `actualPaise` (`insights/year.ts`). Cycles before tracking started aren't listed (unknown is not ₹0). 404 `tracker_not_set_up`. | P-Bucket Year segment (PRD §8.3) |
| Pending coins | `CoinBalance.pendingCoins` (optional): 100 for each of the caller's referrals in `pending_review`. Left out when 0. Never in `balance`. Every `CoinBalance` (GET /coins, push `authoritative.coins`, freezes, themes, check-ins) carries it via `coinsNow`. | P-Rewards balance card "+N pending" (PRD §9.2) |

Docs: `docs/engineering/api.md` lists `/insights/year`. `packages/contracts/openapi/openapi.json` regenerated.

Tests: `test/integration/domain/insights-data.test.ts` (6): usual null → ready on the 4th salary day, same-day vs closed-cycle averages, rounding, another user's spends ignored; year 404, tracked cycles only, 12 at most, IDOR; pending coins by status and by user. The authz suite picks up the new route from `appRoutes` (401 and forged token). Mutation checks, each run once and then restored: whole cycles instead of the same day, the setup cycle counted while open, every referral status counted, and no 12-cycle limit each turn one test red.

**PROPOSED (docs silent or brief differs):**
- "Usual" is the **3-cycle average**, as PRD §8.3 and SH §12.6 say. The brief gave a median only as an example.
- The brief names P-CategoryMap, but PRD §8.3 puts "more than usual" on P-Bucket's What's inside (P-CategoryMap, §8.4, has no amounts). Usual sits on `/insights/summary`, which P-Bucket already reads.
- How many cycles "usual" needs (Q9 WS1-22) follows the report card: 3 full cycles.
- A mid-cycle usual compares to the same day of earlier cycles, not whole cycles, so day 5 isn't compared with a full month.
- Year = the last 12 salary cycles, not calendar months, and they're totalled with today's category map, as the summary's buckets are, so Year and the Month view's bars agree.
- Pending coins = held referrals only. PRD §9.2 and offline-sync §10 mean "+N pending" as the phone's prediction for unsynced entries. The server can't see those, so WS8 adds its own prediction to `pendingCoins`. A friend still finishing setup hasn't earned anything yet; an approval past the cap is never paid (RF-3).

**Requests:**
- **WS8:** read `usual` from `useInsightsSummary()`. Add `GET /insights/year` for the Year segment (also fires `bucket_opened` with `period: 'year'`). Show `pendingCoins ?? 0` plus the phone's own prediction. `apps/mobile/src/core/api/schema.d.ts` needs `pnpm --filter @paisaroll/mobile api:generate` (outside my scope).
- **Orchestrator:** `pendingCoins` is left out at 0 only because `rewards.test.ts` ("shows the balance from the ledger…") does a whole-object `toEqual` on `GET /coins`. I didn't edit that test. If you'd rather always send it, that test needs `pendingCoins: 0` added.

## M3 item 12 follow-up: late entries and the stored monthly read (2026-12-20, branch `ws6/monthly-read`)

Checked "Next" against the code first:

- **Monthly read flag:** partly done. Sync set `updatedWithLateEntries` on the stored read, but a bill marked paid on a late date and a statement spend dated in the closed cycle did not, and nothing recomputed the Roll (T-16).
- **`goal_milestone` / `weekly_checkin`:** already done. Both WS1 follow-ups landed in the engine (`milestoneRewards`, `COIN_RULES.weekly_checkin`), and the api calls them. Normal api tests already cover them, with no `it.fails` left anywhere in `apps/api`:
  - `goals.test.ts`: "crosses milestones once; coins only for a ₹2,000+ target", and "pays no goal reward when the goal is too new", where 25/50/75/100 pays 75 coins (none at 100%).
  - `checkins.test.ts`: "Done pays 10 coins once".

  Nothing to change.

Built (engine-spec §11.7 rules 3–5, §13.7 rule 5, vector T-16; CL 63):

- `cycle-close/late.ts` `applyLateEntries(tx, deps, userId, dates)`, called in the same transaction by every route that accepts a `late_closed` entry: sync (create, update, delete), `POST /bills/{id}/paid`, and `POST /statements/{id}/apply`. For the closed cycle each date falls in, it:
  - marks the stored read `updatedWithLateEntries`;
  - recomputes the read's stored `spentPaise`, `incomePaise`, `actuals` and `rollCarriedPaise`;
  - leaves `moneyType`, `moneyTypeProof`, `reportCard`, the identities and the cycle coins as they were on salary day.

  It replaces the old `markLateEntries` in `entries/sync.ts`.
- `plan/service.ts` `reattributeClosedPlan`: re-runs D5 (`attributeCycle`) on the closed plan's stored lines, and moves the next plan's `rollOpeningPaise` by the change in the closing, floored at 0. The next plan's contribution, fixed on salary day, is left alone. **PROPOSED (engine) G27**, as the spec labels it.
- The read's numbers card now shows the updated Roll carried. The four stats were already recomputed live.

**Tests:**

- New `late-entries.test.ts` (5) covers T-16's exact numbers: Lifestyle plan ₹5,000, Roll ₹0 + ₹2,500, actual ₹6,000, closing ₹1,500. A late ₹800 Eating out on day 3 gives:
  - Roll used ₹1,800, closing ₹700, current opening ₹700, contribution unchanged;
  - read flagged, spent ₹6,800, money type, report card and identity unchanged.

  The other cases:
  - deleting it puts the Roll back;
  - a late ₹3,000 uses the whole Roll, with ₹1,500 excess and opening 0;
  - a current-cycle entry changes nothing;
  - a bill paid on a late date.
- 1 more in `statements.test.ts`: a statement spend dated in the closed cycle.

Each new case was red before the code change and green after. The delete and current-cycle cases also passed before it, since they check that nothing moves.

```
pnpm turbo run lint typecheck test build --filter=@paisaroll/api --force
@paisaroll/api:test:  Test Files  75 passed (75)
@paisaroll/api:test:       Tests  949 passed (949)
 Tasks:    4 successful, 4 total
```

Not done (out of scope or open):

- **Open, owner decision:** merchant-group and subscription insights. Entries have no merchant field (§19 G12), so this is a data-shape question. Not built.
- A salary credit skipped at 00:05 is not rechecked when a late expense lands in the 5-day look-back (§11.7 rule 5, last bullet). Next.
- `DELETE /statements/{id}/data` tombstones statement spends but does not re-run `applyLateEntries` for a closed cycle. Proposed: run it only while the late-entry window is open. Needs a ruling: after the window, should a deletion move a closed cycle at all?
- The stored `daysLogged` and `noSpendDays` on the summary are not recomputed; the read works them out live. Proposed: leave as is.

## Lane `ws6/n04-late-salary` (2026-12-20): N04 and the late salary re-check

_Branch `ws6/n04-late-salary` from `origin/main` (`25bfd6e`). No contract or schema change._

**N04 "Your data is ready"** (notifications §2.1; WS-2's request):

- `CATALOGUE.N04`: class T, push, always on (§1.3), no rank. `PUSH_COPY.N04` is word for word: title `Your data is ready`, body `Your PaisaRoll data export is ready to download for 7 days.`, link `paisaroll://you/privacy/export`.
- `sendExportReadyNotice(deps, userId, { exportId })` (`notifications/export-ready-notice.ts`, exported from the module) plans one row due now, dedupe key `N04:<exportId>`, so there is one push per export. The dispatcher sends it at the next allowed slot: class T means no daily cap and no reminders consent, but quiet hours apply (it waits for 8 am).
- At send time `paramsFor` checks that the caller's own export is still `ready` and inside `downloadExpiresAt`. If not, the row is skipped as `not_relevant` (G5).
- `core/deps.ts`: `buildJobDeps` now wires it as the default `exportReadyNotice`. An injected hook still wins, as `privacy-export.test.ts` uses.

**Late salary re-check** (engine-spec §11.7 rule 5, last bullet; PROPOSED (engine) G27):

- `applyLateEntries` (`cycle-close/late.ts`) runs on every accepted `late_closed` entry. When the stored `outdatedReason` is `salary_not_credited`, it now re-runs `creditSalary` for the current cycle's salary day using what has been logged by now.
- When the credit is now due:
  - the `salary` entry is written with the 00:05 job's id, so it is never written twice;
  - `outdatedReason` is cleared, unless another salary day since the balance is still skipped.
- The live balance and `outdated` already followed the engine. What was missing was the stored `salary` entry (the phone's pull stream) and the stored mark.
- `creditSalary` now takes `Pick<AppDeps, 'clock'>` (it never used `db`), so a transaction can call it.

**Tests** (each new case red before the code, green after):

- `export-ready-notice.test.ts` (7): one row per export however often it's called; sent with its copy without consent and with every switch off; held over quiet hours until 8 am; a second export gets a second push; skipped once the file has expired; skipped for another user's export id; the export job plans it through the default `buildJobDeps`.
- `late-salary.test.ts` (4):
  - Red before the fix: an expense saved on 30 Jan, which reaches the server 37 h later on salary day, credits ₹50,000 and clears the mark.
  - Passed before the fix too, as guards: two late expenses plus a 00:05 re-run still give one salary row; an expense that arrives more than 48 h after it was saved (so its logged day is the day it arrived) leaves the credit skipped; a user whose credit was never skipped is left as is.
- Mutation checks, each run once and then restored: never clearing the mark, and dropping the owner check on the N04 export lookup. Each turned one test red.

```
$ pnpm exec prettier --check apps/api        # All matched files use Prettier code style!
$ pnpm --filter @paisaroll/api run lint      # eslint . (clean)
$ pnpm --filter @paisaroll/api run typecheck # tsc -p tsconfig.json (clean)
$ pnpm --filter @paisaroll/api run build     # built dist/{server,admin,worker,migrate,jobs,load-seed}.js
$ pnpm --filter @paisaroll/api run test
 Test Files  78 passed (78)
      Tests  968 passed (968)
```

(`pnpm turbo run …` couldn't spawn tasks in this container: `Exec format error (os error 8)`. The same scripts were run directly instead, on Node 22.23.5; CI uses 24.)

**PROPOSED (docs silent):**

- N04 is skipped if the export is no longer `ready` (expired, or deleted with the account) when it is due.
- The re-check runs for any accepted late entry, not only expenses. It is idempotent, and only a log in the 5-day window can change the outcome. A late "No spend today" tap doesn't call `applyLateEntries`, so it doesn't trigger a re-check. Spec rule 5 names expenses only.

**Needs a ruling (not built): statement deletion after the late-entry window.**

- `DELETE /statements/{id}/data` tombstones the statement's applied spends.
- While the 7-day window is open, re-running `applyLateEntries` for a closed cycle is the natural reading of CL 63.
- After the window (salary day + 6), the question is whether a deletion should still move a closed cycle at all: its stored read actuals, D5 Roll and the next cycle's Roll opening. Three options:
  - (a) Never. The closed cycle is final once the window shuts, and only the live balance moves. **Proposed.**
  - (b) Always. The actuals stay true to what is stored, at the cost of a Roll opening that moves mid-cycle.
  - (c) Only the stored read's actuals, flagged "updated", with no Roll change.
- Who decides: the owner. It touches PR-Cat §7 rule 6 ("final at cycle close") and consents §4.9.

**Concern (not built, my module but outside this brief):** `scheduleSalaryDayPushes` chooses N09 or N10 when it plans the 9 am push. If a late expense re-credits the salary before 9 am, the user still gets N10 "Update your balance". A fix would re-check at send time in `paramsFor`. Waiting for the orchestrator's OK.

**Requests:** none. Outside `modules/` and `core/deps.ts`, the only files added are the two test files above.

## Lane `ws6/notifications-complete` (2026-12-20): notifications and referrals, complete

_Branch `ws6/notifications-complete` from `origin/main` (`25bfd6e`), with batch 2 (`origin/ws9/batch-2`, `11028c5`) merged in once I found it wasn't on main yet._

### Item 1: N-code audit (notifications.md against the code, before this lane)

| ID | Class / channel | Status before this lane | Where / why |
|---|---|---|---|
| N01 OTP (SMS) | T / SMS | built (WS2) | `modules/auth/otp-sender.ts` |
| N02 OTP (WhatsApp) | T / WhatsApp | built (WS2) | `modules/auth/otp-sender.ts` |
| N03 New phone login | T / push to the old device | **missing** | Needs the revoked device's token at sign-in (WS2 auth); the dispatcher only pushes to the active device (§4.4). Request to WS2, below. |
| N04 Data export ready | T / push | built in batch 2 | lane `ws6/n04-late-salary` (above). Not on `main` when this lane started. |
| N05 Deletion requested | T / SMS | built | `notifications/deletion-notice.ts` via WS2's `sendSms`. Not inert: with no DLT template id it records `failed` and throws, so the dispatcher job exits 1. |
| N06 Export/delete OTP | T / SMS | built (WS2) | same templates as N01 |
| N07 / N08 Bill due | T / push | built | `notifications/bill-reminders.ts` |
| N09 / N10 Salary day | N / push | built, with a gap | `producers.ts` picks N09 or N10 at 00:10, so a balance updated before 9 am still gets N10 (n04-late-salary concern) |
| N11 Monthly read ready | N / push | merged only | Sent inside N09/N10 (§3). A stand-alone N11 has no rank in §1.2 (open question). |
| N12 Daily log reminder | N / push | built | `producers.ts` `scheduleDailyNudges` |
| N13 Streak freeze used | N / push | built | `producers.ts` `scheduleFreezePushes` |
| N14 Check-in ready | N / push | built | `producers.ts` `scheduleCheckinPushes` |
| N15 Goal milestone (background) | N / push | **missing** | Only for milestones crossed by a background event; trigger lives in goals/sync. No copy yet. |
| N16 Money type ready | N / push | built | `producers.ts` `scheduleMoneyTypePushes` |
| N17 Coins expiring | N / push | built | `producers.ts` `scheduleCoinExpiryPushes` |
| N18 Friend joined | N / push | **missing** (catalogue and copy only) | No producer |
| N19 Referral reward | N / push | **missing** (catalogue and copy only) | No producer |
| N20 Level up (background) | N / push | **missing** | Rare recalculation outside salary day; trigger lives in assessment. No copy yet. |
| I01–I11 | in-app | n/a server push | Shown by the app (WS3/WS8) |
| D01–D04 | off in V1 | not built, by design | §2.9 |

### After this lane

| ID | Status now |
|---|---|
| N04 | built (batch 2, `ws6/n04-late-salary`) |
| N05 | built, and inert until its DLT template id is set (item 4) |
| N09 / N10 | built; the kind is chosen when the 9 am push is sent (item 3) |
| N18 | built (item 2) |
| N19 | built (item 2) |
| N03, N15, N20 | still missing: their triggers are outside this lane's paths (requests below) |
| N11 stand-alone | still merged-only (open question: no §1.2 rank) |

### Item 2: N18 friend joined, N19 referral reward

- **N18:** `scheduleFriendJoinedPushes` (`producers.ts`), run by `dispatchDue` before it sends, so sign-up (WS2's `auth`) needs no hook. Each friend whose `referred_by` is the user and who joined in the last 24 hours gets one row for the inviter, key `N18:<friend id>`, due at once. The dispatcher applies quiet hours, the `coinsInvites` switch, the `reminders` consent, the cap and rank 7 (drop).
- **N19:** `payInviter` (`referrals/service.ts`) plans it in the same transaction, only when coins were actually paid, key `N19:<referral id>`, due at once. That covers both paths: the friend's setup (`qualifyReferral`) and an A-07 approval (`decideReferral`). Nothing for a held, rejected or not-eligible referral, or past the month's 5 (no coins, so "+100 coins" would be false). Rank 6, deferred up to 2 days on the cap (catalogue already had it).
- Copy is §2.7 word for word (already in `PUSH_COPY`); no friend name or number.
- **Tests** `referral-pushes.test.ts` (11): N18 once per friend, rotating v1/v2, none without a code or for the friend, held to 8 am, switched off, not announced a day late; N19 on setup, §5 criterion 4 (10:30 pm → 8 am), none while held then sent after approval, none past the cap (mutation: planning N19 without checking the payment turns it red), none when rejected.

### Item 3: salary-day push, N09 or N10 at send time

- `paramsFor` (N09/N10) now works out the kind from `balanceNow` as it stands at send time and returns it as `kind`; the dispatcher sends that kind's copy and updates the row (`store.setKind`), so rotation, the log line and `notification_sent` use the kind actually sent. The 00:10 producer still plans by the 00:10 state under the one `salary_day:<day>` key.
- **Tests** `salary-day-push-kind.test.ts` (3): a late expense that re-credits the salary at 08:30 → N09 (read copy), row now N09; a balance update at 08:45 → N09; still outdated → N10 as planned. The first two were red before the change.

### Item 4: N05 inert until the DLT template exists (Q3 option a)

- `core/sms.ts`: `SmsNotConfiguredError` (a subclass of `SmsProviderError`, same message), thrown by the MSG91 adapter when the key or the template id is missing, before any request.
- `deletion-notice.ts`: that error records the row `skipped` with reason `sms_not_configured`, logs `notification_sms_inert` (warning), and doesn't throw. The dispatcher counts it as skipped, not as a provider error, so the job doesn't exit 1 every night until W5 lands. A real provider failure is unchanged (failed, thrown).
- **Tests** `deletion-notice-inert.test.ts` (4), with a fake adapter: skipped and logged once; held over quiet hours then skipped at 8 am with `providerErrors: 0`; the real MSG91 adapter with no template id never calls MSG91; a real failure still throws. Existing `unit/sms.test.ts` and `deletion-notice.test.ts` unchanged and green.

### Item 5: held referral coins, `GET /coins/pending`

- Contract (additive): `PendingCoin` `{ id, reason: 'referral', coins, heldOn, expectedOn }` and `listPendingCoins` (`GET /coins/pending` → `{ items }`), newest first. Its total equals `CoinBalance.pendingCoins`. `openapi.json` and `apps/mobile/src/core/api/schema.d.ts` regenerated; `docs/engineering/api.md` lists the route.
- `coins/service.ts` `pendingCoinItems`: the caller's `pending_review` referrals; `heldOn` = the IST day it was held; `expectedOn` = held day + `REFERRAL_POLICY.reviewDays` (7), or today once that has passed.
- **Tests** `pending-coins.test.ts` (5): empty; two held + one paid → two items with dates and `pendingCoins` 200; a late review shows today (mutation: no clamp → red); gone after approve/reject; IDOR (another user and the friend see nothing). The authz suite picks the route up from `appRoutes`.

**PROPOSED (docs silent):**
- N18 is planned by the dispatcher run (every 5 minutes) instead of a sign-up hook, and only for friends who joined in the last 24 hours, so a stalled dispatcher never sends a stale "just joined".
- N18 and N19 have no send-time re-check: a friend who joined did join, and a paid reward stays paid. (`notifications-dispatch.test.ts` uses N18/N19 as generic kinds with made-up keys, so a lookup there would have broken existing tests.)
- No N19 past the month's 5: nothing was paid.
- `expectedOn` = 7 days after the hold (no review SLA in the docs), never a past day.
- `GET /coins/pending` as its own route rather than a field on the paged history, so the app gets every held item on any page.
- N05 inert = recorded as skipped (`sms_not_configured`), so the trail shows it was due.

**Requests:**
- **WS2:** N03 (new-phone login) needs a push to the revoked device's token at sign-in; the dispatcher only pushes to the active device. Either keep the old token for one send, or call a notifications hook before revoking.
- **WS6 (next lane) / goals, assessment owners:** N15 (milestone from a background deposit) and N20 (background level-up) need their trigger in `goals`/sync and `assessment`, plus copy in `PUSH_COPY`.
- **WS8:** read `GET /coins/pending` to label held referral items in P-Rewards history.
- **Orchestrator:** contracts changed additively (`listPendingCoins`, `PendingCoin`); `apps/mobile/.../schema.d.ts` and `docs/engineering/api.md` touched only by regeneration and one route name.
- **Orchestrator:** batch 2 isn't on `main` yet; this branch merged `origin/ws9/batch-2` (`11028c5`) to avoid redoing N04.

**Evidence (after the last code change, `d91a9ff`):**

```
$ cd apps/api && pnpm -s lint && pnpm -s typecheck && pnpm -s build && npx vitest run
$ eslint .
$ tsc -p tsconfig.json
built dist/{server,admin,worker,migrate,jobs,load-seed}.js
 Test Files  82 passed (82)
      Tests  993 passed (993)
$ pnpm --filter @paisaroll/contracts run lint / typecheck / test   # clean; Tests 38 passed (38)
$ pnpm --filter @paisaroll/mobile run typecheck                      # tsc --noEmit, clean
```

Integration tests ran against Postgres 17 in Docker (Testcontainers). Node 22.23.5 locally; CI uses 24.

## Lane `ws6/server-followups` (2026-12-20): notices, deletion, session reason, parser words

_Branch `ws6/server-followups` from `origin/ws9/batch-3` (`f1f1f17`). Lane B of batch 4. Items 3 and 4 touch WS2's area (sections in WS-2.md); item 5 is WS5's (section in WS-5.md)._

### Item 1: statement deletion inside the window (CL 83)

- `deleteStatementEntries` returns the dates of the spends it tombstones. `deleteStatementData` re-runs `applyLateEntries` for those still `late_closed` (window open), in the same transaction.
- After the window (salary day + 6), `entryDateStatus` gives `cycle_closed`, so nothing runs: the stored read, D5 Roll and next opening stay; only the live balance moves.
- **Tests** (`statements.test.ts`, "statement data dated in the closed cycle (CL 83)"): on 7 Dec (the window's last day) the November read goes back to ₹0 spent, its `updatedWithLateEntries` flag stays true (stored row and `GET /insights/monthly-read`), and the closed plan's `rollSpent`/`rollClosing`/`rollExcess` return to their salary-day values. On 8 Dec the stored read and the plan are unchanged (`toEqual`), and `/tracker/summary` balance rises by ₹700. The first test was red before the change.

### Item 2: N03, N15, N20

- **N03** (`devices/device-service.ts` `activateDevice`): each other device that had a live session gets one N03, key `N03:<newest revoked session id>`, due at once. `revokeSessions` now returns the sessions it revoked. The catalogue entry has `to: 'revoked_device'`: `decide` doesn't skip it for a missing active-device token, and the dispatcher sends it on its own to that session's device token (`store.revokedSessionDevice`); no token → skipped `no_device`. Class T: no switch, no `reminders` consent, not in the cap. Quiet hours respected (the exemption is still Proposed). Copy §2.1 word for word.
- **N15 / N20** (`notifications/producers.ts`): `planGoalMilestonePush` (key `N15:<goal>:<pct>`, highest percent crossed only) and `planLevelUpPush` (key `N20:<assessment id>`). Copy §2.6 in `PUSH_COPY` (N15's 100% copy as the `achieved` alternate). Send-time checks in `params.ts`. Rank 9 and drop on the cap, `goalsLevels` switch, `reminders` consent (catalogue already had these).
- **No V1 call site for N15/N20** (owner's choice in this lane: "build, no trigger"). §2.6 says background events only; V1 deposits are online only (offline-sync §1), so every crossing and every level rise outside salary day is an in-app answer the app celebrates (G9). A test pins that an in-app deposit crossing 25% and 50% plans nothing.
- **Tests:** `new-phone-push.test.ts` (5): to the old phone not the new one, §2.1 copy, never twice, key is the revoked session; no consent, all switches off and the day's 2 class-N already sent → still sent; 11 pm → 8:05 am; nothing for the same install or an old phone already signed out; skipped `no_device` without a token. `background-pushes.test.ts` (7): N15 copy, link, highest percent, dedupe; the 100% copy; deleted goal → `not_relevant`; switch off → `switched_off`; quiet hours then `daily_cap`; N20 copy, link, dedupe; N20 `not_relevant` after a newer assessment; G9 in-app deposit plans neither.

### Item 3: session-end reason (see WS-2.md)

`ErrorResponse.error.reason` (optional string, contracts additive). `session_revoked` carries `reason: signed_in_elsewhere` or `reason: refresh_reused` from the session row's `revokedReason`, on any api call (`core/auth.ts`) and on `POST /auth/refresh`; other revoke reasons send none. `session-end-reason.test.ts` (3).

### Item 4: notice wiring check

Both already wired and tested, no change: N04 is `buildJobDeps`'s default `exportReadyNotice` (`export-ready-notice.test.ts` "buildJobDeps wires N04…"), and N05 is `buildDeps`'s default `deletionNotice` (`deletion-notice-wiring.test.ts`).

### Item 5: statement merchant words

Skipped: there's no owner decision in the repo (conflict log, open questions, STATUS.md, WS-5.md "Open") or in the brief. Parser and its test unchanged.

### Existing test edited (owner's go in this lane)

`notifications-dispatch.test.ts`, the two "no copy" tests used N15 as their copy-less kind. With N15's copy every push kind has copy, so each now removes N15 from `PUSH_COPY` for that test only (`onTestFinished` puts it back). Assertions unchanged.

**PROPOSED (docs silent):**

- N03: one per revoked device, named by its newest session (older rotated sessions are the same sign-in). Not planned when the old phone had no live session, or for the same install signing in again.
- N03 is sent to the old device's token even though it is inactive (auth-sessions §5 diagram); held over quiet hours until the exemption is signed off.
- N15: only the highest milestone crossed is announced; skipped if the goal is deleted first.
- N20: skipped if a newer assessment has replaced the one that rose.
- `reason` is sent only for `signed_in_elsewhere` and `refresh_reused`; `logout`, `signed_in_again`, support and deletion revocations send none.

**Requests:**

- **Orchestrator / owner:** N15 and N20 fire only once a background path exists (offline deposits, or a background recalculation). Wire `planGoalMilestonePush` / `planLevelUpPush` there.
- **Orchestrator / owner:** item 5 still needs the decision (Instamart, Domino's, McDonald's, KFC, Starbucks; CL 61).
- **Orchestrator:** contracts changed additively (`ErrorResponse.error.reason`); `openapi.json`, `admin-openapi.json` (same shared schema) and `apps/mobile/src/core/api/schema.d.ts` regenerated.
- **Owner:** the N03 quiet-hours exemption (G3) is still Proposed; today an 11 pm sign-in alerts the old phone at 8 am.

## Lane `ws6/batch6-server` (2026-12-22)

Cut from `origin/ws9/batch-5` at `7e2e1bc`. Item 1 (admin retry) is in WS-2.md.

### Item 2: days a short first read covers

`GET /insights/monthly-read` sends `coveredDays` (optional integer) when the tracker started after the cycle did: the days from the tracker's start to the cycle's end, both included. Absent for a full cycle. The same rule holds for "your month so far". `monthly-read-covered-days.test.ts` (3): full cycle and later cycle, short first cycle, last day (1).

### Item 3: N15 and N20 from background deposits (CL 95)

- **Where:** `goals/service.ts` `createDeposit`, not the entries sync. Deposits never go through `POST /entries` (offline-sync §1), and carried no recorded time. The owner chose (2026-12-22, in this lane) an additive `recordedAt` and `clientTime` on `POST /goals/{id}/deposits`.
- **Rule:** background when received more than 5 minutes after `recordedAt`, with the phone's clock error taken out as for entries (offline-sync §9). Withdrawals, and deposits without both times, are never background.
- **N15:** the highest milestone crossed. A higher one marks the goal's unsent lower N15 skipped (`not_relevant`), so 25% then 50% in one sync leaves only 50%.
- **N20:** planned when the level rises; never on a fall.
- **Tests:** `background-deposits.test.ts` (10). The retry of a deposit with the same key plans nothing more.

**PROPOSED:**

- A deposit without `recordedAt` or `clientTime` counts as made in the app.
- An unsent N20 moves to the newest assessment when a later background deposit leaves the level unchanged. Otherwise a second deposit in the same sync would drop it as replaced.

**Requests:**

- **WS8:** show "this read covers {n} days" from `coveredDays` when it is present.
- **WS8 / WS3:** no push goes out until the app sends `recordedAt` and `clientTime` with a deposit. `recordedAt` must be the time of the first save and stay the same on retries.
- **Orchestrator:** contracts changed additively (`MonthlyRead.coveredDays`, `CreateDepositRequest.recordedAt` and `clientTime`); `openapi.json` and the mobile `schema.d.ts` regenerated. `docs/product/notifications.md` §2.6 note updated.

## Lane `ws6/streak-strip` (2026-12-23): last 7 days, and whose level rise a read reports

Cut from `origin/ws9/batch-6` at `1014d0e`. The app half is in WS-8.md.

- **`GET /streak` sends `days`** (Q37): the last 7 IST days, oldest first, each `{ date, state }`. `none` covers missed days and days before the account. A "No spend today" mark is `logged`. Code: `streakWeek` in `streaks/service.ts`. Tests: `streaks.test.ts` +3.
- **`GET /insights/monthly-read` sends `levelRiseAssessmentId`** when the level rose: the salary-day (`cycle_close`) assessment stored with that read, whatever was assessed later. No migration: it's found from the stored rows. Tests: `monthly-read-level-rise.test.ts` (2).

**PROPOSED:**

- `today` means today with nothing logged so far. Once something is logged, the last day is `logged`; it is always today by position.
- "The user's time zone" is IST, as everywhere else on the server (api.md rule 7). No time zone is stored per user.
- `days` is only on `GET /streak` (new schema `StreakWeek`). The streak in `POST /entries` and `POST /streak/freezes` is unchanged, because existing tests check its exact fields.

**Requests:**

- **Orchestrator:** contracts changed additively (`StreakDay`, `StreakWeek`, `MonthlyRead.levelRiseAssessmentId`); `openapi.json` and the mobile `schema.d.ts` regenerated. The admin API is unchanged.

## Lane `ws6/covered-days` (2026-12-23): covered days for an open cycle

Cut from `origin/design/direction-ac` at `676a7cb`. Fixes the overcount batch 7 lane I reported.

- **Bug:** `coveredDays` on `GET /insights/monthly-read` counted to the cycle's end even while the cycle was open, so it included days that hadn't happened yet.
- **Fix:** an open cycle counts from the tracker's start to today (IST), both included. A closed cycle still counts to its end. Still absent when tracking began on or before the cycle's first day, open or closed. Code: `insights/monthly-read.ts`, using the cut-off the read's other facts use (`asOf`).
- **Tests:** `monthly-read-covered-days.test.ts` +3: an open cycle on its first, a middle and its last day; the IST midnight boundary; absent for an open cycle tracked from its first day (a guard).

**Readers checked:**

- **P-MonthlyRead (app)** is the only reader. "This read covers {n} days." now grows by a day each day under "So far this month". No app change needed.
- **Insights** (summary, today, day map, year, money type, report card), **the streak**, `monthly-reads`, the salary-day close, the data export and admin don't read it. Unchanged.

**Requests:**

- **Orchestrator:** the `coveredDays` description in `packages/contracts/src/routes/insights.ts` still says "to the cycle's end". Suggested: "from the tracker's start to the cycle's end, or to today while the cycle is open, both included". Then regenerate `openapi.json` and the mobile `schema.d.ts`. Text only; the shape is unchanged. Not edited here, as it's outside this lane's paths.
