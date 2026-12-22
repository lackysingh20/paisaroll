# WS-8 status: Mobile features (Spends, Goals, Insights, Rewards, You)

_Branch `ws8/sync-test-ids` · worktree `../paisaroll-ws8` · updated 2026-12-16_

## Milestone

**M1 Spends and adding entries (offline-first): built in code and tests, with concerns.** Not checked on a device yet (below). The WS3 test row is updated with the owner's approval (below).
**M2 Goals, bills, statements, tools: built in code and tests, with concerns** (2026-12-15). Not checked on a device (below). Coins and rewards screens are M4.
**M3–M4: not started.**

Owner decisions for this session (2026-12-14):
1. Start WS8 in this account.
2. Shared components: build minimal local versions in WS8's folders and ask WS3 to promote them.
3. M1 scope: spend and income entries; Investment hidden until signed off; P-VoiceText typing only, with the 10-item limit behind one constant; no mic until Q15 and a speech package are approved.
4. Device checks: Android when on mains power; iOS after WS3's iOS build, with space free.

## Done (with evidence)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | **Outbox.** Screens use WS3's encrypted outbox through `useOutbox()` from `@/core/outbox` (merged to `main`). WS8's copy of the interface is deleted. Screen tests serve an in-memory fake of the same interface in place of the root `OutboxProvider`, as WS3's interface allows; the fake never syncs | `@/core/outbox`; test fake in `testing/memory-outbox.tsx` | Used by every screen test |
| 2 | **Money card on the phone** (PRD §6.18 rule 11). The server's `GET /tracker/summary` wins. Entries saved since its `asOf` (live and not rejected) are applied on top, so ₹ a day changes at once offline (AC2). Lifestyle left and "beyond your Roll" use the default buckets until the category map syncs. "Update your balance" shows when the balance is ₹0 or less; a positive balance with nothing left shows "₹0 a day" (PRD §6.2) | `model/summary.ts` | `summary.test.ts` (7) |
| 3 | **IST days and labels.** Today in Asia/Kolkata whatever the phone's zone; the allowed entry dates come from the engine's `entryDateStatus` (current cycle, plus the closed one until salary day + 6, CL 63; never the future); cycle and day labels per copy-style §8; the salary day recovered from a cycle's dates | `model/dates.ts`, `ui/labels.ts` | `dates.test.ts` (8) |
| 4 | **Entry rules.** ₹1–₹10,00,000; note ≤ 40; dictionary suggestion from "What was it?" (no match leaves the category empty, not Other); the 5 most-used categories first, then More for all 11 (CL 61) | `model/form.ts` | `form.test.ts` (6) |
| 5 | **Typed message parse** on the engine's rules parser (D7). Dates from aaj/kal/parso, checked against the window; Other is flagged "Check category"; at most 10 items (PROPOSED) | `model/parse.ts` | `parse.test.ts` (5) |
| 6 | **P-Spends.** Title, cycle chip → P-CyclePicker, money card (balance, outdated I07, update balance, not set up, offline with the saved copy, offline or error with Try again, skeleton), add bar (typing opens P-VoiceText), "+" → P-AddSheet, Recent (last 5, PROPOSED) with "Waiting to sync"; rejected rows say why, with Fix and Delete (offline-sync §6); empty state per copy-style §9.3 | `SpendsScreen.tsx`, `ui/MoneyCard.tsx`, `ui/AddBar.tsx`, `ui/EntryRow.tsx` | `spends.test.tsx` (5 P-Spends, 2 sync states) |
| 7 | **P-AddSheet.** Spend, many at once, income, update balance (disabled with "Needs internet" offline), "No spend today" only while today has no entries and no mark (CL 33) | `ui/AddSheet.tsx` | `spends.test.tsx` (offline row, No spend today) |
| 8 | **P-Entry.** Add or edit a spend or income: keypad amount, autofocused, formatted as you type and read in words; note; category chips; income source; date sheet; Save → outbox, light haptic, toast "Saved ₹250" read as "Saved two hundred fifty rupees", or "Saved. Waiting to sync" offline (accessibility §3.3); errors say what to do; Delete → ConfirmSheet | `EntryScreen.tsx`, `ui/AmountField.tsx`, `ui/CategoryPicker.tsx`, `ui/DateField.tsx`, `ui/Toast.tsx` | `spends.test.tsx` (6) |
| 9 | **P-VoiceText (typing).** Live parse, "PaisaRoll understood" rows read in words, category change sheet, remove, "Left until salary after this", "Save N spends" with `source: text`; a part with no amount, or a date before the last cycle, blocks saving until fixed; no mic | `features/voice/` | `voice.test.tsx` (6) |
| 10 | **P-EntryList.** This cycle from the phone, grouped by day, newest first, filters All · Spends · Income (and `category` for insights later); a closed cycle from `GET /cycles/{start}/entries`, read-only, with offline and error states | `EntryListScreen.tsx` | `lists.test.tsx` (4) |
| 11 | **P-CyclePicker.** `GET /cycles`, newest first; this cycle returns to Spends; a closed one opens P-EntryList read-only | `CyclesScreen.tsx` | `lists.test.tsx` (1) |
| 12 | **P-Balance.** ₹0–₹50,00,000; `PUT /tracker/balance`; the returned summary is kept for offline; offline keeps the input and says it needs internet | `BalanceScreen.tsx` | `lists.test.tsx` (3) |
| 13 | **Routes** (thin): `(tabs)/spends.tsx` (stub replaced), `entry/new.tsx`, `entry/[id].tsx`, `voice.tsx`, `entries.tsx`, `cycles.tsx`, `balance.tsx` | `src/app/` | — |
| 14 | **Strings**: `spends` and `voice` namespaces, English, Hindi-ready | `features/*/strings/` | `tsc` |
| 15 | **P-Goals, P-GoalDetail, P-GoalEdit, P-Deposit** (PRD §7): emergency fund first, up to 5 custom goals, Achieved group, empty state; detail with progress and deposits; edit with tiles, target and by-when (3 / 6 / 12 months); deposits through the outbox; online-only writes say "Needs internet" (PRD §7.7) | `features/goals/` | `goals.test.tsx` (18), `goals.test.ts` (7) |
| 16 | **P-Bills, P-BillEdit, Mark paid** (PRD §6.16–§6.17): unpaid first by due date in calm words, paid this cycle below; Mark paid (amount can change) and Skip; add or edit with name, amount, due day, repeat and reminders; the whole switch row is one switch (components §9–§10); offline shows the saved list with changes disabled | `features/bills/` | `bills.test.tsx` (10), `bills.test.ts` (3) |
| 17 | **P-EMI** (PRD §11): loan type control, amount and interest as slider + typed box with the range under the track, tenure chips (home 5–30 years in 5s, personal and card 3–24 months: owner 2026-12-15), live result from the engine (SH §9 check value), DIS-11 under it, "This EMI is N% of your salary" once the tracker is set up (no 40% line: owner 2026-12-15), Add as an EMI reminder → P-BillEdit in EMIs; no offer buttons; `emi_calculated` after 1 s, `emi_reminder_created` on save | `features/emi/`, `app/tools/emi.tsx` | `emi.test.tsx` (6), `calculator.test.ts` (6) |
| 18 | **P-StmtUpload, P-StmtPattern, P-StmtReview** (PRD §6.13–§6.15): system document picker (PDF only, ≤ 10 MB checked first), optional password never kept, checklist, statement tick every upload, parser messages as given, DIS-9; pattern with average, 6 bars (highest, part month), where it goes, usual spend as a pattern (Q6), what was found, mismatch warning; review with one switch per item, the 7-day balance rule, this cycle's spends off with likely duplicates unticked, Apply sets the tracker up when there's none; statement row on P-AddSheet | `features/statements/`, `app/statement/` | `statements.test.tsx` (7), `review.test.ts` (6) |
| 19 | **Statement upload request.** The typed client sends bodies as text, so the PDF goes in its own multipart request with Expo's fetch and an expo-file-system `File`, the session's fresh token (`ensureFresh` added to `useSession`), a 60 s limit, and the cached copy deleted afterwards (ADR 0800) | `statements/data/upload.ts` | `statements.test.tsx` (upload) |

### Mutation check (each planted bug failed tests, then was removed)

Unsynced spends ignored by the money card (5 fail) · no "Waiting to sync" chip (1) · tomorrow allowed as a date (6) · "No spend today" always offered (1).

### Commands run after the last change (2026-12-15)

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 55 passed, 55 total
Tests:       458 passed, 458 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (77 client events)
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

## Test IDs for Maestro (2026-12-16, WS9 request)

ADR 0900 selects by `testID` only. Added, with no change in behaviour: `goal-tile-*`, `goal-by-*`, `goal-save`, `goal-add-money`, `goal-take-out`, `deposit-save`, `milestone-ok`, `category-*` (entry and voice category chips), `item-<n>-category` (1-based position in the parsed list). Mobile tests 544/544.

Bills, for J17 (branch `ws8/bills-test-ids`): `bill-due-day-<day>`, `bill-category-<id>`, `bill-save`, and `bill-mark-paid` on every unpaid row (one shared ID; a flow taps the first). Two new tests check them. Mobile tests 546/546. The empty state's Add has no ID (`EmptyState`'s action takes none, WS3); the flow opens `/bills/new` directly.

Sync, for J12 (branch `ws8/sync-test-ids`): `waiting-to-sync` on a row's "Waiting to sync" chip (not `entry-…`, which an existing test uses to find rows). One new test; mobile 547/547. The row is an accessible `Pressable`, so iOS may hide the chip from Maestro; J12 runs on Android only (airplane mode).

**Found while writing J12 (journeys J12 steps 3 and 6):** no offline banner on the tab screens, and no I10 "All caught up. {n} spends synced." toast; `offline_banner_shown` and `sync_completed` are declared in `core/telemetry/events.ts` but never sent. The banner has no layout in `docs/design` (owner's call before it's built); I10's copy is in notifications.md and it would use the existing toast.

**Found while writing J19:** the parser-improvement prompt after the first category correction (consents.md §4.4; journeys J19 step 3) isn't built.

## Idempotency keys on a phone (2026-12-17, fixed by the orchestrator)

- **Bug:** marking a bill paid and adding money to a goal did nothing on a phone: the nightly emulator run tapped Save and no request left the app. `newIdempotencyKey()` called Web Crypto's `crypto.randomUUID`, which Hermes doesn't have; Jest runs on Node, which does, so the screen tests passed.
- **Fix:** the key comes from `expo-crypto`'s `randomUUID` (already a dependency, used by the quiz draft). New test `spends/data/remote.test.ts` (red before, green after). Mobile lint, typecheck, tests 557/557. The next emulator run passed J16 (goal deposit) and J17 (bill mark-paid).
- **Still open (WS8):** J12: a spend saved offline uploads about 4 seconds after the network is back (POST /entries 200, then the pull), but its row still says "Waiting to sync" 30 seconds later, in two runs out of two. The sync engine's tests cover this path and pass in Jest; next step is device logging or a Hermes-side check (WS-4.md, nightly workflow).
- **J12 evidence so far (run 50087623932, 2026-12-17):** the only pending row on Spends is J12's own spend, and its POST /entries got a 200 at 15:41:48, so the server has it. The money card still said "You're offline. Showing what we had saved." 30 s later, so the screen didn't refresh at all. The scheduler swallowed any exception from a sync without a trace, and the nightly's end-of-run logcat dump had already lost J12. Branch `ws8/sync-trace`: a sync that throws now logs `sync_failed <ErrorName>` (the name only: a query error's message can carry entry values), each sync logs `sync_done <state> <pending> <stuck> <pending spends>` (counts only; temporary), and the nightly streams the app's JS log for the whole run (`app-js.log`, in the job log and the artifact).
- **Trace run 50122816698:** no `sync_failed` at all, so the sync didn't throw. J12's spend uploaded at 18:29:12 (POST 200, then two pulls) and the row still said "Waiting to sync" 30 s later. Next run adds `sync_done` to tell a stale table from a stale screen.
- **Cause found (run 50134463688):** `sync_done done 0 0 0` at 19:53:38, so the table had the spend as synced while the row still said "Waiting to sync": the screen was stale. The app ships with the React Compiler (`app.json` `experiments.reactCompiler`), which caches `outbox.listEntries(...)` because the outbox object never changes; `useOutboxVersion` re-rendered the screen but the cached rows came back. Jest never ran the compiler (jest-expo's babel caller doesn't ask for it), so the tests passed on code the phone doesn't run.
- **Fix (branch `ws8/sync-trace`):** Jest now compiles with the React Compiler, like the app (`jest.config.js`). That turned 3 existing tests red (offline save shows "Waiting to sync", the waiting-to-sync test ID, No spend today). `useOutboxVersion` became `useLiveOutbox`, which returns a new outbox view after each change (`useSyncExternalStore`); Home, Spends and the entry list read through it, and pass the stable outbox to hooks that subscribe or fetch. Mobile 560/560 with the compiler on. The temporary `sync_done` log is removed; `sync_failed` stays.
- **Found with it (not fixed):** the money card's "offline" line only clears when the screen regains focus, not when the connection comes back (`useTrackerSummary` refreshes on focus only).

