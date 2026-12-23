# Journey coverage for end-to-end flows

> **Status:** draft 6, 2026-12-23 · Owner: WS9 (brief M1 item 5; batch 3 lane F; batch 5 lane E; batch 8 lane E)
> **Rule:** one Maestro flow per journey in [journeys.md](../../product/journeys.md), and per branch, that the app can drive (ADR [0900](../../engineering/adr/0900-maestro-e2e.md)). Flows live in `e2e/flows/<journey>/` ([README](../../../e2e/flows/README.md)). Every flow passes `maestro check-syntax` (2.14.0), `flow-ids.mjs` and `flow-order.mjs`. Flows marked **new** were added on `ws9/screens-and-journeys`, and **batch 5** on `ws9/e2e-batch5`; their first device results are in [WS-9.md](../../plans/status/WS-9.md). Flows marked **batch 6**, **batch 7** and **batch 8** were added on `ws9/e2e-batch6`, `ws9/e2e-batch7` (lane K cherry-picks) and `ws9/e2e-batch8`. Flows marked **draft 6** were added on `ws9/e2e-ix-batch8` and `ws9/e2e-coverage-journeys`; all of them passed on Android (run 51255353292), and iOS is still to come; results and the red check are in [lane-E-2026-12-23.md](../../plans/status/lane-E-2026-12-23.md).

**Can't be automated** means one of: the screen is a placeholder or isn't built; the step happens outside the app (a push, SMS, a store, a website, another phone); or it needs the phone's own date to move. Days the server must have seen are given by the test clock, or by ageing the account (`e2e/fixtures/age-account.mjs`).

## By journey and branch

