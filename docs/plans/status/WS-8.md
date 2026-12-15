# WS-8 status: Mobile features (Spends, Goals, Insights, Rewards, You)

_Branch `ws8/mobile-features` · worktree `../paisaroll-ws8` · updated 2026-12-15_

## Milestone

**M1 Spends and adding entries (offline-first): built in code and tests, with concerns.** Not checked on a device yet (below). The WS3 test row is updated with the owner's approval (below).
**M2–M4: not started.** WS6's routes for M2 (goals, bills, statements, coins) are on `main`; referrals and M3's routes are not.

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

### Mutation check (each planted bug failed tests, then was removed)

Unsynced spends ignored by the money card (5 fail) · no "Waiting to sync" chip (1) · tomorrow allowed as a date (6) · "No spend today" always offered (1).

### Commands run after the last change (2026-12-14)

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint .                          → exit 0
$ npx jest
Test Suites: 1 failed, 30 passed, 31 total
Tests:       1 failed, 202 passed, 203 total
  ● app shell › /spends shows its placeholder        (WS3's row, below)
$ node scripts/check-api-schema.mjs     → API types match openapi.json
$ npx prettier --check (WS8's files)    → clean
```

## Device check: not done

Not started. The Mac was on battery (25%, about 40 minutes left), had 4.7 GB free disk, and another session's Android emulator was running. Screenshots need a signed-in user with tracking set up against the local Compose stack (P-Setup is WS7's M2 and isn't built), so the check also needs that stack running. Pending: Android and iOS, light and dark, plus landscape and 200% text for P-Spends and P-Entry (CL 65), TalkBack and VoiceOver.

## Owner's decisions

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

## Not built in M1, and why

- **Parser-improvement prompt** (consents §4.4; moment `parser_prompt`; `POST /parser/corrections`). The consent grant needs the notice version from `GET /config`, which WS3's config client (M2 step 14) serves; it isn't on `main`.
- **Mic and on-device speech.** Waiting on Q15 and an ADR for a speech package (owner, 2026-12-14).
- **Investment entries; the refund "Which category was this for?" question.** Both Proposed (categories §8.3–§8.4).
- **Goal card, upcoming bills, goal-deposit and statement rows.** These come with M2 (goals, bills, statements).
- **Insights segment.** M3.
- **Analytics events** (`entry_added`, `text_parsed`, …). WS3's telemetry (M2 step 14) isn't on `main`.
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

1. Owner decision on the app-shell row.
2. Device check (Android first) when on mains power with space free.
3. M2: goals, bills, statements, EMI, against WS6's routes on `main`.
