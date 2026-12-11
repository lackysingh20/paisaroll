# WS-6 status: Backend domain

_Branch `ws6/backend-domain` · worktree `../paisaroll-ws6` · updated 2026-12-11_

## Milestone

**M1 Assessment, tracker and offline sync: DONE_WITH_CONCERNS.** Brief steps 1–5 are built and tested. The owner's rulings on Q1–Q4 (2026-12-10) are applied. `main` is merged in (WS1's engine follow-ups, `d45d785`), and the temporary shim is gone. The one concern left is the under-18 deletion hook, a release blocker for WS2.

**M2: in progress** (owner approval relayed 2026-12-11). Built: goals (step 6), bills (7), freeze purchase (9), coins with tasks and history, badges and themes (10). Left: statements (8), referrals (11), and the skip path's custom-goal set-aside in the tracker summary (PRD §6.18 rule 5).

**M3: not started.**

Nothing is merged into `main` or pushed.

## Done (with evidence)

All under `apps/api/src/modules` unless noted. Every module has a public `index.ts`.

| Step | What |
|---|---|
| 2 Assessment and plan | `assessment`: `GET/PUT /profile/financial`, `GET /assessment`. Each save adds a versioned profile and an assessment storing the engine and benchmark versions and the internal part. The internal part is never returned. A stale `baseVersion` gets 409. Under 18 gets 422 `under_18`, saves nothing and calls `requestDeletion` (Q4). Assessment `createdAt` is strictly increasing per user. `plan`: `GET /plan/current` and `/plan/history` show the live Roll draw (D5). A plan-input change updates this cycle's plan at once. A salary change leaves the plan as it is until the next salary day (J15). |
| 3 Tracker | `tracker`: `GET/PUT /tracker/profile`. Setup asks for the salary only when none is known (skip path), pays +50 coins once and makes the cycle plan. Also `PUT /tracker/balance`, `GET /tracker/summary` (engine `currentBalance`, `leftUntilSalary`, `perDay`; set-aside; lifestyle left; beyond the Roll; stale and salary-not-credited) and `GET /cycles` (late-entry window, CL 63). A salary-day change waits for the next cycle (Proposed). The balance credits each salary edit from the next salary day after the IST day it was saved (§11.3 rule 3), and a "No spend today" tap, even a cleared one, counts in the salary-credit look-back (D-24; CL 70). `categories`: `GET/PUT /categories/map` stores only real changes. `eating_out` is Lifestyle in the engine (CL 61). |
| 4 Entries sync | `entries`: `POST /entries`, `GET /entries`, `GET /cycles/{start}/entries`, as in offline-sync §4–§13:<br>• per-event transactions under a per-user advisory lock, with `sync_events` replays answering `duplicate`<br>• `change_seq` bumped on insert, update and delete<br>• field-level last writer wins; tombstones, then `gone`<br>• server-made rows are read-only; statement rows take only amount, category and note<br>• clock correction, and the logged day for the streak<br>• the CL 63 entry-date window (engine `entryDateStatus`)<br>• limits: 403 `device_mismatch`, 413 over 100 events or 256 KB, 60 pushes a minute<br>• cursor `{epoch, seq, issued}`: a first sync starts from the previous cycle; another epoch or a cursor past 90 days gets 410<br>• pulls take the shared form of the user lock, so the cursor never passes an uncommitted change<br>• `day.no_spend` markers with their coins (CL 33)<br>• the authoritative streak and coins in every push response |
| Streaks (M2 step 9, pulled in) | `streaks`: `GET /streak`. Every push closes again from the last closed day, or the last 3 IST days if that is earlier, with the engine's `closeDay`. A freeze covers a day only if it was bought before that day ended. A late entry returns the freeze. Weekly coins are paid once per run and count. |
| Coins (M2 step 10) | `coins`: `award` (engine `earn`, unique award keys, the habit cap) and `reverseEarn` (CL 34). Ledger rows are stamped in order per user, so a reversal always follows its earn. `spendCoins` (engine `spend`) writes a `spend` row under an idempotency key. `GET /coins` returns the balance and up to 4 tasks (Proposed selection, below). `GET /coins/history` pages newest first with an opaque cursor. Every push response's `authoritative.coins` now carries the tasks too. |
| Freezes (M2 step 9) | `POST /streak/freezes` needs `Idempotency-Key`: engine `buyFreeze` (50 coins, at most 2 held). A retry with the same key returns the first result; the same key on another purchase gets 409 `idempotency_key_reused`. 409 `max_freezes_held` and `insufficient_coins`. |
| Themes (M2 step 10) | `themes`: `GET /themes`, `POST /themes/{theme}/purchase` (Idempotency-Key; Sunset 50, Royal Night 100, engine-spec §12.4 rule 4), `PUT /themes/selected`. Classic is always owned and is the default. 409 `theme_owned` and `theme_not_owned`. |
| Badges (M2 step 10) | `badges`: `GET /badges` lists every badge in contract order with `earnedAt` or null. Granted once each: `streak_7` with the streak week, `no_spend_hero` at 8 standing no-spend marks in a cycle (a cleared day never counts, CL 75), `goal_achiever` at a goal's 100%, `saver_10k` at ₹10,000 of net deposits. |
| Goals (M2 step 6) | `goals`: `GET/POST /goals`, `PATCH/DELETE /goals/{id}`, `GET/POST /goals/{id}/deposits`.<br>• the emergency fund is created only on request, opening at the quiz's emergency-fund amount; at most 5 active custom goals (409 `goal_limit_reached`)<br>• deposits and withdrawals need `Idempotency-Key`; a withdrawal above the saved amount gets 422; a date outside the current cycle gets 409 `cycle_closed`<br>• milestones 25/50/75 on first crossing only, with the engine's ₹2,000 floor; +coins for the first goal<br>• at 100%: achieved, the `goal_achiever` badge and the goal reward when `goalRewardCheck` passes (30 days, ₹2,000, 4 deposit days, balance updated within 7 days, 1 a month)<br>• deleting a goal or lowering its target reverses its milestone and reward coins earned in the last 30 days and still unspent (CL 34)<br>• each deposit is a read-only `goal_deposit` entry in the pull stream<br>• an emergency-fund deposit or deletion re-runs the assessment, with E = the goal's saved amount (PRD §4.10 rule 9)<br>• goal and deposit stamps strictly increase per user (under the user lock), so list order and replays never depend on a random id |
| Bills (M2 step 7) | `bills`: `GET/POST /bills`, `PATCH/DELETE /bills/{id}`, `POST /bills/{id}/paid`, `POST /bills/{id}/skip`.<br>• which due date a bill is on follows the owner's ruling below (`bills/occurrences.ts`, pure, for the M3 reminder jobs too); due day 31 is the last day of a short month<br>• mark paid: a spend in the bill's category with source `bill`, or a `card_bill_payment` record that leaves the balance alone (AC 10); the amount, category and date can be changed; 409 `bill_already_settled`<br>• the date must be in this cycle or the late-entry window (409 `cycle_closed`); needs the tracker (404 `tracker_not_set_up`)<br>• a bill spend clears that day's no-spend mark and its coins (CL 70); a card payment doesn't<br>• `Idempotency-Key`: the entry id is derived from the key (UUID v8 from a hash), so a retry returns the first result and the key on another body gets 409, with no key store<br>• `PATCH` changes only the fields sent (the contract's partial body fills in defaults)<br>• list: unpaid first, then by due date<br>• `GET /tracker/summary`: unpaid bills due from the cycle start to the next salary day come off left until salary (PRD §6.18 rule 6) |
| 5 Tests | Domain integration tests (54 in M1; M2 adds `rewards.test.ts` and `goals.test.ts`) in `apps/api/test/integration/domain/`, on Testcontainers Postgres 17 with `expectContract` on every response:<br>• an IDOR case for every new route (WS2's authz matrix already covers 401)<br>• the sync suite: replays, every conflict rule, concurrent pushes with pulls running at the same time and a complete cursor, 410s, the date window, clock skew<br>• the engine-spec §17.8 vectors S-9, S-10 (both sets), S-11 and S-12<br>• a no-score recorder (testing §2.2) on every response a domain test reads<br><br>Unit tests in `test/unit/engine-follow-ups.test.ts`: the engine's `eating_out` bucket, `entryDateStatus` on vectors T-10 to T-15, T-5a and T-5, and a salary change. These were the Q1 `it.fails` tests; they became normal tests when WS1's code landed. |

Evidence, run after the last change:

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api
@paisaroll/api:test:  Test Files  24 passed (24)
@paisaroll/api:test:       Tests  358 passed (358)
 Tasks:    4 successful, 4 total
$ pnpm exec prettier --check apps/api/src apps/api/test
All matched files use Prettier code style!
```

Mutation checks:
- Removing the `change_seq` bump on update and delete turns the tombstone test red.
- The S-9 vector caught a real bug: `best` dropped when a run broke inside the close window. It is fixed in `5bd2b41`.
- Each `it.fails`, run once as a normal test, fails for its stated reason:
  - `eating_out` isn't in `CATEGORY_IDS`
  - `entryDateStatus` isn't a function
  - T-5a's credit is skipped
  - both credits use the old salary

- M2: the deposit replay test (two deposits in one instant, the second crossing 25%) fails before goal and deposit stamps were made strictly increasing per user: the retry picked up the other deposit's milestone.

- M2: the bills edit test fails when `PATCH` applies every parsed field: a rename resets `repeatsMonthly`, `remind` and `category` to the defaults.

Commits: M1 `a506f26`, `b3aab76`, `5bd2b41`, `0fd2d1b`, `3a4a3e8`; M2 `82257c8` (coins, freezes, themes, badges), `4b439e3` (goals), `3d93cfe` (bills).

### Edits to shared files

| File | Edit |
|---|---|
| `apps/api/src/app.ts` | One import and one mount line each for `assessment`, `plan`, `tracker`, `categories`, `entries` and `streaks` (M1), and `badges`, `coins`, `themes`, `goals` and `bills` (M2). |
| `apps/api/package.json`, `pnpm-lock.yaml` | Added `"@paisaroll/engine": "workspace:*"` (a workspace package, not a new external dependency). |

## Next

- M2: statements, referrals, and the skip path's custom-goal set-aside (PRD §6.18 rule 5).
- M3: insights, check-ins, jobs (including the test that server jobs never edit user entries), push, privacy hooks.
- The brief's other WS1 follow-ups get their `it.fails` tests in the milestone that uses them: first grade on the 4th salary day, `goal_milestone`, `weekly_checkin`, day map.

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
| Q4 | 422 `under_18`, save nothing, call a named `requestDeletion` hook | `assessment/deletion-hook.ts`; release blocker below |

## Open items

- **Release blocker:** `requestDeletion` (`assessment/deletion-hook.ts`) only logs `deletion_requested`. WS2 must wire it to its privacy module before any release.
- New assessments are stamped with engine version `0.2.0`, up from `0.1.0`. Rows already saved keep `0.1.0`.

## Open questions (Proposed behaviour built as labelled code, needs sign-off)

M2 (new):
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

## Requests

- **WS1:**
  - The CL 39 balance terms (goal deposits, investments) in `currentBalance`. Until then a goal deposit doesn't lower the spending balance.
  - Drop `balance_below_goal` from `goalRewardCheck` (D-23, CL 40).
  - The brief's follow-up list.
- **WS2:**
  - Move the domain error codes into `core/errors.ts` if wanted. Today they live in each module's `errors.ts`.
  - Add engine `src` and data to `apps/api` turbo build inputs.
  - `toMe` onboarding flags can call `isQuizTaken` and `getTrackerRow`.
  - **Release blocker:** wire `requestDeletion(deps, userId, 'under_18')` in `assessment/deletion-hook.ts` to the privacy module's deletion.
  - `users.status` and `referred_by` items from the brief.
  - **N05 (Q3), agreeing to WS2's proposed names:**
    - Mine: `sendDeletionNotice(deps, userId, { scheduledFor: Date })`, exported from `modules/notifications` (M3). It writes an N05 `notifications` row (channel `sms`, dedupe key `N05:<scheduledFor>`). Outside quiet hours it sends at once through your `sendSms`; in quiet hours (10 pm–8 am IST, notifications G3) it is due at the next 8 am and the dispatcher sends it then. It sends even though the user is `deletion_scheduled`.
    - Yours: `sendSms(deps, { phone, template, vars })` in `core`. Two asks: (a) could it take `userId` instead of `phone`, so only `core` decrypts `phone_enc`? If not, I'll decrypt with `core/crypto`. (b) For a deferred send, the notifications table has no params column, so the dispatcher needs the date again: please export `pendingDeletion(db, userId): { scheduledFor: Date } | null` from `modules/privacy`. If the deletion was cancelled overnight, the dispatcher skips N05.
  - Under-18 hook: I'll switch `assessment/deletion-hook.ts` to `export { requestDeletion } from '../privacy';` once your privacy module is on `main`.
- **Orchestrator (contract-change):**
  - Add `profile_version_conflict` to `ErrorCode`. The api returns it with 409 today.
  - Add a reversal `detail` for a cancelled no-spend day. It is `null` today.
  - Add `statements.file_deleted_at`.
  - `PATCH /bills/{id}`: `BillInput.partial()` still fills in `repeatsMonthly`, `category` and `remind` (zod 4 applies defaults inside `partial`). Please give it a body without defaults. The api works around it by reading the raw keys.
  - Bills no longer need an idempotency store (the entry id is derived from the key). It would still help goal deposits: a retried deposit replays its deposit, milestones and coins from the database, but returns `levelChange: null` because the first answer isn't stored.
  - A shared cursor helper in `core` (WS2) would replace the copies in `entries` and `coins`.