| # | Journey · step or branch | Flow | Notes |
|---|---|---|---|
| J1 | Steps 1–22: intro → quiz → reveal → sign in → setup → goal → analytics → first spend → reminders | `j01-first-open/` | |
| J1 | Back keeps answers; "Change my numbers" keeps every answer; app killed mid-quiz resumes; "Start again" clears after a ConfirmSheet | `j01-quiz-branches/` (**new**) | Kept answers are shown by Next moving on with nothing re-entered |
| J1 | Returning number at step 13: no consent or name; "Use these new answers?" ConfirmSheet | `j01-returning-number/` (**new**, Use these) and the screenshot pass (`screens/`, Keep) | Test number 2 after J2 |
| J1 | "Share on WhatsApp" on P-Reveal → P-Share | Can't yet | Not built: P-Share has the money type only (`ShareScreen.tsx`) |
| J1 | No internet at step 12 (P-Phone offline) | `j01-phone-offline/` (**draft 6**, Android only) | Airplane mode. No code is sent, so it costs none of the number's sends |
| J1 | OTP lockout, expired code, rate limit | Not automated | 3 wrong codes lock a shared test number for 15 minutes and would fail the flows after it; covered by the api's integration tests |
| J2 | Skip path, setup with salary, quiz later | `j02-skip-path/` | |
| J3 | Steps 1–3: "Not sure" → provisional reveal | `j03-provisional/` | |
| J3 | Step 6: "Other city" → provisional | `j03-other-city/` (**new**) | |
| J3 | Steps 4–5: the Provisional chip on P-Plan and P-Level; the missing answer given later | `j03-missing-answer/` (**draft 6**) | Test number 3, no new code. The way in is P-Level's step card: **the chip isn't a button in the app**, though journeys.md step 5 says it opens P-PlanInputs. Unknown emergency fund; the unknown salary is left to the engine's tests |
| J4 | Step 3: + → Add a spend → save → toast | `j04-daily-habit/` | |
| J4 | Batch 3: Add an investment from P-Spends; the row reads "… invested" | `j04-investment/` (**batch 5**) | J9's friend (test number 3) |
| J4 | Batch 3: income with source Refund asks "Which category was this for?" and won't save without it | `j04-refund/` (**batch 5**) | Needs `entry-source` on the source chips (added) |
| J4 | Batch 3: a new spend starts on the most-used category; none for a user with no spends | `j04-preselect/` (**batch 5**) | |
| J4 | Batch 3: deleting an entry asks first in a red ConfirmSheet | `j04-delete-entry/` (**batch 5**) | The sheet and its title are checked; the colour can't be read by Maestro, so the screenshot `j04-delete-confirm` is kept in the run output |
| J4 | Batch 7: delete from the row with Undo (Q33) | `j04-delete-undo/` (**batch 7**) | The swipe itself on Android only: its buttons are hidden from screen readers, so Maestro can't see them on iOS, where the flow deletes from the edit form |
| J4 | Batch 7: Home's "No spend today" chip (Q35) | `j04-no-spend-chip/` (**batch 7**) | J2's user, the only one with an empty today on both platforms |
| J4 | Batch 4: "+N pending" on Home's coin pill and on P-Rewards after a no-spend mark offline | `j04-pending-coins/` (**batch 5**, Android only) | Airplane mode is Android only. P-Rewards is opened once online first: it keeps its last copy in memory for offline reads |
| J4 | Batch 4: P-Rewards and P-CoinHistory show held referral coins as "Pending" | `j04-held-coins/` (**draft 6**, aged account) | Stage `held-referral`: the friend is another account of the run, so no fourth number |
| J4 | Steps 1, 4–7 on a second day ("what changed", No spend today, 9 pm push) | Can't | The phone's date doesn't move with the test clock, and "No spend today" is keyed to the phone's day; a push can't be tapped |
| J5 | Step 5: Get a freeze → Use 50 coins | `j05-freeze/` (**new**) | J2's user; the sheet is opened by its link |
| J5 | Steps 4–7: check-in card → cards → Done | `j05-checkin/` (**batch 6**, aged account) | The 7 days before today are seeded; the api closes the streak from them |
| J5 | Step 6 offline: no saved copy, Try again, Done refused | `j05-checkin-offline/` (**batch 6**, Android only, aged account) | |
| J5 | Step 8: the 7-Day Streak badge and its sheet | `rewards/03-earned-badge.yaml` (**draft 6**, aged account) | |
| J5 | Steps 1–3: day-7 push | Can't | A push can't be tapped |
| J6 | Steps 4–5: the money type unlocked → P-MoneyTypeReveal → P-Share | `j06-money-type/` (**draft 6**, aged account) | Stage `money-type`: 11 spends over 21 days. N16 is a push. Its share sheet is the phone's own |
| J7 | Steps 8–9: P-LevelUp, the I09 invite sheet, Home's invite card | `j07-salary-day/`, `j07-invite-once/` (**batch 6**) | |
| J7 | Step 8 on the test clock: See what's next → P-Level | `j07-level-up-clock/` (**batch 8**, Android) | The level is raised in plan inputs, not by the salary itself |
| J7 | Steps 6–7: monthly read from Home's card | `j07-monthly-read/` (**batch 6**, aged account) | The cycle is closed by the real job |
| J7 | Late entries: "Updated with late entries", an investment listed but not counted | `j07-late-entries/` (**batch 6**, aged account) | |
| J7 | Steps 1–5, 10: salary added, push | Can't yet | The 9 am push can't be tapped |
| J8 | Steps 1, 3, 4: outdated balance → P-Balance | `j08-balance-outdated/` (test clock) | Steps 2, 5, 6: push, coins job, monthly read placeholder |
| J9 | Friend: link → P-Consent invite field → P-Name | `j09-referral/` | |
| J9 | Inviter: P-Referral code and share buttons | `you/07-invite.yaml` | Status list and rewards need a qualified friend (Play Integrity / App Attest); the store and install referrer are outside the app |
| J10 | Step 3's gate; steps 4–7 on Android | `j10-statement/` | |
| J10 | Step 8: delete data from this statement | `j10-statement-delete/` (**new**, Android only) | iOS can't pick a statement (system picker) |
| J10 | Steps 1–2: the I05 suggestion card | `j10-suggestion/` (**batch 6**, aged account) | Tracker day 10, one logged day |
| J11 | Case C: new install, returning user | `j11-returning/` | |
| J11 | Case A: reopen with a valid session | Every flow that starts with `launchApp` | |
| J11 | Case B: refresh token expired (30 days) | `j11-session-expired/` (**draft 6**, test clock, Android) | A second jump of 31 days, last in the phase |
| J11 | Cases D, E, F, G | Can't | Need a second phone (D, G), a replayed refresh token (E, covered by the api's tests) or the website (F) |
| J12 | Steps 1, 4, 6: offline spend, waiting, synced | `j12-offline/` (Android only) | Offline banner not built (no layout); iOS needs a debug network switch |
| J12 | Step 8: log out with unsynced entries | `j12-log-out-unsynced/` (**draft 6**, Android only) | Conflict-log 106, #12 fixes the word "change" |
| J13 | Step 2: unsynced-entries warning on P-Delete | `j13-unsynced-warning/` (**new**, Android only) | |
| J13 | Required consent → P-Delete; steps 1, 3–5: code, final ConfirmSheet, P-Welcome deleted banner | `j13-delete/` (**new**) | Deletes J9's friend (test number 3), last in the run |
| J13 | Sign-in within 30 days to keep the account | Can't yet | **Not built in the app.** The api has `POST /privacy/delete/cancel`, but no screen calls it, so a user who signs back in gets errors (PRD §10; conflict-log 62) |
| J13 | Web deletion (W-01) | Can't | A website page |
| J14 | Step 1: P-Export → code → request created | `j14-export/` (**new**) | Steps 2–3 need the export job and the N04 push |
| J15 | Plan inputs change, what changed | `j15-plan-inputs/` | |
| J15 | Step 3: salary change in P-Setup (edit) | `j15-salary-change/` (**new**) | J2's user |
| J15 | Step 4: level up → P-LevelUp | `j07-salary-day/` | |
| J15 | Step 5: level down → card I08 on Home, once, and no P-LevelUp | `j07-invite-once/` (**draft 6**) | Health cover No takes J1's user down a level |
| J15 | Step 6: offline saving blocked | `j15-offline-save/` (**draft 6**, Android only) | |
| J16 | Steps 1–3: new goal → deposit → 25% milestone | `j16-goals/` | |
| J16 | Batch 7: Add money on a goal's card (P-Goals, P-Spends) | `j16-card-add-money/` (**batch 7**) | |
| J16 | The month slider, the amount chips (GD1, GD2) | `j16-goal-date/` (**draft 6**) | |
| J16 | Steps 4, 7: take out; goal reached, Goal Achiever | `j16-take-out/` (**draft 6**) | Test number 3 |
| J16 | Steps 5–6: the +250 coins and their reversal; level-up from an emergency-fund deposit | Not automated | The coins need a goal 30 days old: the api's integration tests. **The app ignores the level change a deposit returns**, so no P-LevelUp shows after one, though PRD §7 AC 7 asks for it |
| J17 | Steps 1, 3: add a bill, Mark paid | `j17-bills/` | |
| J17 | Credit-card bill: "Did you add these card spends one by one?" | Can't yet | Not built in BillsScreen |
| J17 | Step 2: N07/N08 reminders | Can't | Pushes |
| J18 | Step 3: no freeze → fresh start | `j18-missed-day/` (test clock) | |
| J18 | Step 2: freeze held → used | `j18-freeze-used/` (**draft 6**, aged account) | Stage `freeze-used`. The push N13 can't be checked |
| J18 | Steps 4–5: late entry, backdating | Not automated | Covered by the api's integration tests |
| J19 | Steps 1–2, 4: typed entry, correction, save | `j19-voice-text/` | Text only: simulators have no microphone |
| J19 | Step 3: parser-improvement prompt → Allow | `j19-parser-prompt/` (**new**) | J2's user (first correction ever) |
| J19 | Step 5: "We couldn't read an amount"; the examples (VO1, VO2) | `j19-examples/` (**draft 6**) | Typed only |
| J20 | Step 1: under 18 blocks the quiz | `j20-under-18/` | |
| J20 | Step 2: P-Consent without the 18+ tick | `j20-consent-tick/` (**new**) | Test number 2 before J2; no account made |
| J20 | Step 3: an existing account edited to under 18 | `j20-account-under-18/` (**draft 6**, aged account) | Ends J2's account, so it is the last aged flow |