## Device check: not done

Not started; M2's screens (goals, bills, EMI, statements) join the list, and the two new native modules (ADR 0800) need a new development build. The cloud session that built M2 has no emulator or simulator. The Mac was on battery (25%, about 40 minutes left), had 4.7 GB free disk, and another session's Android emulator was running. Screenshots need a signed-in user with tracking set up against the local Compose stack (P-Setup is WS7's M2 and isn't built), so the check also needs that stack running. Pending: Android and iOS, light and dark, plus landscape and 200% text for P-Spends and P-Entry (CL 65), TalkBack and VoiceOver.

## Owner's decisions

- **2026-12-15:** EMI tenure chips (home 5, 10 … 30 years; card as personal); the salary-share line without the lenders' 40% sentence; Add as an EMI reminder in place of the hidden loan buttons; the bill form's existing "EMI calculator" link is the way in until P-You; interest in 0.1% steps, typed to two decimals; `expo-document-picker` with an ADR; build the statement rules as the PRD proposes (Q6 and the statement rows of Q19 recorded as decided).
- **2026-12-15:** `bills.test.tsx` awaits the list's `unmount()` before the offline render (an unawaited act broke every later test in the file); screen tests serve the in-memory outbox in place of the root `OutboxProvider` (import path and one `jest.mock` line per file, no assertion changed).
- **WS3's `app-shell.test.tsx` row `['/spends', 'Spends', 'No spends yet']`** asserts the placeholder that the WS8 brief says to replace. Signed out, the real Spends screen shows the "Track your salary and save for a goal" card, so the row fails. **Decided (owner, 2026-12-15):** allowed, as for WS7's rows. The row is now its own test that opens `/spends` and checks the real screen's signed-out card; `app-shell.test.tsx` passes 14 of 14.

## Found while testing

WS3's `SkeletonBlock` runs an endless `Animated.loop`. Mounted in a tab under a full-screen flow, it made 5 of WS7's quiz tests fail: typed input didn't stick. WS8 no longer shows a skeleton while signed out, so those tests pass again. Any tab that keeps a skeleton up while unfocused will hit the same thing (request to WS3 below).

## PROPOSED items used (need sign-off; each sits behind one constant or string)

- 10 items per typed message (`MAX_ITEMS_PER_MESSAGE`).
- Last 5 entries in Recent (`RECENT_COUNT`).
- Lifestyle left and "beyond your Roll" on the balance card (PRD §6.6 row 2).
- "₹0 a day · your bills and planned savings use what's left" (PRD §6.2).
- P-Balance helper text (PRD §6.3).
- Toast shown for 4 s (components.md §33).
- EMI: slider steps (100 equal amount steps), `rate_band` values (whole percents in fives), labels "Loan amount", "Interest rate", "Tenure", the out-of-range messages and "Fix the amount or rate above to see your EMI."
- Statements: wording marked PROPOSED in `statements/strings/en.ts` (checklist title, reading message, part month, "We found" rows, review rows, "Added from your statement"); the findings live in memory only, so a restarted app asks for a new upload; day wording "day 5" rather than ordinals.
- P-AddSheet statement hint "Find your salary, bills and pattern".

## Not built in M1, and why

