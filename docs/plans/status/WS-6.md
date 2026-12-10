# WS-6 status: Backend domain

_Branch `ws6/backend-domain` · worktree `../paisaroll-ws6` · updated 2026-12-10_

## Milestone

**M1 Assessment, tracker and offline sync: DONE_WITH_CONCERNS.** Brief steps 1–5 are built and tested, and the owner's rulings on Q1–Q4 (2026-12-10) are applied. The concerns:
- the temporary shim (open items)
- the under-18 deletion hook, a release blocker
- two WS1 follow-up tests that assume an engine input shape WS1 hasn't confirmed

Nothing is merged or pushed.
**M2: not started.** Streak closing and the coin ledger it needs were pulled into M1, because the push response must carry them.
**M3: not started.**

## Done (with evidence)

All under `apps/api/src/modules` unless noted. Every module has a public `index.ts`.

| Step | What |
|---|---|
| 2 Assessment and plan | `assessment`: `GET/PUT /profile/financial`, `GET /assessment`. Each save adds a versioned profile and an assessment storing the engine and benchmark versions and the internal part. The internal part is never returned. A stale `baseVersion` gets 409. Under 18 gets 422 `under_18`, saves nothing and calls `requestDeletion` (Q4). Assessment `createdAt` is strictly increasing per user. `plan`: `GET /plan/current` and `/plan/history` show the live Roll draw (D5). A plan-input change updates this cycle's plan at once. A salary change leaves the plan as it is until the next salary day (J15). |
| 3 Tracker | `tracker`: `GET/PUT /tracker/profile`. Setup asks for the salary only when none is known (skip path), pays +50 coins once and makes the cycle plan. Also `PUT /tracker/balance`, `GET /tracker/summary` (engine `currentBalance`, `leftUntilSalary`, `perDay`; set-aside; lifestyle left; beyond the Roll; stale and salary-not-credited) and `GET /cycles` (late-entry window, CL 63). A salary-day change waits for the next cycle (Proposed). `categories`: `GET/PUT /categories/map` stores only real changes. `eating_out` goes to lifestyle through a labelled pending remap (CL 61). |
| 4 Entries sync | `entries`: `POST /entries`, `GET /entries`, `GET /cycles/{start}/entries`, as in offline-sync §4–§13:<br>• per-event transactions under a per-user advisory lock, with `sync_events` replays answering `duplicate`<br>• `change_seq` bumped on insert, update and delete<br>• field-level last writer wins; tombstones, then `gone`<br>• server-made rows are read-only; statement rows take only amount, category and note<br>• clock correction, and the logged day for the streak<br>• the CL 63 entry-date window<br>• limits: 403 `device_mismatch`, 413 over 100 events or 256 KB, 60 pushes a minute<br>• cursor `{epoch, seq, issued}`: a first sync starts from the previous cycle; another epoch or a cursor past 90 days gets 410<br>• pulls take the shared form of the user lock, so the cursor never passes an uncommitted change<br>• `day.no_spend` markers with their coins (CL 33)<br>• the authoritative streak and coins in every push response |
| Streaks (M2 step 9, pulled in) | `streaks`: `GET /streak`. Every push closes again from the last closed day, or the last 3 IST days if that is earlier, with the engine's `closeDay`. A freeze covers a day only if it was bought before that day ended. A late entry returns the freeze. Weekly coins are paid once per run and count. |
| Coins (part of M2 step 10) | `coins`: `award` (engine `earn`, unique award keys) and `reverseEarn` (CL 34). Ledger rows are stamped in order per user, so a reversal always follows its earn. Tasks are `[]` until M2. |
| 5 Tests | 52 domain integration tests in `apps/api/test/integration/domain/`, on Testcontainers Postgres 17 with `expectContract` on every response:<br>• an IDOR case for every new route (WS2's authz matrix already covers 401)<br>• the sync suite: replays, every conflict rule, concurrent pushes with pulls running at the same time and a complete cursor, 410s, the date window, clock skew<br>• the engine-spec §17.8 vectors S-9, S-10 (both sets), S-11 and S-12<br>• a no-score recorder (testing §2.2) on every response a domain test reads<br><br>Unit tests in `test/unit/engine-follow-ups.test.ts`: the shim against vectors T-10 to T-15, plus 4 `it.fails` tests on the engine itself (Q1). |

Evidence, run after the last change:

```
$ pnpm turbo run lint typecheck test build --filter=@paisaroll/api
@paisaroll/api:test:  Test Files  20 passed (20)
@paisaroll/api:test:       Tests  314 passed | 4 expected fail (318)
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

Commits: `a506f26`, `b3aab76`, `5bd2b41`.

### Edits to shared files

| File | Edit |
|---|---|
| `apps/api/src/app.ts` | One import and one mount line each for `assessment`, `plan`, `tracker`, `categories`, `entries` and `streaks`. |
| `apps/api/package.json`, `pnpm-lock.yaml` | Added `"@paisaroll/engine": "workspace:*"` (a workspace package, not a new external dependency). |

## Next

- M2: goals, bills, statements, freeze purchase, `GET /coins` with tasks, coin history, badges, themes, referrals.
- M3: insights, check-ins, jobs (including the test that server jobs never edit user entries), push, privacy hooks.
- The brief's other WS1 follow-ups get their `it.fails` tests in the milestone that uses them: first grade on the 4th salary day, `goal_milestone`, `weekly_checkin`, day map.

## Decided (owner, 2026-12-10)

| # | Ruling | Done |
|---|---|---|
| Q1 | `it.fails('… [WS1 follow-up: …]')` pointed at the engine function itself. When one turns red, make it a normal `it` and delete the matching shim code in the same commit | 4 tests in `test/unit/engine-follow-ups.test.ts` |
| Q2 | One labelled temporary shim holding only decided behaviour, tested with T-10 to T-14 | `entries/engine-pending.ts`: `eating_out` → Lifestyle, and `entryDateStatus` with §11.7's signature and results |
| Q3 | A spend dated on a marked day (that day or a CL 63 late entry) clears the mark and reverses its no-spend coins under CL 34; the streak day stays | Built; tests cover the same day, a late entry in the closed cycle, and a partial reversal |
| Q4 | 422 `under_18`, save nothing, call a named `requestDeletion` hook | `assessment/deletion-hook.ts`; release blocker below |

## Open items

- **Temporary shim** `apps/api/src/modules/entries/engine-pending.ts`. Delete it when WS1 ships `entryDateStatus` and `eating_out`.
- **Release blocker:** `requestDeletion` (`assessment/deletion-hook.ts`) only logs `deletion_requested`. WS2 must wire it to its privacy module before any release.
- **Engine input shapes WS1 hasn't confirmed.** These two `it.fails` tests flip only if WS1 builds this shape, so check them when WS1 lands:
  - D-24, a "No spend today" day in the salary-credit look-back: the test passes `noSpendDays: LocalDate[]` in `currentBalance`'s input.
  - A salary change applying from the next salary day: the test passes `salaryChanges: { on, amount }[]`, where `salary` is the salary at the balance date.
- `ENGINE_VERSION` stays as one constant in `assessment/engine-version.ts`. The engine doesn't export it, or its package.json, yet. Delete the file when WS1 exports it.

## Open questions (Proposed behaviour built as labelled code, needs sign-off)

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
  - `ENGINE_VERSION` export (the api uses `assessment/engine-version.ts` until then).
  - Confirm or change the two proposed `currentBalance` input shapes (open items).
  - The CL 39 balance terms (goal deposits, investments) in `currentBalance`.
  - The brief's follow-up list.
- **WS2:**
  - Move the domain error codes into `core/errors.ts` if wanted. Today they live in each module's `errors.ts`.
  - Add engine `src` and data to `apps/api` turbo build inputs.
  - `toMe` onboarding flags can call `isQuizTaken` and `getTrackerRow`.
  - **Release blocker:** wire `requestDeletion(deps, userId, 'under_18')` in `assessment/deletion-hook.ts` to the privacy module's deletion.
  - `users.status` and `referred_by` items from the brief.
- **Orchestrator (contract-change):**
  - Add `profile_version_conflict` to `ErrorCode`. The api returns it with 409 today.
  - Add a reversal `detail` for a cancelled no-spend day. It is `null` today.
  - Add `statements.file_deleted_at`.
  - Add an idempotency store for `POST /bills/{id}/paid`.