**Not journeys, also run nightly:** the screen flows below (`insights/`, `rewards/`, `spends/`, `you/`, the last now with the parser-improvement switch in P-Privacy), and `screens/`, the screenshot pass: every screen J1's user can reach, light and dark, on both platforms (artifacts `screens-android`, `screens-ios`).

**Totals (draft 6):** 70 rows: 58 with a flow; 4 can't yet (a screen or step isn't built: J1 share, J13 keep, J17 card question); J7's push row is counted with these; 5 can't (a push, the website, a second phone, the phone's own date); 3 left to the api's integration tests; none "not yet".

**Order on one device:** see `e2e/flows/config.yaml` and its comment. J1 creates the test user the next flows and `you/` reuse; J11 reinstalls. Test number 2: J20's consent check, J2, then the returning-number, parser-prompt, freeze and salary flows. Test number 3: J9, J14, the batch 5 J4 flows, J3's missing answer and J16's reached goal (no new code), J13 (deletes it, last). The OTP limits (3 sends per number in 10 minutes, 5 a day, a 30-second resend wait; SH §4.2) bound how many flows can sign in with one number: each number stays at 3 or fewer sends a night, and number 1 at 4 (J1, J11 and the screenshot pass twice).

**journeys.md J19 example:** step 3 says "auto" is changed from Other to Travel, but the category dictionary already reads "auto" as travel (`data/categories/v1/categories.json`). The flows correct Lunch (food → eating out) instead. The journey's example needs a different word (product doc; owner's call).