- **Parser-improvement prompt** (consents §4.4; moment `parser_prompt`; `POST /parser/corrections`). The consent grant needs the notice version from `GET /config`, which WS3's config client (M2 step 14) serves; it isn't on `main`.
- **Mic and on-device speech.** Waiting on Q15 and an ADR for a speech package (owner, 2026-12-14).
- **Investment entries; the refund "Which category was this for?" question.** Both Proposed (categories §8.3–§8.4).
- **Goal card and upcoming bills on P-Spends; goal-deposit row on P-AddSheet.** Built 2026-12-20 (section below).
- **Insights segment.** M3.
- **Analytics events** (`entry_added`, `text_parsed`, …). WS3's telemetry is on `main` now; only the EMI events are sent so far.
- **Sheet presentation.** The entry, balance and cycles routes open as full screens: their presentation is set in the root `_layout.tsx` (WS3's).
- **No preselected category.** components.md §12 proposes preselecting the most-used one; PRD §6.8 is silent, so nothing is preselected unless "What was it?" matches the dictionary.

## Requests

To WS3:
1. Promote to `packages/ui` when ready: Toast (with a spoken label), AmountInput keypad variant (`ui/AmountField.tsx`), ListRow entry variant (`ui/EntryRow.tsx`), VoiceInputBar (`ui/AddBar.tsx`); WS7's BottomSheet and ConfirmSheet are reused as they are.
2. Mount one ToastHost app-wide (Home saves from the add bar too); WS8 hosts one per screen until then.
3. Present `entry/new`, `entry/[id]`, `balance` and `cycles` as sheets, and `voice` as a modal (screens.md §5), in the root layout.
4. Snapshot key `tracker`: WS8 stores `TrackerSummary` there. Please confirm or name another key.
5. `SkeletonBlock`: stop the pulse while its screen isn't focused, or let callers pause it (above).
6. ~~When the outbox merges, WS8 swaps `useEntriesOutbox` for `useOutbox()` and deletes its copy and fake.~~ Done 2026-12-15: screens use `useOutbox()`; the fake is kept for screen tests only.

## Next

1. Owner OK to merge `ws8/mobile-features` into `main`.
2. Device check (Android first, then iOS) on a new development build, light and dark.
3. M3: insights, the weekly check-in and the monthly read, against WS6's M3 routes.

## Insights (M3, branch `ws8/insights`, 2026-12-20)

- Built: the Insights segment in Spends (`/spends?view=insights`) with P-Bucket, P-CategoryMap, P-DayMap, P-MoneyType, P-MoneyTypeReveal, P-Grade and P-Share (text only). The Home insight card opens Insights. The day map opens `/entries?day=`.
- Evidence: mobile 602 tests passing on the branch; Maestro flow `e2e/flows/insights/flow.yaml` passed on Android (run 50580918880) and iOS (run 50580920556). New sweep `e2e/sweeps/flow-order.mjs` in CI.
- PROPOSED, needs owner sign-off: the money-type names "Shopaholic" and "Payday Splurger" (shame-language risk under rule 5; renames not chosen yet).
- Share is text only: an image card needs a package and an ADR.
- Waiting on data (lane `ws6/insights-data`): per-category usual spend (P-CategoryMap) and the bucket year view (P-Bucket).

## Rewards (M3, branch `ws8/rewards`, 2026-12-20)

- Built: P-Rewards (`/rewards`), P-CoinHistory, P-Themes, P-FreezeSheet, P-StreakSheet, P-BadgeSheet (`features/rewards/**`, routes in `app/rewards/**`). Home links: `home-coins-open`, `home-streak-open`, `home-freeze-get`. The three sheets are `transparentModal` entries in the root `_layout.tsx`.
- Evidence: mobile 601 tests passing on the branch; Maestro flow `e2e/flows/rewards/flow.yaml` passed on Android (run 50585091504, 17/17) and iOS (run 50585093376).
- Waiting on data (lane `ws6/insights-data`): pending coins on the summary. Until then the pending line is hidden.
- Coins have no cash value: every coin surface says so; freezes cost coins only.

## Parser-improvement prompt and entry events (2026-12-20, branch `ws8/parser-prompt-events`)

Two items from "Not built in M1" above. No new dependency; nothing in `src/core`, `app/_layout.tsx`, `packages/ui` or other features changed.

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | **Parser-improvement prompt** (consents §4.4; journeys J19 step 3). On P-VoiceText, changing a parsed item to a different category opens the prompt once per account, with the §4.4 text and the item's words. Shown only when the server can take the answer: `GET /me/moments` has loaded without `parser_prompt`, `GET /consents` has loaded without a grant, and `/config` has `consent.parser_improvement.version`. **Allow** → `PUT /consents/parser_improvement` (granted, that version) and `PUT /me/moments/parser_prompt`. **No thanks** → the moment only. Already granted (e.g. in P-Privacy) → no prompt | `voice/useParserImprovement.ts`, `voice/VoiceTextScreen.tsx`, `voice/strings/en.ts` | `parser-prompt.test.tsx` (4) |
| 2 | **`POST /parser/corrections`**, with the consent only: on "Save N spends", one correction per kept item whose category the user changed: the words lower-cased, any word with a digit or `@` dropped, letters only, ≤ 60 characters, plus the category and `ENGINE_VERSION`. Nothing else, no user id in the body | `voice/model/correction.ts` | `correction.test.ts` (3), `parser-prompt.test.tsx` |
| 3 | **Entry events** (events.md §4.4) through `track()` from `@/core/telemetry/analytics`: `entry_added` (P-Entry, each saved P-VoiceText item, and "No spend today" as `type: no_spend`), `no_spend_marked`, `entry_edited` (`fields`, `category_changed`), `entry_deleted` (P-Entry, P-Spends and P-EntryList), `text_parsed`, `parse_saved`, `balance_updated`, `balance_outdated_shown`, `cycle_viewed`. Amounts only as `amount_band` (reusing the EMI's `amountBand`); notes never sent | `spends/model/events.ts`, `EntryScreen.tsx`, `SpendsScreen.tsx`, `EntryListScreen.tsx`, `BalanceScreen.tsx`, `VoiceTextScreen.tsx` | `events.test.ts` (5), `analytics.test.tsx` (8), `parser-prompt.test.tsx` (2) |

Mutation check (planted, failed, removed): corrections sent without the consent (2 fail); prompt shown though already seen (1); `backdated` always false (1).

### PROPOSED (docs silent)

- The prompt is a BottomSheet (as the category sheet), title, body, Allow, No thanks. Closing it (scrim, Android back) counts as No thanks.
- Allow failing (offline or server error): the prompt closes, nothing is recorded, it isn't asked again on that visit, and comes back at the next correction on a later visit.
- Corrections are sent once, at save, best effort: not queued offline, and lost if that request fails.
- `text_parsed`: once per visit, for the last parse shown, when the screen is left (save, Close or unmount); typing re-parses on every key, so one event per key would flood. `items_parsed` counts what the parser read, before removals (removals are in `parse_saved.items_removed`).
- `entry_edited.fields` names: `amount`, `note`, `category`, `source` (income kind), `date`.
- `entry_deleted.age_days` bands (events.md names the band but not its values): days since the entry's date, `0`, `1_6`, `7_29`, `30_plus`.
- `balance_outdated_shown`: once per P-Spends visit and reason; `salary_not_credited` → `salary_day`, `stale` → `eight_days`. `balance_updated.was_outdated` reads the saved tracker summary before the PUT.
- "No spend today" sends both `no_spend_marked` and `entry_added` (`type: no_spend`, no amount band), since the "logging 3+ days" KPI counts no-spend markers through `entry_added`.

### Not done here (outside this lane, or no trigger yet)

- `statement_upload_started` (`from: add_sheet`): its trigger is P-StmtUpload opening, in `features/statements`.
- `screen_viewed`, `error_shown`, `offline_banner_shown`, `sync_completed`: app-wide; better sent once from the router or core than per screen (request to WS3).
- `voice_started`: no mic yet (Q15).
- Per-user parser memory (categories §9.4 rule 1): Proposed, not signed off.
- Device check of the prompt: not done (no emulator here). Opening a second Modal just as the category sheet closes may need a short delay on iOS.

### Commands run after the last change (2026-12-20)

## Spends goal card, upcoming bills, goal deposit (2026-12-20, branch `ws8/spends-goals-bills`)

Built from PRD §6.6 rows 3 and 5 and §6.7, with the existing `useGoals()` and `useBills()` hooks; no API change. Not checked on a device (same blockers as above).

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | **Goal card** (row 3): the active emergency fund, else the active goal nearest its date (no date last), as GoalProgress with "₹6,000 of ₹15,000 · by Mar" → P-GoalDetail. No active goal: "Set a goal" card → P-GoalEdit, disabled with "Needs internet" offline | `spends/ui/GoalCard.tsx`, `goals/model/goals.ts` `spendsGoal` | `goals.test.ts` (4 new), `goals-bills.test.tsx` (3) |
| 2 | **Upcoming bills** (row 5): the next 3 unpaid bills due before the next salary, by due date, in P-Bills' due words (no "overdue", R5); a row and See all → P-Bills; no bills: "Add rent, EMIs and bills to get reminders" with Add a bill → P-BillEdit | `spends/ui/UpcomingBills.tsx`, `bills/model/bills.ts` `upcomingBills` | `bills.test.ts` (3 new), `goals-bills.test.tsx` (3) |
| 3 | **Goal-deposit row** on P-AddSheet: "Add money to a goal" → a goal picker in the same sheet (active goals, emergency fund first) → P-Deposit (`/goals/<id>/deposit`); online only ("Needs internet"); no active goal, no row | `spends/ui/AddSheet.tsx` (two optional props), `SpendsScreen.tsx` | `goals-bills.test.tsx` (3) |

Order on P-Spends follows PRD §6.6: balance card, goal card, add bar, upcoming bills, recent.

**Test IDs:** `spends-goal-card`, `spends-set-goal`, `upcoming-bills`, `upcoming-bill-<bill id>`, `upcoming-bills-see-all`, `upcoming-bills-add`, `add-goal`, `goal-picker`, `goal-pick-<goal id>`, `goal-picker-back`.

**Mutation check:** bills due after salary shown (1 fail; the first version of the tests missed this, so a test was added) · emergency fund not preferred (2) · goal row shown with no goals (1).

**PROPOSED (copy and behaviour, PRD silent):**
- "Pick a goal and add what you saved" (row hint), "Which goal?" (picker title), "Back".
- "No bills due before your salary." when bills exist but none is due before salary day.
- With no salary date known (summary not loaded), the upcoming list ignores the salary cut-off.
- The goal card and bills block show nothing while loading or when nothing could be read (no skeleton: see the `SkeletonBlock` note above).
- The goal row is hidden when there's no active goal; the picker is shown even for one goal.
- A paid or skipped bill never shows in Upcoming; a missed one ("Not marked paid yet") does, first.

**Not done / requests:**
- Home's add sheet has no goal row: `HomeScreen.tsx` (WS7's) would pass `goals` and `onChooseGoal` to `AddSheet`, both optional, as Spends does.
- Bills are still cached in memory only, so after an app restart offline shows no bills block (WS3 snapshot key request above).

**Commands (after the last change):**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 70 passed, 70 total
Tests:       588 passed, 588 total

Test Suites: 67 passed, 67 total
Tests:       582 passed, 582 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (77 client events)
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

## You (M4 item 13; branch `ws8/you-area`, 2026-12-20)

**Built in code and tests, with concerns.** Not checked on a device: the nightly emulator run covers it after merge (owner, 2026-12-20). Owner's scope for this lane: P-You, P-ProfileEdit, P-PhoneChange, P-Reminders, P-Privacy, P-Export, P-Delete, P-Help, P-FAQ, P-Legal and P-Referral (`/invite`); rows open the screens that already exist (EMI, salary, plan inputs, level, bills) rather than copies.

| Screen | Route | Where | Tests |
|---|---|---|---|
| P-You (PRD §10.2): profile card, rows in PRD order, haptics switch, Appearance (information only), Log out with ConfirmSheet (unsynced warning), version and support ID | `(tabs)/you.tsx` | `features/you/YouScreen.tsx` | `you.test.tsx` (9) |
| P-ProfileEdit (§10.3): name per contract `UpdateMeRequest`, optional email, checked on Save | `you/profile.tsx` | `ProfileEditScreen.tsx` | 1 |
| P-PhoneChange (§10.3): OTP to the new number; "already linked" wording for `phone_in_use` | `you/phone.tsx` | `PhoneChangeScreen.tsx` | 1 |
| P-Reminders (§10.4): master switch = `reminders` consent; six switches and the daily time (8:00 am–9:45 pm, 15-minute steps) via `PUT /notification-prefs`; OS-off banner with Open settings; online only | `you/reminders.tsx` | `RemindersScreen.tsx` | 4 |
| P-Privacy (§10.5): consents with version and date; required ones explain and offer P-Delete; optional switches with the §4.9 confirmations (analytics through `useTelemetry`); statements with Delete data; export, delete; processors (dpdp §7); Grievance Officer; DIS-10 | `you/privacy/index.tsx` | `PrivacyScreen.tsx` | 3 |
| P-Export (§10.6): fresh OTP → requested → ready (download in the in-app browser) → expired | `you/privacy/export.tsx` | `ExportScreen.tsx` | 3 |
| P-Delete (§10.7): what happens, coins, unsynced warning, OTP, final ConfirmSheet, then sign-out | `you/privacy/delete.tsx` | `DeleteScreen.tsx` | 2 |
| P-Help (§10.8): WhatsApp with only the support ID, Call 9am–9pm IST with the hours note (AC5), FAQ search | `you/help/index.tsx` | `HelpScreen.tsx` | 3 |
| P-FAQ | `you/help/[faqId].tsx` | `FaqScreen.tsx` | 1 (+ open from Help) |
| P-Legal (§10.9): four W-03 pages in the in-app browser, DIS-1, version | `you/legal.tsx` | `LegalScreen.tsx` | 1 |
| P-Referral (§9.8): code (spelled out for screen readers), how it works, WhatsApp and system share, counts by status, empty, monthly cap | `invite.tsx` | `ReferralScreen.tsx` | 4 |
| Rules: name, email, time slots, support ID, IST hours, FAQ search, IST dates | — | `model/rules.ts` | `rules.test.ts` (26) |

Commands run after the last change: `npm run lint` (exit 0), `npm run typecheck` (exit 0), `npm test` in `apps/mobile`: 623 passed, **1 failed**: WS3's `core/shell/app-shell.test.tsx` "/you shows its placeholder", which expects the stub this lane replaces. Not edited (CLAUDE.md §7, §8): waiting for the owner, as the Spends and Goals rows were. `pnpm turbo run …` couldn't spawn its tasks in the cloud container ("Exec format error" from the pnpm shim); the same three scripts were run directly.

### You: test IDs (kebab-case)

Prefix pattern for shared pieces: every pushed screen's Back is `{screen}-back`; ConfirmSheets are `{id}-sheet`, `{id}-cancel`, `{id}-confirm`; OTP forms are `{id}-phone`, `{id}-send-code`, `{id}-code`, `{id}-submit`, `{id}-resend`, `{id}-error`.

- **P-You** `you-screen`: `you-profile-card`, `you-profile-edit`, `you-row-level`, `you-row-plan-inputs`, `you-row-salary`, `you-row-goals`, `you-row-bills`, `you-row-categories`, `you-row-rewards`, `you-row-invite`, `you-row-reminders`, `you-haptics-switch`, `you-row-appearance`, `you-row-privacy`, `you-row-help`, `you-row-emi`, `you-row-legal`, `you-log-out` (button; sheet `you-log-out-sheet`, `-cancel`, `-confirm`), `you-footer`.
- **P-ProfileEdit** `profile-screen`: `profile-name`, `profile-email`, `profile-change-phone`, `profile-save`, `profile-error`, `profile-retry`, `profile-screen-back`.
- **P-PhoneChange** `phone-screen`: OTP form `phone-change-*`, `phone-screen-back`.
- **P-Reminders** `reminders-screen`: `reminders-master-switch`, `reminders-daily-switch`, `reminders-daily-time`, `reminders-checkin-switch`, `reminders-salary-day-switch`, `reminders-goals-levels-switch`, `reminders-coins-invites-switch`, `reminders-bills-switch`, `reminders-os-off-banner`, `reminders-open-settings`, `reminders-time-sheet`, `reminders-time-HHMM` (e.g. `reminders-time-2100`), `reminders-time-close`, `reminders-error`, `reminders-retry`, `reminders-screen-back`.
- **P-Privacy** `privacy-screen`: `privacy-consent-terms-privacy`, `privacy-consent-account-updates`, `privacy-consent-reminders-switch`, `privacy-consent-analytics-switch`, `privacy-consent-parser-improvement-switch`, `privacy-consent-marketing-switch`, `privacy-required-*` (sheet), `privacy-statement-{id}`, `privacy-statement-delete-{id}`, `privacy-statement-delete-*` (sheet), `privacy-download`, `privacy-delete-account`, `privacy-processors`, `privacy-grievance-email`, `privacy-disclaimer`, `privacy-error`, `privacy-retry`, `privacy-screen-back`.
- **P-Export** `export-screen`: `export-request`, OTP form `export-otp-*`, `export-status`, `export-download`, `export-retry`, `export-screen-back`.
- **P-Delete** `delete-screen`: `delete-unsynced-warning`, OTP form `delete-otp-*`, `delete-final-*` (sheet), `delete-screen-back`.
- **P-Help** `help-screen`: `help-whatsapp`, `help-call`, `help-hours`, `help-email` (only when no numbers are configured), `help-support-id`, `help-faq-search`, `help-faq-{faqId}`, `help-screen-back`.
- **P-FAQ** `faq-screen`: `faq-answer`, `faq-not-found`, `faq-contact`, `faq-screen-back`. FAQ ids: `not-a-bank`, `no-passwords`, `offline`, `coins`, `reminders`, `download-data`, `delete-account`.
- **P-Legal** `legal-screen`: `legal-terms`, `legal-privacy`, `legal-grievance`, `legal-disclaimer` (the Disclaimer page row), `legal-dis-1` (the DIS-1 block), `legal-version`, `legal-screen-back`.
- **P-Referral** `invite-screen`: `invite-code`, `invite-share-whatsapp`, `invite-share`, `invite-status`, `invite-status-joined`, `invite-status-finishing-setup`, `invite-status-rewarded`, `invite-status-not-eligible`, `invite-empty`, `invite-cap-reached`, `invite-retry`, `invite-screen-back`.

### You: PROPOSED items (need sign-off)

1. **Own-number OTP for export and delete:** `SendOtpRequest` needs the full phone, but the app only has `phoneMasked`, so the user types their number (helper shows the masked one) and `phone_mismatch` gets "That isn't the number on your account."
2. **Support ID** = last 8 hex digits of the user id (the random end of a UUIDv7). No contract field yet.
3. **Support numbers** from `/config` values `support.whatsapp` and `support.phone`; without them P-Help offers `grievance@paisaroll.com`.
4. **FAQ articles** bundled in the string table (7, from rules already in the docs), until the app can read `content` of kind `faq`.
5. **Last export id** kept on the phone (MMKV `paisaroll.you`), since there's no way to list export requests.
6. Grievance and disclaimer URLs `paisaroll.com/grievance` and `/disclaimer`; every string marked `// PROPOSED` in `features/you/strings/en.ts`.

### You: requests

- To the orchestrator (`contract-change`): an app route for FAQ `content`; a support ID on `Me`; `GET /privacy/export` (latest request); support numbers in `/config`; notice-change data for P-Privacy's "What's changed".
- To WS3: a `deleted` sign-out reason so P-Welcome can show the deleted banner (P-Delete signs out with reason `user` today); promote ListRow/SwitchRow (`features/you/ui/rows.tsx`); `you.emptyTitle` and `you.emptyBody` in the shell strings are now unused; update or approve the app-shell test row above.
- To the rewards and insights lanes: P-You links to `/rewards` and `/categories`, which those branches add.
- Not built: Copy code on P-Referral (needs a clipboard package and an ADR); open-source licences on P-Legal (no licences screen or file yet).

## You follow-ups: Copy code and open-source licences (2026-12-20, branch `ws8/you-followups` from `ws8/you-area`)

Builds the two items under "Not built" in the You requests above.

- **Copy code on P-Referral** (PRD §9.8 code card "Copy"): a text button under the code writes it to the clipboard with `expo-clipboard` (ADR 0801, write only, no permission), shows the toast "Code copied" and sends `referral_link_shared` with `channel: copy` (events.md already lists that value). Works offline from the saved copy. `expo-clipboard` was added with `expo install` in offline mode (`EXPO_OFFLINE=1`), because api.expo.dev is blocked in this cloud session; the version, `~58.0.4`, is the one in SDK 58's bundled module list. It's a native module: **the next development build must be rebuilt** before Copy works on a device.
- **Open-source licences** (PRD §10.9): P-Legal has an "Open-source licences" row after DIS-1 and before the version (the PRD's order) → `/you/licences`, a list of packages with version and licence; tapping a row shows its licence text in place (selectable). The list is `features/you/data/licences.json`, bundled and committed, so it works offline. `scripts/licences.mjs` (no dependencies; ADR 0802) writes it from `expo export --source-maps`: every package with code in the Android or iOS bundle, plus the app's direct dependencies (native-only modules). Today: 84 packages, 134 KB, all MIT, ISC or Apache-2.0 (two are "MIT AND …").
  - `pnpm --filter @paisaroll/mobile licences:generate` exports and rewrites the file. Run it after any dependency change.
  - `build` (run by CI) now exports with `--source-maps` and ends with `licences.mjs --check dist`, failing when the file is out of date. Checked: removing one entry makes it exit 1.
  - A Jest test also fails if a direct dependency is missing from the file.

**Test IDs:** `invite-copy`; `legal-licences`; `licences-screen`, `licences-screen-back`, `licence-<package name>` (row), `licence-<package name>-text` (open text). Names are unique in today's list; if two versions of one package ever ship, their rows share an ID.

**Tests:** `you/you-followups.test.tsx` (6): copy, the P-Legal row, list and open text, the no-licence-file line, the list covering every direct dependency, every entry having a licence. The 4 screen tests failed before the code. On the first green run one of my new tests used a matcher this Testing Library version doesn't have (`toHaveAccessibilityState`); it now uses `toBeExpanded()`. No existing test changed.

**PROPOSED (need sign-off):**
- Copy: label "Copy" (PRD) read as "Copy your invite code"; toast "Code copied".
- Licences: title "Open-source licences"; intro "PaisaRoll is built with these open-source packages. Tap one to read its licence."; for a package with no licence file, "This package doesn’t include its licence text. Its licence is {licence}." (9 today: four `@react-native/*` packages, drizzle-orm, expo-router, metro-runtime, react-native-mmkv, standard-navigation).
- The licence text opens in place, not as a separate screen (no layout in docs/design).

**Concerns:**
- Native code that isn't an npm package (Hermes, platform libraries, CocoaPods and Gradle dependencies of native modules) isn't in the list. Legal review should say whether that's enough for the store builds.
- `pnpm-lock.yaml` (orchestrator's) changed only to add `expo-clipboard`; `apps/mobile/package.json` gained the dependency and the `licences:generate` script, and `build` changed as above.
- Device check not done (no emulator or simulator here), and Copy needs the new development build.

**Commands after the last change:**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 69 passed, 69 total
Tests:       630 passed, 630 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (77 client events)
$ pnpm run build
bundle-size: android: 6.7 MB of 10.0 MB
bundle-size: ios: 5.6 MB of 10.0 MB
licences: match the build (84 packages)
$ npx prettier --check apps/mobile docs/engineering/adr docs/plans/status (repo root)
All matched files use Prettier code style!
```

## Reminders fix and `error_shown` for Goals and Bills (2026-12-20, branch `ws8/reminders-and-errors`)

1. **P-Reminders, "Not now" users (bug from WS-9.md, You section):** `GET /consents` has no `reminders` entry when the user said "Not now", so the master switch's `consentList.map(...)` dropped the server's answer and the switch stayed off. It now adds the entry when it's missing, as P-Privacy does. Test: `you.test.tsx` "turns reminders on when the user never gave the reminders consent" (red: switch stayed unchecked; green after the fix).
2. **`error_shown` for Goals and Bills (WS-3.md "Requests: `error_shown` for other features' screens"):** each screen calls `useErrorShown()` for its existing error branch, at every line WS3 listed:

| Screen | Error branch | Source |
|---|---|---|
| P-Goals | list can't load | `useGoals` state |
| P-GoalDetail | goal can't load; delete fails; history can't load | `useGoals` state; delete `problem`; `useGoalDeposits` state |
| P-GoalEdit | save / start fails (both `problem` lines); suggested emergency fund can't load | `problem`; `/assessment` state |
| P-Deposit | save fails | `problem` |
| P-Bills | list can't load; skip fails; Mark paid fails | `useBills` state; `problem` (screen and sheet) |
| P-BillEdit | save or delete fails | `problem` |

   - A write failure keeps `errorShownOf(e)` beside the `problem` text (P-Balance's pattern) and sends while the text is shown. Form checks send nothing.
   - A load failure goes through `remoteErrorShown(state)` (`goals/data/goals.ts`, also used by P-Bills): offline is `network`; a signed-out state sends nothing.
   - **PROPOSED:** `RemoteState` (`spends/data/remote.ts`) keeps the code but not the HTTP status, so `retryable` for a load error comes from the code: `timeout`, `rate_limited`, `internal_error`, `config_unavailable` and `http_5xx` are retryable. `errorShownOf` uses the status instead; the two agree for every code in the contract except a 503 with another code.
   - Tests: `goals/error-shown.test.tsx` (4: P-Goals, P-GoalDetail, P-GoalEdit, P-Deposit) and `bills/error-shown.test.tsx` (2: P-Bills, P-BillEdit), in their own files as WS3 did for Spends. All 6 red first (no event), then green. Mutation: P-Goals' call removed → 1 fails.

**Requests**
- Spends owner (`spends/data/remote.ts`): carry `failure: ErrorShown` on `RemoteState`'s `error` (as `spends/data/hooks.ts` does), so `remoteErrorShown` can drop its code list.

**Commands after the last change:**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 89 passed, 89 total
Tests:       799 passed, 799 total
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

No device check (no emulator here); no visible UI changed.

## Insights and Rewards: server data wired (2026-12-20, branch `ws8/insights-data-wiring` from `origin/main`)

Uses what WS6's `ws6/insights-data` lane added (WS-6.md, "insights-data").

- **API types:** `apps/mobile/src/core/api/schema.d.ts` regenerated with `pnpm --filter @paisaroll/mobile api:generate`. It now has `InsightsSummary.usual`, `BucketYear`, `GET /insights/year` and `CoinBalance.pendingCoins`. `check-api-schema.mjs` passes.
- **P-Bucket "usual" (PRD §8.3):** in Month, each row under What's inside reads "20% more than usual · 2 spends" (spoken "…, 20% more than usual, 2 spends"). The usual comes from `useInsightsSummary().usual`, and this cycle's amount is the phone's own breakdown. When `usual` is null, or a category isn't in it, the row shows only its spends. It never shows 0. Week shows no usual line, because the usual is per cycle.
- **P-Bucket Year:** a third segment. It fetches `GET /insights/year` only when chosen. It shows a card with the total over the cycles listed ("Over the last N months") and a bar chart of up to 12 cycles. Bars are labelled by month, the open cycle is marked "So far", and every bar is read in words. Offline and error states say so. `bucket_opened` (`bucket`, `period`) is now sent on open and on every segment change. events.md already listed it, but nothing sent it.
- **P-Rewards "+N pending" (PRD §9.2, offline-sync §10):** a line under the balance, "+105 pending", read as "105 coins pending. They aren't in your balance yet." It's the sum of two parts:
  - `pendingCoins ?? 0` from the server;
  - the phone's prediction, `predictedPending` in `rewards/model/rewards.ts`.

  The balance is never changed. Hidden at 0.
- Removed the "not built yet / data the API doesn't send" notes in `BucketScreen.tsx` and `RewardsScreen.tsx`.

**Test IDs:** `bucket-period-year` (segment), `bucket-year` (Year chart), `rewards-pending`. `bucket-card` is reused in Year.

**Tests:** 13 new tests, no existing test changed:

- `insights/model/insights.test.ts`: `vsUsual` (3).
- `rewards/model/rewards.test.ts`: `predictedPending` (3).
- `insights.test.tsx` P-Bucket (5): usual more/less/none; null usual; week has no usual line; year bars, total and both `bucket_opened` events; year offline.
- `rewards.test.tsx` (4): nothing pending; held referral coins; plus the phone's prediction; prediction gone once paid.

10 of the 13 were red before the code. The 3 that check something is absent (nothing pending, null usual, prediction gone) passed from the start.

One of my new tests was fixed before its first green run. It expected "So far" on the open cycle, but it had made that cycle the highest bar, and BarChart shows "Highest" there instead (that rule was already in place). The fixture now makes November the highest.

**PROPOSED (docs silent; need sign-off):**
1. "% less than usual" and "About usual" (under half a percent either way). The PRD only gives "more than usual". The percent is a whole number of the usual, rounded half up.
2. The usual line shows in Month only.
3. Year layout:
   - the card shows the total over the listed cycles, "Over the last N months";
   - the chart is titled "Month by month" and uses the same "Highest in …" summary as the 3-month chart;
   - Year hides What's inside and the 3-month chart, because the phone keeps only about 2 cycles of entries (offline-sync §7).
4. The phone's prediction covers only today's "No spend today" coins: 5, while the phone has today marked, no spend logged today, the server's `no_spend_day` task live and not yet `earned`, and room left under the 200-a-day habit cap after the habit tasks already shown as earned today. Why only that:
   - The streak-week coins are paid when the day closes (01:00 job or the next push), not when the entry syncs.
   - Other habit coins are paid at cycle close or check-in.
   - Earlier days' marks aren't predicted, because the server data can't show whether they were paid.
5. Pending wording: "+N pending" (PRD), spoken "N coins pending. They aren't in your balance yet."

**Not done / requests:**
- P-CoinHistory "pending items are labelled" (PRD §9.3): held referral coins aren't in the ledger and the API has no list of them. Its "Not built" note stays.
- `sync_prediction_mismatch` (offline-sync §10) isn't counted. The Rewards screen can't see the push response, so this belongs to WS3's sync loop if wanted.
- The Home coin pill (WS7) doesn't show pending.
- Device check not done (no emulator here).

## Spends and Rewards, finished (2026-12-20, branch `ws8/spends-rewards-complete` from `main` 25bfd6e)

Seven items, each test-first, one commit each. No new dependency. Not checked on a device (no emulator here; the orchestrator runs the batch's device tests).

| # | Deliverable | Where | Tests |
|---|---|---|---|
| 1 | **Investment entries** (categories §8.4, PRD §6.7–§6.8): "Add an investment" on P-AddSheet (Spends) → P-Entry with amount, "What was it?" and date, no category; rows read "… invested"; edit and delete ("Delete this investment?"); the money card takes it off the balance at once. **Refund** (§8.3): choosing Refund asks "Which category was this for?" (the category chips), required, saved as the income's `category`; changing to another source drops it; a Lifestyle refund gives Lifestyle left back | `spends/EntryScreen.tsx`, `ui/AddSheet.tsx`, `ui/EntryRow.tsx`, `ui/CategoryPicker.tsx` (`label`), `model/summary.ts`, `app/entry/new.tsx` | `investment-refund.test.tsx` (5), `summary.test.ts` (2) |
| 2 | **Preselected category** (components §12): a new spend starts on the most-used category; a dictionary match in "What was it?" overrides it; with no match it goes back; the user's own pick always wins; a new user (no spends) gets none, so "Pick a category" still shows | `model/form.ts` `mostUsedCategory`, `EntryScreen.tsx` | `form.test.ts` (2), `spends.test.tsx` (3) |
| 3 | **"+N pending" coins** on P-Rewards' balance card and the Home coin pill: the server's `pendingCoins` plus the phone's guess for today (engine `closeDay` and `COIN_RULES`, 200 cap); never in the balance; pill reads "120 coins, 125 pending. Opens rewards." (components §25). `schema.d.ts` regenerated (it was stale on main: `pendingCoins`, `/insights/year`, `usual`; additive) | `rewards/model/pending.ts`, `rewards/data/pending.ts`, `RewardsScreen.tsx`, `home/HomeScreen.tsx` (pill only) | `model/pending.test.ts` (5), `pending-coins.test.tsx` (5) |
| 4 | **P-You "Salary and salary date" → `/you/salary`**: already on main with a path test; added a test that the tap lands on the salary edit screen with the saved values (mutation: pointing the row elsewhere fails it) | `you/you.test.tsx` | 1 |
| 5 | **`sync_prediction_mismatch`** (offline-sync §10): a watcher on the outbox keeps the guess made before a push and, when the push's `authoritative` streak and coins snapshots arrive, sends one event per value that differs (`field`: `coins` or `streak`; no values). Added to events.md §4.1; `core/telemetry/events.ts` regenerated (78 client events). One watcher per outbox while Home or P-Rewards is mounted | `rewards/data/prediction.ts`, `rewards/model/pending.ts`, `docs/product/events.md` | `prediction.test.ts` (3), `pending.test.ts` (2), `pending-coins.test.tsx` (1) |
| 6 | **Test IDs** (WS-9 coverage batch 2): `goal-detail-close`, `bills-close`, `bills-title` | `goals/GoalDetailScreen.tsx`, `bills/BillsScreen.tsx` | `goals.test.tsx` (1), `bills.test.tsx` (1) |
| 7 | **Load errors keep the status**: `RemoteState`'s `error` carries `failure: ErrorShown` from `errorShownOf` (so a 503 or 429 with any code is retryable); `loadFailure` is the one place a failed load becomes a state | `spends/data/remote.ts` | `remote.test.ts` (2) |

**Item 7, not done:** removing BillsScreen's import of `remoteErrorShown` from `goals/data`. That import and `remoteErrorShown` exist only on `ws8/reminders-and-errors`, which is **not merged into main**, so there is nothing to remove on this branch. After both merge: `remoteErrorShown(state)` becomes `state.kind === 'error' ? state.failure : …` and its code list goes (a two-line follow-up for whoever merges second).

**Mutation checks** (planted, failed, removed): no fallback to the most-used category (1 fail); pending-coins watcher not mounted (1); salary row to another route (1); load error never retryable (1).

**PROPOSED (need sign-off):**
- Investment: row hint "SIP, RD or other long-term saving"; titles "Add an investment" / "Edit investment"; row label "Investment", read "… invested"; "Delete this investment?". The row shows only where the screen opts in (`canAddInvestment`): on P-Spends, not yet on Home.
- On the phone an investment lowers the balance only; ₹ a day waits for the server (it knows how much planned Investing the entry covers, PRD §6.18 rule 5).
- Refund: "Pick the category it came back to" when none is picked; no preselected category for a refund; the phone gives a Lifestyle refund back to Lifestyle left (no per-category ₹0 floor on the phone; the server's value wins). Editing a refund into another source can't clear the stored category (`EntryPatch.category` isn't nullable); the server ignores it for non-refunds per the contract's wording.
- Preselection only once the user has at least one spend in the last 62 days; ties in the contract order.
- Pending guess covers today only: no freeze or broken-run guess; the pill shows "+N pending" on a second line inside the pill.
- Mismatch: the coin guess is compared with the balance change across the push, so an unrelated award in the same push also counts.

**Requests:**
- WS7 (`HomeScreen.tsx`): pass `canAddInvestment` to Home's `AddSheet` and route `investment` to `/entry/new?type=investment`, as Spends does.
- WS3: the streak's "saved on this phone, syncing" tick (offline-sync §10 row 1) isn't built; the prediction model (`predictToday`) is there to reuse.

**Commands (after the last change):**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 91 passed, 91 total
Tests:       825 passed, 825 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ for s in no-score copy-words flow-ids flow-order a11y; do node e2e/sweeps/$s.mjs; done (repo root)
no-score 0 findings · copy-words 0 findings · flow-ids 0 unknown IDs · flow-order 0 problems · a11y sweep: 168 files, 0 findings
```

## Features follow-ups (2026-12-20, branch `ws8/features-followups` from `origin/ws9/batch-3` f1f1f17)

Six items, each test-first, one commit each. No new dependency, no contract change. No device check (the orchestrator runs the batch's Maestro nightlies). No testID that a flow uses was added or renamed.

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **Load errors:** `remoteErrorShown` now returns `RemoteState`'s `failure` (retryable from the HTTP status). The code list is gone. Goals and Bills both use it | `goals/data/goals.ts` | `goals/error-shown.test.tsx` +1: a 503 with code `goals_paused` is retryable (red: `false`) |
| 2 | **P-CoinHistory pending (PRD §9.3):** referral coins held for review (`GET /coins/pending`) come first. Each reads "A friend sets up PaisaRoll with your code · Pending · expected 15 Dec", spoken "Pending, …, +50 coins, expected 15 Dec". The friend is never named. They still show when the ledger is empty, and if they can't load, the ledger shows without them. "Not built" note removed | `rewards/CoinHistoryScreen.tsx`, `rewards/data/rewards.ts` (`usePendingCoinItems`), `rewards/model/rewards.ts`, `rewards/strings/en.ts` | `rewards.test.tsx` +2 (both red first) |
| 3 | **`statement_upload_started`:** it was already sent on open, with `from` from the route param (WS3). Added `you` to the accepted sources and to events.md §4.4 (additive). `suggestion` stays | `statements/StmtUploadScreen.tsx`, `docs/product/events.md` | `upload-events.test.tsx` +1 (red: `{}`) |
| 4 | **First weekly check-in → reminders re-offer:** `finishCheckin(api, checkin, userId)` posts `/checkins/{id}/complete`, then calls WS7's `offerRemindersAgain(userId)` when `checkin.first` | `checkin/data/complete.ts` (new) | `checkin/data/complete.test.ts` (4): first → offered again; later → not; 409 `checkin_already_completed` → counts as finished; 500 → not offered, error passed on. Red first (module missing); mutation: dropping the call fails 2 |
| 5 | **Investment cross-checks:** no defect found. P-EntryList lists investments under All and reads them in words ("… one thousand rupees invested"). Spends and Income leave them out. Closed cycles from the server do the same. P-Bucket and `breakdown` never count them | tests only | `lists.test.tsx` +2, `insights.test.tsx` +1, `insights/model/insights.test.ts` +1. All green from the start (cross-checks). Mutations caught: `breakdown` counting investments (1 fails), the Spends filter keeping them (1), rows read as spent (2) |
| 6 | **`sync_prediction_mismatch`:** the watcher now compares with the same guess as "+N pending". `guessToday` (`model/pending.ts`) is shared by `usePendingCoins` and the watcher. Before the server counts today, it's the engine's guess; after, it's today's "No spend today" coins from the server's task. Nothing guessed means nothing compared | `rewards/model/pending.ts`, `rewards/data/pending.ts`, `rewards/data/prediction.ts` | `prediction.test.ts` +2, for a no-spend day after the server has counted today: server pays 5 → nothing sent; server pays 0 → one `coins` event (red before the fix) |

**PROPOSED (need sign-off):**
- Coin history pending row: type "Pending", date "expected {date}" (`expectedOn`), reason from the earn task's wording ("A friend sets up PaisaRoll with your code"), coins drawn in secondary text.
- `statement_upload_started.from` gains `you`. P-You has no upload entry yet (PRD §10 lists none), so nothing sends it today.
- `finishCheckin`: a 409 `checkin_already_completed` counts as finished (a retry after a lost reply), so the re-offer still happens.

**Not done / concerns:**
- **P-CheckIn isn't built.** `(flows)/check-in.tsx` is still the shell placeholder (WS8 M3, PRD §9.6). So nothing calls `finishCheckin` yet. Its Done button must call it once the screen is built.
- **The monthly read isn't built either** (`(flows)/monthly-read.tsx` is the placeholder), so item 5 couldn't cross-check it. When it's built, it should treat `type: 'investment'` like the other screens.

**Requests:**
- WS7: P-You (or wherever the owner wants a P-You entry to P-StmtUpload) should open `/statement/upload?from=you`.

**Commands after the last change:**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 105 passed, 105 total
Tests:       910 passed, 910 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ for s in no-score copy-words flow-ids flow-order a11y; do node e2e/sweeps/$s.mjs; done (repo root)
no-score 0 findings · copy-words 0 findings · flow-ids 0 unknown IDs · flow-order 0 problems · a11y sweep: 159 files, 0 findings
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

## Weekly check-in and monthly read (2026-12-22, branch `ws8/checkin-monthly-read` from `main` fb0831b)

Both placeholders are now real screens, built test-first. No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch's device tests).

| # | Deliverable | Where |
|---|---|---|
| 1 | **P-CheckIn** (PRD §9.6): up to 5 story cards from `GET /checkins/current`, each only with data; Done calls `finishCheckin`, which now returns the coins paid for the toast; loading, offline, saved-copy, error, none-yet and already-finished states; events per events.md §4 | `features/checkin/CheckInScreen.tsx`, `checkin/strings`, `checkin/data/complete.ts` |
| 2 | **P-MonthlyRead** (PRD §8.9): up to 5 story cards from `GET /insights/monthly-read`, the late-entries note (CL 63/83), the month so far, short reads, Done to P-LevelUp when the level rose | `features/insights/MonthlyReadScreen.tsx`, `model/monthly-read.ts`, `data/insights.ts` |
| 3 | **Story cards** shared by both: Next and Back, swipe, tap halves, Android back, heading focus, Reduce Motion | `features/insights/ui/StoryCards.tsx`, `StatTile.tsx` |
| 4 | **Maestro**: `insights/` goes on to the monthly read's first two cards; `j05-freeze/` opens P-CheckIn in its none-yet state; the screenshot pass waits for both screens by ID | `e2e/flows` |
| 5 | **events.md**: notes on the values of `card_index`, `card_code` and `cycle_age_days`; no event or property added | `docs/product/events.md` |

**Investments:** the server's `cycleTotals` keeps investment entries out of spend and buckets (read in code, not run here). The numbers card says they aren't counted as spends, and "See all entries" opens P-Entries for that month, where they're listed.

**Test IDs:** `check-in`, `check-in-retry`, `check-in-none`, `check-in-freeze`, `check-in-done`; `monthly-read`, `monthly-read-retry`, `monthly-read-entries`, `monthly-read-done`; and on both, `-next`, `-back`, `-card-<kind>`.

**Mutation checks** (planted, failed, removed): late-entries note hidden; wrong read picked as newest; tap position taken from the touched tile; freeze intro on every check-in; an ended check-in treated as a plain error; days to salary not recounted; Done not calling `finishCheckin`.

**PROPOSED (need sign-off):**
- `/monthly-read` with no month shows the newest closed read, else the month so far. From Insights it always shows the month so far. Opening the newest closed read counts as opened for Home's card.
- The short-read line shows on a closed read with no money type card, since the API sends no spend count.
- "0 of N within plan" isn't said. The late-entries note sits above every card.
- The first check-in's last card carries the freeze intro (I04); the `freeze_intro` moment isn't recorded there, so Home still shows it once.
- Days to salary are recounted from today. If the check-in ended while open, Done loads the current one with a toast.
- `card_index` starts at 1; `cycle_age_days` counts from the day after the cycle's end; the default `source` is `home_card`.
- A check-in with no cards this version can show still has Done, with no other text.
- Saved copies are kept in memory only, so they're gone once the app is closed.
- All P-CheckIn wording, and the read's new lines.

**Not done / concerns:**
- With several goals, "saved for {goal}" credits the month's whole saving to the top goal, because the API names only that one.
- Not built: Wrap theme art (every theme uses the token colours), Share from the read (P-Share has no identity card), the I09 invite sheet (CL 90), a list of past reads.
- The `first_checkin` moment isn't recorded.
- Reopening an old read whose level rose may show P-LevelUp again. Not tested.
- The check-in's cards aren't driven in Maestro: they need seven streak days.

**Requests:**
- WS3: route the push links `paisaroll://monthly-read/{cycleId}` and `paisaroll://check-in/{weekId}`; the app has no such routes, and I found no handler for an opened notification.
- WS3: `core/shell/FlowPlaceholder.tsx` has no users left. Delete it?
- WS6: the number of days a first, short read covers, so the "this read covers {n} days" line can be shown.

**Commands after the last code change:**

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Test Suites: 112 passed, 112 total
Tests:       987 passed, 987 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ for s in no-score copy-words flow-ids flow-order a11y; do node e2e/sweeps/$s.mjs; done (repo root)
no-score 0 findings · copy-words 0 findings · flow-ids 0 unknown IDs · flow-order 0 problems · a11y sweep: 189 files, 0 findings
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

## Invite sheet, Rewards' invite row, streak fix (2026-12-22, branch `ws8/invite-sheet` from `main` fb0831b)

**Built and tested.** P-LevelUp's Done opens the invite sheet; the monthly read can't yet, because it's still a placeholder (request 1). No new dependency, no contract change.

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **I09 invite sheet** (notifications.md I09; journeys J7 step 9; CL 90). `useInviteSheet(trigger)` returns `offer(next)` for a peak screen's Done, and the `sheet` to render. Due only when `GET /me/moments` has loaded without `invite_prompt`. Showing it records `PUT /me/moments/invite_prompt` and sends `referral_prompt_shown`. **Invite friends** → `/invite`; **Not now**, the scrim and Android back → `next` | `you/InviteSheet.tsx`, `you/strings/en.ts` | `you/invite-sheet.test.tsx` (5), on a stand-in peak screen: shown and recorded; Not now → Home shows the invite card; Invite friends → `/invite` and no Home card; already seen → none; moments unknown → none |
| 2 | **P-Rewards "Invite friends"** (PRD §9.2) → `/invite?from=rewards`, between Badges and Coin history | `rewards/RewardsScreen.tsx`, `rewards/strings/en.ts` | `rewards.test.tsx` +1 |
| 3 | **`usePendingStreak`** counts only today's `pending` entries and an unsynced "No spend today" mark (J18). After a sync it uses the streak that sync saved, if that one counts today and the loaded `/streak` doesn't yet, so the chip doesn't drop back while Home stays open | `rewards/data/pending.ts` | `rewards/pending-streak.test.tsx` (5; 4 red first, the stuck-mark case guards existing behaviour) |
| 4 | **P-LevelUp wiring** (WS7's file, changed with the owner's approval, 2026-12-22): Done offers the sheet, then closes. "See what's next" doesn't offer it | `bridge/LevelUpScreen.tsx` | `bridge/level-up-invite.test.tsx` (1) |

Test IDs: `invite-sheet`, `invite-sheet-invite`, `invite-sheet-not-now`, `rewards-open-invite`. No flow uses them yet.

**PROPOSED:**
- I09's line split into a heading and a body, plus "Coins have no cash value."; buttons "Invite friends" and "Not now".
- Moments not loaded (offline): no sheet, so a later peak can still show it.
- Invite friends on the sheet also marks Home's invite card as seen, since journeys §4 row 6 is for a dismissed sheet.
- `referral_screen_viewed.from` gains `level_up`, `monthly_read` and `rewards` (events.md lists no values).
- A "No spend today" mark counts as unsynced while anything in the outbox waits or is stuck: the outbox doesn't give one mark's state (request 2).

**Requests:**
1. **Whoever builds P-MonthlyRead** (still the placeholder): `const invite = useInviteSheet('monthly_read');`, Done → `invite.offer(next)`, and render `{invite.sheet}`; after P-LevelUp if the level rose.
2. **WS3, outbox:** a per-day sync state for the "No spend today" mark.

**Concerns:**
- `usePendingCoins` still counts synced entries and marks while the server hasn't counted today, so "+N pending" can be wrong in the same J18 case. Not changed: the brief names the streak only, and `sync_prediction_mismatch` shares that guess.
- If recording the moment fails after the sheet is shown, a later peak shows it again.
- `bridge/plan-inputs.test.tsx`: after "plays once per change", a further `/level-up` render in that file lands on Home without mounting the screen, so "never shows for a level-down" may pass without testing anything (WS7).

**Gate:** lint and typecheck exit 0; Jest 946 passed (113 suites, run as two shards); API types, migrations and events checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

## Batch 6 follow-ups (2026-12-22, branch `ws8/batch6-followups` from `origin/ws9/batch-5` 7e2e1bc)

All four items are built. No new dependency, no contract change, no new test ID. Not checked on a device (the orchestrator runs the batch's nightlies).

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **Monthly read → invite sheet** (CL 90): Done calls `useInviteSheet('monthly_read').offer(leave)`, unless it opens P-LevelUp, whose own Done offers the sheet | `insights/MonthlyReadScreen.tsx` | `monthly-read.test.tsx`: shown once, and not on a second read (red first); level rise → P-LevelUp and no sheet, moments not loaded → no sheet (both guard existing behaviour) |
| 2 | **"+N pending"** counts only today's `pending` entries and an unsynced "No spend today" mark, by the same `unsyncedToday` as the streak. Once a sync brings back a streak that counts today, its coins and tasks are used too. `sync_prediction_mismatch` shares the rule, so it can't report a guess the user never saw | `rewards/data/pending.ts`, `rewards/data/prediction.ts` | `pending-coins.test.tsx` +5 (4 red first; the unsynced entry is a guard), `prediction.test.ts` +1 (red first) |
| 3 | **`first_checkin` moment** (already in the contract): `PUT /me/moments/first_checkin` once the first check-in is finished; Done doesn't wait for it | `checkin/CheckInScreen.tsx` | `checkin.test.tsx` +4: recorded once, also after an offline try; failing to save doesn't block Done (network, 500) (3 red first); a later check-in doesn't record it (guard) |
| 4 | **Old reads:** P-LevelUp opens only from the newest closed read, and only if the latest assessment's level-up wasn't shown yet. Otherwise Done is item 1's | `insights/MonthlyReadScreen.tsx`, `insights/data/insights.ts` (`newest`) | `monthly-read.test.tsx`: older read → never, newest but already seen → the sheet (both red first); newest named by its cycle → P-LevelUp, list of reads fails → the read still opens (guards) |

**PROPOSED (need sign-off):**
- "Already seen" is the phone's own record (`levelUpSeen`): the contract has no `level_up` moment. On a new phone the newest read can show P-LevelUp again.
- If the assessment hasn't loaded when Done is tapped, P-LevelUp opens as before and decides for itself.
- A read opened by its cycle counts as the newest when it is, so it also marks Home's card as opened. If the list of reads can't load, a named read isn't treated as the newest.

**Concerns:**
- The read doesn't say which assessment its level rise belongs to, so the latest one is checked. If a newer assessment follows (an edited plan, a deposit), reopening the newest read can show P-LevelUp once more (request 1).
- An old read still shows "Something changed on your bridge…" though its Done no longer opens P-LevelUp. Not changed: wording and cards weren't in the brief.
- While a screen stays open after a sync, "+N pending" goes at once but the balance updates when the screen is next opened.
- As for the streak, a synced "No spend today" mark counts as unsynced while anything else in the outbox waits (request 2 of the section above).
- **Flaky Jest runs, not from this branch:** in most full runs one random screen suite hangs in its first test and fails, a different one each time; it passes alone. An untouched 7e2e1bc did the same in 3 of 3 runs of `--shard=2/2`. Separately, `quiz/QuizScreen.test.tsx` passed its 8 tests but Jest didn't exit.

**Requests:**
1. **WS6:** the assessment ID on the monthly read's `levelChange`, or a `level_up` moment per assessment.
2. **WS9:** look into the flaky Jest runs above.

**Gate:** lint and typecheck exit 0; API types, migrations and events checks match; the five sweeps have 0 findings; `pnpm format:check` clean. `pnpm --filter @paisaroll/mobile test` exited 1: 1,047 of 1,050 passed, and the 3 failures were the flake (`goals/error-shown.test.tsx`). Run in smaller groups on the same code, all 1,050 tests in 118 suites passed.

## Streak strip and level-up per assessment (2026-12-23, branch `ws6/streak-strip` from `origin/ws9/batch-6` 1014d0e)

No new dependency. Not checked on a device (the orchestrator runs the batch's nightlies). The server half is in WS-6.md.

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **Seven-day strip** (interaction-pass.md RW1) in P-Rewards' streak card and at the top of P-StreakSheet: logged filled with a check, freeze used with a snowflake, nothing logged a dash, today outlined. Each circle is named "Saturday 5 December: Logged". The streak count keeps its crossfade | `rewards/ui/StreakStrip.tsx`, `ui/Snowflake.tsx`, `RewardsScreen.tsx`, `StreakSheet.tsx` | `streak-strip.test.tsx` (10) |
| 2 | **Buying a freeze keeps the strip:** the purchase answer has no `days`, so the loaded ones stay | `rewards/FreezeSheet.tsx` | `streak-strip.test.tsx` |
| 3 | **P-LevelUp once per assessment** (request 1 of the section above): the read names its assessment, and each one shown has its own record. An edited plan or a later level-up no longer brings an old one back | `insights/MonthlyReadScreen.tsx`, `bridge/LevelUpScreen.tsx`, `home/model/prompts.ts` | `monthly-read.test.tsx` +3 |

**PROPOSED (need sign-off):**
- 32 circles. Today keeps its outline once it's logged. A legend under the circles gives the words, as in RW1's sketch.
- The snowflake is drawn with Views, because the icon fonts don't have one.
- P-StreakSheet keeps all its rules under the strip. RW1 would replace most of them, but PRD §9.5 rule 7 wants the rules in words.

**Concerns:**
- The record of shown level-ups is still on the phone: the contract has no `level_up` moment, and this lane has no migration. On a new phone the newest read can show P-LevelUp once more.
- If the level has moved again since the read, P-LevelUp shows the level now, not the one on the read.
- An API without the new fields still works: no strip, and the latest assessment is checked as before.

**Requests:**
1. **WS3:** add `ac_unit` to the icon fonts (ADR 0311) next time they're rebuilt; `ui/Snowflake.tsx` then goes.
## Batch 7, lane I: spends and goals follow-ups (2026-12-22, branch `ws8/followups-b7` from `origin/ws9/batch-6` 1014d0e)

All five items are built. No new dependency, no contract change, no new test ID. Not checked on a device (the orchestrator runs the batch's nightlies).

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **Deposit times:** a deposit sends `recordedAt` (the phone's time at the first Save) and `clientTime` (at send). A retry keeps the key and `recordedAt`; a changed amount or date is a new deposit with its own. Withdrawals send neither: the server never treats them as background | `goals/DepositScreen.tsx` | `goals/deposit-times.test.tsx` (3, red first) |
| 2 | **"This read covers {n} days."** under the month's dates, on every card, when `coveredDays` is sent | `insights/MonthlyReadScreen.tsx`, `insights/strings/en.ts` | `monthly-read.test.tsx` +3 (2 red first; the full cycle is a guard) |
| 3 | **P-Spends' add sheet closes when a link opens another screen**, as on Home | `spends/SpendsScreen.tsx` | `spends/add-sheet-link.test.tsx` (3, red first) |
| 4 | **`bill_skipped` and `bill_deleted`** have their own events.md rows and are sent once the server has saved the change. Delete is on P-BillEdit, which P-Bills opens | `bills/BillsScreen.tsx`, `bills/BillEditScreen.tsx`, `docs/product/events.md`, generated `core/telemetry/events.ts` | `bills/bill-events.test.tsx` (2, red first): a failed try sends nothing, the retry sends one |
| 5 | **`statements.test.tsx` 356 and 361** (`unmount` without `await`): **not vacuous**. Breaking `statement-submit`, `pattern-use` or `review-apply` in the app makes it fail. But each next render starts on the last screen's path, so an "is absent" check there would prove nothing. Old test unchanged | `statements/statement-test-ids.test.tsx` | 1: each screen on a clean tree, at its own path, with only its own IDs. Fails without the `await`, and with a broken ID |

**Existing test changed, with the owner's approval (2026-12-22):** `goals.test.tsx` "adds money with an idempotency key…" checked for a body of exactly three fields. It now also requires `recordedAt` and `clientTime`.

**PROPOSED:**
- The line's place (under the dates) and its singular, "This read covers 1 day."

**Concerns:**
- Deposits have no offline queue (offline-sync §1): an unsent one lives only while P-Deposit stays open. So N15 and N20 can go out only when the user saves offline, stays there for over 5 minutes, and saves again. Leaving the screen loses the deposit, as before.
- `coveredDays` counts to the cycle's end, also for "So far this month", so an open first cycle's line counts days that haven't happened yet.
- P-Spends' delete confirmation is also a sheet, so a link opened over it probably has the problem item 3 fixed. Not tested or changed.

**Requests:**
1. **Docs owner:** journeys J7 says "Your first month was short, so this read covers {n} days."; the app has the shorter line from the lane brief and WS-6.md. Align one with the other.
2. **WS6:** leave `coveredDays` out while the cycle is open, or count to today.
3. **WS3 / orchestrator:** decide whether deposits should have an offline queue; without one, background deposits are rare.

**Gate:** lint and typecheck exit 0; Jest 1,161 passed (131 suites, run as two shards); API types, migrations and events checks match; the five sweeps have 0 findings; `pnpm format:check` clean. The api was not touched, so its tests were not run.
## Swipe with Undo, and bucket → entries (2026-12-22, branch `ws8/interaction-b` from `origin/ws9/batch-6` 1014d0e)

All of lane F is built (interaction-pass.md SP1, SP2, EN2, IN1; owner decisions CL 97–100, Q33 and Q34). No new dependency, no contract change. The swipe gesture itself hasn't run on a device or simulator: Jest uses a stand-in for it.

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **SP1, swipe:** a left swipe on an entry (P-Spends, P-EntryList) shows Edit and Delete; screen readers get both as actions on the row. Closed cycles have neither | `spends/ui/SwipeRow.tsx`, `LocalEntryRow.tsx`, `packages/ui` `EntryRow` (`actions`) | `spends/delete-undo.test.tsx` (16, on the real outbox store) |
| 1 | **SP1, Undo:** delete (swipe, edit form, a rejected row's Delete) hides the entry at once and shows "Deleted ₹250 · Undo" for 5 s. The outbox gets the delete, and `entry_deleted` is sent, only when the toast closes without Undo | `spends/data/deletes.ts`, `data/hooks.ts` (`useLiveOutbox`), `packages/ui` `Toast` (`ToastAction`) | as above; `packages/ui/test/ToastAction.test.tsx` (5) |
| 2 | **SP2 + EN2:** nothing was missing. Every entry row and category chip already has its icon | — | `spends/icons.test.tsx` (existing) |
| 3 | **IN1:** a category on P-Bucket opens its entries for this cycle; "Move a category to another bucket" is a button under the list | `insights/BucketScreen.tsx`, `spends/EntryListScreen.tsx` | `insights/insights.test.tsx` +2 |

Test IDs: `toast-action`, `entry-<id>-actions`, `-edit`, `-delete`, `bucket-move`. `j04-delete-entry` now expects the Undo toast instead of the sheet.

**Seven existing tests updated, with the owner's approval (2026-12-22):** they checked the "Delete this spend?" sheet or "Move to another bucket", which Q33 and Q34 replaced. `spends.test.tsx` (1), `analytics.test.tsx` (1), `investment-refund.test.tsx` (1), `insights.test.tsx` (4).

**PROPOSED:**
- P-EntryList is titled with the category when it's opened for one.
- "See entries" as the spoken hint on a bucket's category row.
- A second delete closes the first Undo toast, so the first delete is made. Other toasts wait until the Undo toast closes.
- "No spend today" tapped while a delete waits for Undo makes that delete first, because the day must be empty.
- If the app is killed within the 5 seconds, the entry is still there.

**Outside this lane's paths, because the work needed them:**
- `apps/mobile/jest.setup.ts`: a stand-in for `ReanimatedSwipeable`, which can't run under Jest.
- `you/data/licences.json`: regenerated. The swipe brings Reanimated into the bundle, and with it `react-native-is-edge-to-edge` and `semver`.
- `e2e/flows/j04-delete-entry/flow.yaml` and `e2e/flows/README.md`.

**Concerns:**
- 5 seconds is short with a screen reader: components.md §33 says a toast with an action stays until it's used or dismissed (WCAG 2.2.1). Built as the brief says; needs an owner decision.
- The Week view counts the last 7 days, but its categories open the whole cycle's entries, so the two can differ.
- Signing out within the 5 seconds drops the delete.
- `SwipeRow` is in the app, not in `packages/ui`: that package doesn't declare gesture-handler, and its `package.json` and the lockfile are outside this lane.

**Requests:**
1. **WS3:** move `GestureHandlerRootView` to the root layout. It's on P-Spends and P-EntryList for now.
2. **Docs owner:** components.md §12 ("edit entry (Delete → ConfirmSheet)") and §33 (how long Undo stays) no longer match Q33.
3. **Owner:** nothing in the app opens `/categories?category=` any more. Remove the parameter?

**Gate:** lint and typecheck exit 0 (mobile, ui); `pnpm --filter @paisaroll/mobile test` 1,167 passed in 128 suites, and the API types, migrations and events checks match; `packages/ui` 345 passed; the bundle builds within budget (Android 8.0 MB, iOS 7.0 MB of 10) and the licences match it; the five sweeps have 0 findings; `pnpm format:check` clean.

## Batch 8, lane I: deposit offline queue and cleanups (2026-12-23, branch `ws8/followups-b8` from `origin/design/direction-ac` 676a7cb)

Both items are built. No new dependency, no contract change, no database migration, no art added. Not checked on a device (the orchestrator runs the batch's nightlies).

| # | Item | Where | Tests |
|---|---|---|---|
| 1 | **Deposit offline queue (CL 103).** P-Deposit still tries the server first, so an online deposit gets its milestone sheet. If the server can't be reached, the deposit goes to the outbox with the same idempotency key and `recordedAt`. Sync sends deposits oldest first, one request each, after the entries and before the pull, with `clientTime` at send (CL 95) | `goals/DepositScreen.tsx`, `core/outbox/{store,sync,types,OutboxProvider}.ts(x)`, `core/db/schema.ts` (type only) | `core/outbox/deposits.test.ts` (13): queued offline and after a relaunch, order, retry, lost answer and killed app (same key, one deposit), refused, set aside after repeated 5xx, 401 and 403 |
| 1 | **Pending on the goal** (components.md §21): "+₹500 · Waiting to sync" on the goal's card (P-Goals, P-Spends) and P-GoalDetail, and a row in "Money in and out". Once synced, the line goes and the saved amount moves together | `goals/ui/GoalProgress.tsx`, `ui/labels.ts`, `GoalDetailScreen.tsx`, `data/goals.ts`, `spends/ui/GoalCard.tsx` | `goals/deposit-queue.test.tsx` (9), on the real store and sync engine |
| 1 | **Add money works offline** on P-Goals, P-GoalDetail, P-Spends and the add sheet (also Home's and `/add`) | as above, `spends/ui/AddSheet.tsx` | as above |
| 2 | **`?category=` removed from `/categories`.** No flow used it | `app/categories.tsx`, `insights/CategoryMapScreen.tsx` | `insights/insights.test.tsx` +1 (red first) |

New test IDs: `queued-deposit`, `queued-deposit-remove`. No flow uses them yet.

**Seven existing tests updated, with the owner's approval (2026-12-23):** they checked that deposits are blocked offline, which CL 103 replaced. `goals.test.tsx` (1), `deposit-times.test.tsx` (2), `error-shown.test.tsx` (1), `add-money.test.tsx` (2), `spends/goals-bills.test.tsx` (1). The "keeps the input, same key on a retry" checks now use a server error or taking money out.

**PROPOSED:**
- Waiting money is shown beside the saved amount and never counted in it or in the bar, like "+N pending" coins (offline-sync §10).
- Words: "+₹500 · Waiting to sync", "₹500 · Not added", "Not added", "Remove", and the three reasons a deposit was refused.
- A refused deposit (for example its month has closed) stays on the goal with the reason and Remove. Nothing is dropped silently (offline-sync §6). There's no Fix: the user adds it again.
- A deposit that gets five 5xx answers in a row is set aside and tried at the next launch, as for entries (§11). Later deposits to the same goal wait behind it.
- Taking money out still needs internet: the limit is the server's saved amount.

**Concerns:**
- **A milestone can go unannounced.** A deposit queued offline that syncs within 5 minutes isn't background (CL 95), so no N15 or N20 goes out, and the milestone sheet isn't shown because P-Deposit has closed. The coins are still credited.
- **A deposit saved offline before salary day and synced after it is refused** (`cycle_closed`): the server takes deposits in the current cycle only, while entries get 7 days (CL 63).
- Balance and "left until salary" don't move for a waiting deposit; they do once it has synced and the summary is fetched again.
- The log-out and delete-account warnings count waiting deposits as "entries".
- If a goal is deleted while a deposit to it waits, the server refuses the deposit and no screen shows it, since the goal is gone.
- `art/art.test.tsx` "no goals shows its art" hung in three runs in a row, then passed in 8 of 8, as did the untouched base. It looks like the random Jest hang noted under batch 6, but the cause isn't known.

**Outside this lane's paths, because the work needed them:** `core/outbox/**` and `core/db/schema.ts` (WS3), `app/categories.tsx`, `insights/CategoryMapScreen.tsx`, `insights/insights.test.tsx`.

**Requests:**
1. **WS3:** review the outbox change. `rewards/data/prediction.ts` can now use `noSpendSyncState`; until then a waiting deposit also keeps a synced "No spend today" mark "syncing".
2. **WS6:** accept a deposit dated in the cycle that just closed for 7 days, as for entries.
3. **Owner:** how should a milestone be announced when a queued deposit syncs within 5 minutes?
4. **Docs owner:** these still say deposits need internet: offline-sync §1, §3 (`op`) and §11; PRD §7.5 and §7.7; journeys J12 step 2 and J16 step 2; screens.md P-AddSheet and P-Deposit; interaction-pass GL1; data-model `goal_deposits`; and conflict-log 103 ("Deferred to batch 8").

## Batch 8, lane C: coin and badge tiles (2026-12-22, branch `ws8/coin-tiles` from `origin/design/direction-ac` 676a7cb)

Replaces the look of the held branch `ws8/coin-badges-ladder` (conflict-log 104). The placements, the "nothing written on it" test helper and the Jest resolver are copied from it; the ladder and the character are not.

| # | Built | Where | Tests |
|---|---|---|---|
| 1 | **Coin:** `CoinGlyph` at 16, 20, 24 and 48, a flat violet disc with a leaf. Home pill (20), Rewards balance (48, beside "No cash value"), earn tasks and ways (16), coin history (16), check-in's coins-earned toast (24). No shine | `packages/ui/src/CoinGlyph.tsx`; `home/ui/CoinPill.tsx`, `rewards/RewardsScreen.tsx`, `rewards/CoinHistoryScreen.tsx`, `checkin/CheckInScreen.tsx` | `CoinGlyph.test.tsx`, `rewards/coin-badge-art.test.tsx`, `checkin/checkin.test.tsx` +2 |
| 2 | **Badge tiles:** `BadgeArt`, 56 with radius `lg`; each badge's icon when earned, a lock until then. Two to a row on Rewards, with the name and "Earned 12 Nov" or "Locked" under each. The earned motion is unchanged | `packages/ui/src/BadgeArt.tsx`, `rewards/ui/Medallion.tsx`, `rewards/BadgeSheet.tsx` | `BadgeArt.test.tsx`, `rewards/coin-badge-art.test.tsx`; motion and Reduce Motion: `motion.test.tsx` (existing) |

Test IDs: `coin-glyph`, `badge-art-<badge>`, `badge-icon`, `badge-lock`. `coin-mark`, `medallion` and `rewards-badge-<badge>` are unchanged. No existing test was changed. Browser renders: `apps/mobile/screenshots/ws8-coin-tiles/`. Art files added to the app: none (0 bytes); the shapes are paths in code.

**PROPOSED:**
- The coin in dark: `primary` is a pale lavender there, so the leaf is `onPrimary` (dark violet), not white.
- Locked tiles use `surface.cool`. Only dark has a token named `surface`, and `surface.cool` is its light partner. In light it is a pale blue; the mockup shows grey.
- The badge sheet shows the same tile at 96, with radius `xl` and a 48 icon.
- The leaf is Material Symbols `eco`, filled.
- "Your coins" above the balance is gone, as in the mockup: the coin and the number come first.
- The coin is also beside coins used, expired and pending in the history.

**Outside this lane's paths:**
- `packages/ui/package.json` and `pnpm-lock.yaml`: `react-native-svg` declared as a peer and dev dependency, at the version of ADR 0312. The same lines as `ws8/coin-badges-ladder`. No new package.

**Concerns:**
- The "New" tag that direction-ac.md §3.7 says "stays" (components.md §26, "until viewed") has never been built. The app only has the "New badge: …" toast, which stays. The tag needs a rule for what counts as viewed and where that is kept.
- Four of the six icons aren't in the app's icon fonts, so all six and the lock are drawn as SVG paths from the Material Symbols commit in ADR 0311.
- Not seen on a device.

**Requests:**
1. **Owner:** a grey for locked tiles in light, or keep the pale blue? A grey needs a token (WS3).
2. **Owner:** should the "New" tag be built, and what clears it?
3. **WS3:** `local_fire_department` and `ac_unit` are still missing from the icon fonts, for Home's streak pill.

**Gate:** lint and typecheck exit 0 (mobile, ui); `pnpm --filter @paisaroll/mobile test` 1,362 passed in 145 suites, and the API types, migrations, events and art credits checks match; `packages/ui` 412 passed in 37 suites; the bundle builds within budget (Android 8.5 MB, iOS 7.5 MB of 10; art 492 KB of 4 MB) and the licences match it; the five sweeps have 0 findings; `pnpm format:check` clean. API tests not run: nothing there changed.

## Overnight 2026-12-23 (lane, WS8 interaction items)

### IN3, one line per bucket (branch `ws8/ix-in3` from `origin/ws9/batch-8` 52b7428, code at `9ae75f2`)

**Built** (interaction-pass.md IN3; conflict-log 105): on P-Insights each bucket's amount is printed once, on the same line as its name, and the status under the bar has an icon. Buckets with ₹0 planned and ₹0 spent fold into one row, "Nothing planned or spent: Family, Loans & EMIs", which opens to show them. A bucket with no plan amount yet ("Not sure") never folds, nor does one with a spend.

Files: `insights/InsightsView.tsx`, `insights/strings/en.ts`, `components.md` §17. Tests: `insights/insights.test.tsx` +3 (2 red first; "never folds an unknown plan or a bucket with a spend" guards the rule). No existing test changed. New test IDs: `insights-fold`, `insights-status-icon-<bucket>`; no flow uses them. Browser renders: `apps/mobile/screenshots/ws8-ix-in3/`. Not seen on a device.

**PROPOSED:**
- The amounts keep the words "Planned ₹8,500 · Spent ₹780" instead of the sketch's "₹780 of ₹8,500". An existing test fixes that line and components.md §17 calls it mandatory.
- An info circle for every status other than "Within plan". Nothing is coloured as a warning.
- The folded row opens in place, and its buckets then look like the others.

**Owner question:** change the line to "₹780 of ₹8,500"? It needs that test and components.md §17 changed.

**Gate:** mobile lint and typecheck exit 0; `pnpm format:check` clean; the five sweeps have 0 findings; API types, migrations, events and art credits checks match (run on their own, because Jest's failures stop the script before them). `pnpm --filter @paisaroll/mobile test`: 1,426 of 1,429 passed. The 3 failures are not from this branch:
- `home.test.tsx:404` and `level.test.tsx:95`, which wait for the owner.
- `art/art.test.tsx` "no goals shows its art" timed out. It did the same on the untouched base here, and WS-8 noted this hang in batch 8, lane I.

### GL2, start a goal from a tile (branch `ws8/ix-gl2` from `origin/ws9/batch-8` 9b63e96, code at `66ceb3d`)

**Built** (interaction-pass.md GL2; conflict-log 105): with no custom goals, P-Goals asks "What are you saving for?" and shows the six tiles (New phone, Trip, Bike, Wedding, Education, Something else) in place of the paragraph. A tap opens P-GoalEdit with that tile chosen and the amount empty. The emergency fund keeps its own card above. There are no prices, brands or suggested amounts. Offline there are no tiles, because a new goal needs internet.

Files: `goals/GoalsScreen.tsx`, `goals/GoalEditScreen.tsx`, `app/goals/new.tsx` (`?tile=`; an unknown value is ignored), `prd-v1.md` §7.2, `screens.md`. Tests: `goals/goals.test.tsx` +3 (the main one red first; "no tiles with a goal or offline" and "unknown tile" are guards). No existing test changed. New test IDs: `goal-start-<tile>`. The `j16-goals` flow now taps the Trip tile, because "New goal" is lower on the page; it hasn't run on a device. Browser renders: `apps/mobile/screenshots/ws8-ix-gl2/`.

**PROPOSED:**
- The heading, a small picture and **New goal** stay with the tiles. Existing tests fix all three, though §3 of the interaction pass says the tiles need no picture.
- The tiles use the same 3D goal pictures as the goal cards, three to a row, and fewer at large text sizes. The icon fonts have no phone, trip or bike.

**Owner question:** drop the picture and **New goal** from this screen? "Something else" does nearly the same as **New goal**. It needs three existing tests changed.

**Gate** (Node 24): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1,427 of 1,429 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

### VO1, tappable examples (branch `ws8/ix-vo1` from `origin/ws9/batch-8` 52b7428, code at `d9e976b`)

**Built** (interaction-pass.md VO1; conflict-log 105): while P-VoiceText's field is empty, "Try one:" shows three chips: "Lunch 250", "Auto 80, chai 20" and "Aaj 240 ka lunch". A tap fills the field and the parsed rows appear below. Nothing is saved until Save. The chips go once the field has text and come back when it's cleared. They replace the grey helper line, so the screen keeps one Hinglish phrase (copy-style.md §5 rule 2).

Files: `voice/VoiceTextScreen.tsx`, `voice/strings/en.ts`, `prd-v1.md` §6.9, `components.md` §3. **Outside this lane's paths:** `packages/ui` gains `ActionChip` (component, export, story, test), because GD2 needs the same chip. Tests: `voice/voice.test.tsx` +2 (red first), `packages/ui/test/ActionChip.test.tsx` (2). No existing test changed. New test IDs: `voice-example-one`, `-several`, `-hinglish`; no flow uses them. Browser renders: `apps/mobile/screenshots/ws8-ix-vo1/` (the black box in the focused field is the browser's own outline). Not seen on a device.

**PROPOSED:** the words "Try one:"; no helper line once there is text, since the error lines already say "Try 'Lunch 250'".

**Concern:** "chai" isn't in the category dictionary, so the doc's own example reads as "Other · Check category".

**Questions:**
1. **Owner / WS1:** add "chai" to the dictionary (as Food or Eating out), or use another word in the example?
2. **WS3:** Home's `NoSpendChip` draws the same chip by hand. Move it to `ActionChip`?

**Gate:** mobile and ui lint and typecheck exit 0; `packages/ui` 468 passed in 41 suites; `pnpm format:check` clean; the five sweeps have 0 findings; API types, migrations, events and art credits checks match (run on their own, because Jest's failures stop the script before them). `pnpm --filter @paisaroll/mobile test`: 1,425 of 1,428 passed. The failures: `home.test.tsx:404` and `level.test.tsx:95`, which wait for the owner, and `art/art.test.tsx` "no goals shows its art", which timed out on this container's Node 22. On Node 24, the repo's version, that file passes 39 of 39 on this branch.

### IN2, bars you can tap (branch `ws8/ix-in2` from `origin/ws9/batch-8` d6f5c05, code at `bf8fbde`)

**Built** (interaction-pass.md IN2; conflict-log 105): in P-Bucket's 3-month and Year charts, tapping a column selects it. The selected bar is the `primary` one. Its full amount shows below ("Dec: ₹12,000 so far") with **See entries** for that cycle. A closed cycle opens the server's read-only list; this cycle opens the entries on the phone. Each column is a button for screen readers. The statement and day-map charts don't change.

Files: `statements/ui/BarChart.tsx` (optional `selected`, `onSelect`, `children`), `insights/ui/CycleBars.tsx` (new; replaces two copies of the same code in `BucketScreen.tsx`), `insights/strings/en.ts`, `prd-v1.md` §8.3, `components.md` §18. Tests: `insights/insights.test.tsx` +3, red first. No existing test changed. New test IDs: `bucket-months-entries`, `bucket-year-entries`. No Maestro flow changed. Browser renders: `apps/mobile/screenshots/ws8-ix-in2/`. In them the last bar sits a little higher than the others because the browser collapses the blank note line under the bars.

**PROPOSED:**
- The newest cycle starts selected, as in the design doc's sketch.
- Each column is at least 60 wide so five-digit amounts aren't cut. A year is therefore wider than a phone and scrolls sideways, opening at the newest month.

**Design doc differs:** the sketch shows ₹9.8K. The engine's compact format shows amounts under ₹1 lakh in full (₹9,800) and larger ones as ₹1.2L, so the bars do too.

**Owner question:** **See entries** opens all of that cycle's entries, not only this bucket's. PRD §6.11 lists a bucket filter for P-EntryList, but it isn't built. Build it?

**Gate** (Node 24): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1,434 of 1,436 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

### GD1, slide the goal date (branch `ws8/ix-gd1` from `origin/ws9/batch-8` 7d7ee1d, code at `7bd49d7`)

**Built** (interaction-pass.md GD1; conflict-log 105): a custom goal's page has a **By when?** card with a month slider, − and + (one month each) and the finish month. Moving it shows the new monthly and daily amounts from the engine's existing rule. Nothing is saved until **Use this date**, which sends only the new date and needs internet. A failed save keeps the chosen month. The card isn't shown for the emergency fund or a finished goal.

Files: `goals/ui/GoalDateCard.tsx` (new), `goals/GoalDetailScreen.tsx`, `goals/model/goals.ts` (`monthsAhead`, `SLIDE_MONTHS`), `goals/strings/en.ts`, `prd-v1.md` §7.3, `components.md` §21. Tests: `goals/goals.test.tsx` +5 (4 red first; "not for the emergency fund or a finished goal" is a guard). No existing test changed. New test IDs: `goal-date-slider`, `goal-date-earlier`, `goal-date-later`, `goal-date-value`, `goal-date-use`. No Maestro flow changed. Browser renders: `apps/mobile/screenshots/ws8-ix-gd1/`.

**PROPOSED:**
- The range is 1 to 24 months ahead (proposed in the design doc). A saved date past 24 months keeps its place until the user moves it earlier.
- The day of the month stays the same: 10 Mar becomes 10 Apr.
- The card sits under **Add money** and **Take money out**, so those stay where they were.
- The hint "Slide to see the monthly amount for another date" shows until the date moves. The spoken names are "One month earlier" and "One month later".

**Not built:** the "Pick a date" link. The design doc says it stays, but P-GoalEdit offers only 3, 6 or 12 months and has no date picker (PRD §7.4 lists one as Proposed). **Edit** still opens that screen.

**Owner question:** should P-GoalEdit get a date picker? Without one, a goal can't finish more than 24 months out (12 when it's created).

**Gate** (Node 24): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1432 of 1434 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

### MR1, tiles that open entries (branch `ws8/ix-mr1` from `origin/ws9/batch-8` 7d7ee1d, code at `96c7271`)

**Built** (interaction-pass.md MR1; conflict-log 105): on the monthly read's numbers card, **Biggest day** opens that day's entries and **Top category** opens that category for the month. Both carry a chevron. A closed month opens the server's read-only list for that cycle; "Your month so far" opens the entries on the phone. Back returns to the same card. Spent and No-spend days don't open anything, and tapping them still turns the card.

Files: `insights/ui/StatTile.tsx` (optional `opens`), `insights/MonthlyReadScreen.tsx`, `insights/ui/StoryCards.tsx`, `prd-v1.md` §8.9, `components.md` §28. Tests: `insights/monthly-read.test.tsx` +4, red first. No existing test changed. New test IDs: `monthly-read-biggest-day`, `monthly-read-top-category`. No Maestro flow uses the tiles, so none changed. Browser renders: `apps/mobile/screenshots/ws8-ix-mr1/`.

**PROPOSED:** a swipe that starts on a tile turns the card (after 40 pt) instead of pressing the tile. `StoryCards` is shared, so the weekly check-in behaves the same way.

**To check on a device:** that swipe. The tests call the touch handlers directly, so they don't prove how iOS and Android hand the touch over.

**Owner questions:** none.

**Gate** (Node 24): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1,431 of 1,433 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

### VO2, fix a missing amount inline (branch `ws8/ix-vo2` from `origin/ws9/batch-8` 3fd31c1, code at `6331dfd`)

**Built** (interaction-pass.md VO2; conflict-log 105): on P-VoiceText, a part with no amount is now a row with an empty amount box, its category, its day and ×. The box is never ₹0. Save waits until every row has an amount from ₹1 to ₹10,00,000 or is removed. "Left until salary" and the Save count include a row once its amount is typed. The category and day come from the engine's own reading of the words, including a day word earlier in the message.

Files: `voice/VoiceTextScreen.tsx`, `voice/strings/en.ts`, `spends/model/parse.ts` (`missing`; the engine isn't changed), `packages/ui` `AmountInput` (new `compact` option, with a story and a test), `prd-v1.md` §6.9, `components.md` §4. Tests: `voice.test.tsx` +2 and `parse.test.ts` +2, red first; `AmountInput.test.tsx` +1. No existing test changed. New test IDs: `item-<n>-amount`. No Maestro flow changed. Browser renders: `apps/mobile/screenshots/ws8-ix-vo2/`.

**PROPOSED:**
- Rows with no amount come after the others, not in the order typed.
- The line "We couldn't find an amount in 'lunch'. Try 'Lunch 250'." stays under the row until it's filled, because existing tests fix it. The interaction pass wanted the row in its place.
- Rows with no amount count towards the 10-item limit.
- `parse_saved`'s `items_removed` now counts removed rows that had no amount.
- Spoken forms: "Add an amount for lunch", "Amount for lunch, two hundred fifty rupees".

**Owner question:** with the box there, should the line under it be only "Add an amount"? It needs two existing tests changed.

**Gate** (Node 24): mobile and ui lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1,442 of 1,444 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); `@paisaroll/ui` tests 471 of 471; API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

### GD2, one-tap deposit amounts (branch `ws8/ix-gd2` from `origin/ws9/batch-8` 519a3b1, code at `3b221da`)

**Built** (interaction-pass.md GD2; conflict-log 105): **Add money** offers "This month's ₹734" (the goal's monthly amount) and "Same as last time ₹500" (the last deposit, if there was one) under the empty amount box. A tap fills the box and saves nothing. When both amounts are the same, only the first chip shows. There is no larger amount. Taking money out offers no chips.

Files: `goals/DepositScreen.tsx`, `goals/strings/en.ts`, `prd-v1.md` §7.5. Tests: `goals/goals.test.tsx` +4 (3 red first; "taking money out offers none" is a guard). No existing test changed. New test IDs: `deposit-chip-monthly`, `deposit-chip-again`. No Maestro flow changed. Browser renders: `apps/mobile/screenshots/ws8-ix-gd2/`.

**PROPOSED:**
- A deposit waiting to sync on this phone counts as the last one. A refused deposit doesn't.
- Deposits aren't kept on the phone, so offline the last amount shows only when it is still waiting to sync.
- The emergency fund gets the same chips, using the plan's monthly amount.
- Spoken forms: "This month's, seven hundred thirty-four rupees", "Same as last time, five hundred rupees".

**Owner questions:** none.

**Gate** (Node 24): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` 1,442 of 1,444 passed, failing only the two that wait for the owner (`home.test.tsx:404`, `level.test.tsx:95`); API types, migrations, events and art credits checks match; the five sweeps have 0 findings; `pnpm format:check` clean.

**Queue finished.** All eight items are pushed. A trial merge of MR1, GD1, IN2, VO2 and GD2 into 519a3b1 conflicts only in this file (keep every section).

**Correction to IN3 and VO1:** the `art.test.tsx` "no goals shows its art" failure listed there happens only on Node 22. On Node 24, which CI uses, it passes.