## Screen flows (not one journey)

Flows for screens on `main` that no journey drives end to end. Each reuses J1's signed-in user and is named in `flowsOrder` in both `config.yaml` and `config-ios.yaml` (`flow-order.mjs` checks the names).

| Flow (`name:`) | Screens (source) | File | What it checks |
|---|---|---|---|
| Insights | P-Insights, P-DayMap (screens.md) | `insights/flow.yaml` | Spends' Insights view from `paisaroll://spends?view=insights`, Day by day, Back |
| Home pills and money card | P-Home, P-Rewards, P-StreakSheet, P-EntryList, P-Bucket, P-Spends (interaction-pass HM1, HM2) | `home/01-pills-money-card.yaml` | Both pills and the money card's three press areas (**batch 7**) |
| Bucket category to entries | P-Bucket, P-EntryList, P-CategoryMap (IN1, Q34) | `insights/02-bucket-entries.yaml` | Food in Daily needs opens its entries; the Move button opens P-CategoryMap (**batch 7**) |
| Notification links | P-Home, P-AddSheet, P-CheckIn, P-StreakSheet (notifications.md N09, N12, N14, N13) | `links/01-notification-links.yaml` | Five of the 14 links in WS-3.md's table, opened as links (a push can't be tapped): `home`, `add` and `check-in/{weekId}` with the app open, `rewards/streak` with it killed (**batch 7**) |
| Notification link to a monthly read | P-MonthlyRead (N11) | `links/02-monthly-read-link.yaml` | The fifth: `monthly-read/{cycleId}` opens the closed cycle, not the month so far. Aged account (**batch 7**) |
| Rewards | P-Rewards, How streaks work, coin history (screens.md §8) | `rewards/flow.yaml` | Home's coin pill → P-Rewards, with today Logged on the seven-day strip (**batch 7**); the streak sheet, Invite friends and coin history open over it and close back to it |
| Rewards badges | P-Rewards, P-BadgeSheet (PRD §9.7) | `rewards/02-badges.yaml` (**batch 8**) | A locked badge opens its sheet, which says Locked; Close returns |
| Insights fold row | P-Insights (IN3) | `insights/03-fold-row.yaml` (**draft 6**) | The fold row opens and closes the rest of the list |
| Monthly read tiles | P-MonthlyRead, P-EntryList (MR1) | `insights/04-monthly-read-tiles.yaml` (**draft 6**, aged account) | The swipe; Biggest day and Top category open their entries; the short first month's words |
| Bucket bars | P-Bucket, P-EntryList (IN2) | `insights/05-bucket-bars.yaml` (**draft 6**, aged account) | A bar gives its amount; See entries keeps the bucket filter |
| Plan monthly roll | P-Plan (PL2) | `plan/01-monthly-roll.yaml` (**draft 6**) | |
| Home money level | P-Home, P-Level (PRD §4.8, §6.2) | `home/02-money-level.yaml` (**batch 8**) | The card's label is words only; the card and the "Next step" row open P-Level; a ladder row opens a sheet with the level's name and tagline |
| Spends goal card and bills | P-Spends rows 3 and 5, P-AddSheet goal row (PRD §6.6, §6.7) | `spends/flow.yaml` | The goal card (J1's emergency fund) → P-GoalDetail → back; Upcoming bills' See all → P-Bills → back; + → Add money to a goal → picker → Back, then Trip → P-Deposit, ₹100 added, toast on P-Spends. Needs J16's Trip goal and J17's paid Rent bill (no Upcoming row, See all shown) |
| You tab | P-You (PRD §10.2) | `you/01-you-tab.yaml` | Profile card, rows to Legal, haptics switch, Log out's sheet cancelled |
| You profile edit | P-ProfileEdit (PRD §10.3) | `you/02-profile.yaml` | A bad email caught on Save, a good one saved, Back to P-You |
| You reminders | P-Reminders (PRD §10.4) | `you/03-reminders.yaml` | Master switch on, daily time from the sheet, master off (toast) |
| You privacy | P-Privacy (PRD §10.5) | `you/04-privacy.yaml` | The marketing consent on and off, each with its toast |
| You privacy parser improvement | P-Privacy (PRD §10.5; consents.md §4.4) | `you/08-privacy-parser.yaml` | The parser-improvement switch flipped twice, each with its toast (**new**) |
| You help and FAQ | P-Help, P-FAQ (PRD §10.8) | `you/05-help-faq.yaml` | FAQ search, the coins article, back to Help |
| You legal | P-Legal (PRD §10.9) | `you/06-legal.yaml` | The four page rows, DIS-1 and the version (pages aren't opened: no network) |
| You invite | P-Referral from P-You (PRD §9.8) | `you/07-invite.yaml` | The code, both share buttons, the empty state (nothing shared) |

## Test IDs

testing.md §2.4 says flows select by `testID`. Before each flow is written, WS9 lists the IDs it needs and asks the screen's owner for any that are missing. The IDs the first four flows needed were added on `ws3/e2e-test-ids`: the auth buttons and consent ticks, the quiz's chip questions, and the suggested goal's buttons. `ChipGroup` now gives each chip `<testID>-<value>`. The next five flows' IDs were added on `ws8/e2e-test-ids`: category chips, goal tile, by-when and save, add money and take out, deposit save, the milestone sheet's OK, and each parsed voice item's category button (`item-<n>-category`, by position).

**Requests from this lane:** WS7: build "Keep my account" after sign-in (J13), and decide whether the Provisional chip is a button (J3 step 5). WS8: open P-LevelUp when a deposit raises the level (PRD §7 AC 7). No testID is missing for a flow above, and no fourth test number is needed.

## What the backend needs (WS2)

- **Fixed OTP code for listed test numbers** (testing.md §6): built on `ws2/otp-test-numbers` (`OTP_TEST_NUMBERS`, `OTP_TEST_CODE`; refused outside test adapters). The local Compose stack lists three numbers.
- **A way to move the server's clock** for J7, J8 and J18 (salary day, a missed day): built on `ws2/test-clock`. `TEST_CLOCK_OFFSET_DAYS` (whole days, 0–366, **PROPOSED**) moves every time the api and the jobs read; refused unless test adapters, like the OTP numbers, so never in staging or prod. No route: a harness restarts the Compose `api` with a new value and runs the day's jobs (`docker compose run --rm api dist/jobs.js salary-credit`). The phone's clock isn't moved: the server already logs an entry on its own day when the phone's clock is more than 10 minutes off (offline-sync.md §9). The nightly's test-clock phase is that harness step (J8, 2026-12-18): after the main flows it restarts the api ahead, runs `salary-credit` and runs the flows tagged `clock` (J8, and J18's fresh start since 2026-12-18). The refresh token lasts 30 days and slides at each refresh (policy.ts, SH-BRD §4.4), so a jump of 30 days or more signs the phone out. Reach a salary day a month away in two steps, opening the app in between.
