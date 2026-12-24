# Journey coverage for end-to-end flows

> **Status:** draft 11, 2026-12-26 (batch 9 at e30861d7) · Owner: WS9 (brief M1 item 5; batch 3 lane F; batch 5 lane E; batch 8 lane E)
> **Rule:** one Maestro flow per journey in [journeys.md](../../product/journeys.md), and per branch, that the app can drive (ADR [0900](../../engineering/adr/0900-maestro-e2e.md)). Flows live in `e2e/flows/<journey>/` ([README](../../../e2e/flows/README.md)). Every flow passes `maestro check-syntax` (2.14.0), `flow-ids.mjs` and `flow-order.mjs`. Flows marked **new** were added on `ws9/screens-and-journeys`, and **batch 5** on `ws9/e2e-batch5`; their first device results are in [WS-9.md](../../plans/status/WS-9.md). Flows marked **batch 6**, **batch 7** and **batch 8** were added on `ws9/e2e-batch6`, `ws9/e2e-batch7` (lane K cherry-picks) and `ws9/e2e-batch8`. Flows marked **draft 6** were added on `ws9/e2e-ix-batch8` and `ws9/e2e-coverage-journeys`; all of them passed on Android (51255353292) and on iOS (51323017126); the red checks are in [lane-E-2026-12-23.md](../../plans/status/lane-E-2026-12-23.md) and [lane-E-2026-12-24.md](../../plans/status/lane-E-2026-12-24.md). Flows marked **draft 7** came with batch 9: `prd-gap/` (lane B's screens; 07 to 11 are lane M's) and `home/03-lifestyle-left.yaml`. Flows marked **draft 9** are on `ws9/e2e-day3-main` and `ws9/e2e-day3-aged`; they pass the three checks above. Flows marked **draft 10** are on lane E's day-four branches; device results for drafts 9 and 10 are in [lane-E-2026-12-25.md](../../plans/status/lane-E-2026-12-25.md).

**Can't be automated** means one of: the screen is a placeholder or isn't built; the step happens outside the app (a push, SMS, a store, a website, another phone); or it needs the phone's own date to move. Days the server must have seen are given by the test clock, or by ageing the account (`e2e/fixtures/age-account.mjs`).

## By journey and branch

| # | Journey · step or branch | Flow | Notes |
|---|---|---|---|
| J1 | Steps 1–22: intro → quiz → reveal → sign in → setup → goal → analytics → first spend → reminders | `j01-first-open/` | |
| J1 | Back keeps answers; "Change my numbers" keeps every answer; app killed mid-quiz resumes; "Start again" clears after a ConfirmSheet | `j01-quiz-branches/` (**new**) | Kept answers are shown by Next moving on with nothing re-entered |
| J1 | Returning number at step 13: no consent or name; "Use these new answers?" ConfirmSheet | `j01-returning-number/` (**new**, Use these) and the screenshot pass (`screens/`, Keep) | Test number 2 after J2 |
| J1 | "Share on WhatsApp" on P-Reveal → P-Share's identity card, no amount on it | `prd-gap/01-reveal-share-phone.yaml` (**draft 7**) | Signed out, no backend. Send is checked, not tapped: the share sheet is the phone's own |
| J1 | Step 12's wording: "Enter your mobile number", or "Welcome back" for I already have an account, with DIS-10 | `prd-gap/01-reveal-share-phone.yaml` (**draft 7**) | |
| J1 | No internet at step 12 (P-Phone offline) | `j01-phone-offline/` (**draft 6**, Android only) | Airplane mode. No code is sent, so it costs none of the number's sends. `prd-gap/02-phone-offline.yaml` (**draft 7**, Android only) opens P-Phone already offline: "Needs internet to send your code." and Send code off |
| J1 | Step 12: Send code is always on; a number that can't be right says "Enter a valid 10-digit mobile number" (conflict-log 107 K1) | `prd-gap/14-phone-invalid.yaml` (**draft 9**) | Signed out; no code is sent |
| J1 | Quiz step 3: the premium box shows only once a cover is Yes (107 G1) | `prd-gap/13-premium-field.yaml` (**draft 9**) | Signed out, by the step's link |
| J1 | The quiz opened again by a signed-in user: "From your quiz" under the filled answers (107 F2) | `prd-gap/12-quiz-retake-prefill.yaml` (**draft 9**) | J1's user. It leaves a quiz draft on the phone, so it runs last before J11's reinstall |
| J1 | Step 13: a wrong code, a code that no longer works, "You've asked for a few codes already", the 15-minute lock | `j01-otp-errors/` (**draft 10**) | Test number 4, used by nothing else: the flow ends with it locked. The code stops working because a newer one was asked for; the 5-minute expiry shows the same words and is in the api's tests |
| J2 | Skip path, setup with salary, quiz later | `j02-skip-path/` | **Draft 9:** "From your setup" under the salary the quiz starts with (107 F2) |
| J3 | Steps 1–3: "Not sure" → provisional reveal | `j03-provisional/` | |
| J3 | Step 6: "Other city" → provisional | `j03-other-city/` (**new**) | |
| J3 | Steps 4–5: the Provisional chip on P-Plan and P-Level; the missing answer given later | `j03-missing-answer/` (**draft 6**), `prd-gap/06-provisional-chips.yaml` (**draft 7**) | Test number 3, no new code. The first goes in by P-Level's step card; the second by the chip itself, on Home (with DIS-5), P-Plan and P-Level, and opens "How we calculated this" from P-Plan and P-Level. Unknown emergency fund; the unknown salary is left to the engine's tests |
| J4 | Step 3: + → Add a spend → save → toast | `j04-daily-habit/` | |
| J4 | Batch 3: Add an investment from P-Spends; the row reads "… invested" | `j04-investment/` (**batch 5**) | J9's friend (test number 3) |
| J4 | The Investments chip on See all entries (107 C9) | `j04-investment/02-investments-chip.yaml` (**draft 9**) | Straight after the row above, which leaves an investment to find |
| J4 | Batch 3: income with source Refund asks "Which category was this for?" and won't save without it | `j04-refund/` (**batch 5**) | Needs `entry-source` on the source chips (added) |
| J4 | Batch 3: a new spend starts on the most-used category; none for a user with no spends | `j04-preselect/` (**batch 5**) | |
| J4 | Batch 3: deleting an entry asks first in a red ConfirmSheet | `j04-delete-entry/` (**batch 5**) | The sheet and its title are checked; the colour can't be read by Maestro, so the screenshot `j04-delete-confirm` is kept in the run output |
| J4 | Batch 7: delete from the row with Undo (Q33) | `j04-delete-undo/` (**batch 7**) | The swipe itself on Android only: its buttons are hidden from screen readers, so Maestro can't see them on iOS, where the flow deletes from the edit form |
| J4 | Batch 7: Home's "No spend today" chip (Q35) | `j04-no-spend-chip/` (**batch 7**) | J2's user, the only one with an empty today on both platforms |
| J4 | Batch 4: "+N pending" on Home's coin pill and on P-Rewards after a no-spend mark offline | `j04-pending-coins/` (**batch 5**, Android only) | Airplane mode is Android only. P-Rewards is opened once online first: it keeps its last copy in memory for offline reads |
| J4 | Batch 4: P-Rewards and P-CoinHistory show held referral coins as "Pending" | `j04-held-coins/` (**draft 6**, aged account) | Stage `held-referral`: the friend is another account of the run, so no fourth number |
| J4 | Enter in the note saves the spend | `j04-note-enter/` (**draft 11**) | J1's user |
| J4 | A spend the api refuses says "Not saved" and why, then goes through (offline-sync §6, §8) | `j04-refused-spend/` (**draft 11**, aged account) | Stage `no-tracker`, then `prd-gap/11` |
| J4 | Steps 1, 4–7 on a second day ("what changed", No spend today, 9 pm push) | Can't | The phone's date doesn't move with the test clock, and "No spend today" is keyed to the phone's day; a push can't be tapped |
| J5 | Step 5: Get a freeze → Use 50 coins | `j05-freeze/` (**new**) | J2's user; the sheet is opened by its link |
| J5 | Steps 4–7: check-in card → cards → Done | `j05-checkin/` (**batch 6**, aged account) | The 7 days before today are seeded; the api closes the streak from them |
| J5 | Step 6 offline: no saved copy, Try again, Done refused | `j05-checkin-offline/` (**batch 6**, Android only, aged account) | |
| J5 | Step 8: the 7-Day Streak badge and its sheet | `rewards/03-earned-badge.yaml` (**draft 6**, aged account) | |
| J5 | Steps 1–3: day-7 push | Can't | A push can't be tapped |
| J6 | Steps 4–5: the money type unlocked → P-MoneyTypeReveal → P-Share | `j06-money-type/` (**draft 6**, aged account) | Stage `money-type`: 11 spends over 21 days. Since conflict-log 107 C4 the reveal opens by itself on the first Insights visit, and the flow waits for it. N16 is a push. Its share sheet is the phone's own. `insights/07-reveal-once.yaml` (**draft 9**, aged account): the second visit doesn't open it again |
| J7 | Steps 8–9: P-LevelUp, the I09 invite sheet, Home's invite card | `j07-salary-day/`, `j07-invite-once/` (**batch 6**) | **Draft 9:** Share on P-LevelUp opens the level's card, with no amount on it (107 F4) |
| J7 | Step 8 on the test clock: See what's next → P-Level | `j07-level-up-clock/` (**batch 8**, Android) | The level is raised in plan inputs; the salary's own rise is the next row |
| J7 | Step 8: a level the salary's own close raised: read → Done → P-LevelUp | `j07-salary-level/` (**draft 10**, aged account) | Stage `level-at-close`; the real salary-credit and cycle-close jobs raise it |
| J7 | Steps 6–7: monthly read from Home's card | `j07-monthly-read/` (**batch 6**, aged account) | The cycle is closed by the real job. `insights/08-monthly-read-share.yaml` (**draft 9**, aged account): Share on the last card (107 F4) |
| J7 | Late entries: "Updated with late entries", an investment listed but not counted | `j07-late-entries/` (**batch 6**, aged account) | |
| J7 | From the 4th salary day: the read with a graded report card, P-Grade, that month's Insights | `j07-fourth-read/` (**draft 11**, aged account) | Stage `four-closes`, closed by the real job. Needs `ws6/report-card-shape`, which is merged |
| J7 | Steps 1–5, 10: salary added, push | Can't yet | The 9 am push can't be tapped |
| J8 | Steps 1, 3, 4: outdated balance → P-Balance | `j08-balance-outdated/` (test clock) | Steps 2, 5, 6: push, coins job, monthly read placeholder |
| J9 | Friend: link → P-Consent invite field → P-Name | `j09-referral/` | |
| J9 | Inviter: P-Referral code and share buttons | `you/07-invite.yaml` | The store and install referrer are outside the app |
| J9 | Inviter's list with a friend who qualified: Joined, Finishing setup, Rewarded, Not eligible | `j09-referral/02-inviter-list.yaml` (**draft 10**, aged account) | Stage `paid-referral`. The device check (Play Integrity / App Attest) needs real devices |
| J10 | Step 3's gate; steps 4–7 on Android | `j10-statement/` | |
| J10 | Step 8: delete data from this statement | `j10-statement-delete/` (**new**, Android only) | iOS can't pick a statement (system picker) |
| J10 | Steps 1–2: the I05 suggestion card | `j10-suggestion/` (**batch 6**, aged account) | Tracker day 10, one logged day |
| J11 | Case C: new install, returning user | `j11-returning/` | |
| J11 | Case A: reopen with a valid session | Every flow that starts with `launchApp` | |
| J11 | Case B: refresh token expired (30 days) | `j11-session-expired/` (**draft 6**, test clock, Android) | A second jump of 31 days, last in the phase |
| J11 | Cases D, E, F, G | Can't | Need a second phone (D, G), a replayed refresh token (E, covered by the api's tests) or the website (F) |
| J12 | Steps 1, 4, 6: offline spend, waiting, synced | `j12-offline/` (Android only) | `j12-offline/02-offline-banner.yaml` (**draft 9**, Android only): "You're offline. Showing what was saved." on the four tabs (107 C1). iOS needs a debug network switch |
| J12 | Step 1: the quiz and the reveal offline | `screen-states/11` (**draft 11**, Android only) | Signed out |
| J12 | Step 2: what needs the internet says so, and saved content stays | `screen-states/01` to `05`, `08`, `10` (**draft 11**, Android only) | By screen in `docs/qa/test-plans/screen-states.md` |
| J12 | Step 8: log out with unsynced entries | `j12-log-out-unsynced/` (**draft 6**, Android only) | Conflict-log 106, #12 fixes the word "change" |
| J12 | Step 8 with two waiting spends: "2 changes" | `j12-log-out-unsynced/02-two-changes.yaml` (**draft 11**, Android only) | |
| J12 | Steps 4, 6: a waiting spend edited, one deleted, and an app opened offline | `j12-offline/03` to `05` (**draft 11**, Android only) | Lane G's `ws3/outbox-combined` |
| J12, J13 | The api can't be reached (iOS): a spend waits and syncs; log out and P-Delete warn | `j12-no-server/`, `j13-no-server/` (**draft 11**, iOS only) | The nightly stops the api. J15 step 6, B4 and C7 stay Android only: the docs give no words for this state |
| J13 | Step 2: unsynced-entries warning on P-Delete | `j13-unsynced-warning/` (**new**, Android only) | |
| J13 | Required consent → P-Delete; steps 1, 3–5: code, final ConfirmSheet, P-Welcome deleted banner | `j13-delete/` (**new**) | Deletes J9's friend (test number 3), last in the run |
| J13 | Sign-in within 30 days to keep the account | Can't yet | **Not built in the app.** The api has `POST /privacy/delete/cancel`, but no screen calls it, so a user who signs back in gets errors (PRD §10; conflict-log 62). To be built before launch (conflict-log 107, M21) |
| J13 | Web deletion (W-01) | Can't | A website page |
| J14 | Step 1: P-Export → code → request created | `j14-export/` (**new**) | Steps 2–3 need the export job and the N04 push |
| J15 | Plan inputs change, what changed | `j15-plan-inputs/` | |
| J15 | Step 3: salary change in P-Setup (edit) | `j15-salary-change/` (**new**) | J2's user |
| J15 | Step 4: level up → P-LevelUp | `j07-salary-day/` | |
| J15 | Step 5: level down → card I08 on Home, once, and no P-LevelUp | `j07-invite-once/` (**draft 6**) | Health cover No takes J1's user down a level |
| J15 | Step 6: offline saving blocked | `j15-offline-save/` (**draft 6**, Android only) | Since conflict-log 107 L2: Save is off, with "Needs internet" up front. `prd-gap/03-offline-needs-internet.yaml` (**draft 7**, Android only) checks the same on P-Setup, P-Balance and P-StmtUpload |
| J16 | Steps 1–3: new goal → deposit → 25% milestone | `j16-goals/` | |
| J16 | Batch 7: Add money on a goal's card (P-Goals, P-Spends) | `j16-card-add-money/` (**batch 7**) | |
| J16 | Money added to a goal offline waits, then syncs (conflict-log 103) | `screen-states/09` (**draft 11**, Android only) | |
| J16 | The month slider, the amount chips (GD1, GD2) | `j16-goal-date/` (**draft 6**) | |
| J16 | Steps 4, 7: take out; goal reached, Goal Achiever | `j16-take-out/` (**draft 6**), `prd-gap/05-achieved-goal.yaml` (**draft 7**) | Test number 3. The second opens the Achieved group: the reached goal carries "Goal Achiever" |
| J16 | The emergency-fund start card and its suggested target; the chip on a provisional suggestion | `prd-gap/04-goals-start-card.yaml`, `prd-gap/06-provisional-chips.yaml` (**draft 7**) | "Target: one month's salary" on 04. "Reach … → The Strategist" with its chip: `prd-gap/15-start-card-reach.yaml` (**draft 10**, aged account, stage `no-fund`) |
| J16 | Step 5: the +250 coins for a goal 30 days old, and their reversal when it's deleted | `j16-goal-coins/` (**draft 10**, aged account) | Stage `goal-31-days` |
| J16 | Step 6: level-up from an emergency-fund deposit | `prd-gap/09-deposit-level-up.yaml` (**draft 7**, aged account) | |
| J17 | Steps 1, 3: add a bill, Mark paid | `j17-bills/` | |
| J17 | Credit-card bill: "Did you add these card spends one by one?" | `j17-bills/02-card-bill.yaml` (**draft 9**) | 107 C11: asked when the bill's name has "card" or "credit". The flow answers Yes, which adds no spend; No is left to the unit tests |
| J17 | Step 2: N07/N08 reminders | Can't | Pushes |
| J18 | Step 3: no freeze → fresh start | `j18-missed-day/` (test clock) | |
| J18 | Step 2: freeze held → used | `j18-freeze-used/` (**draft 6**, aged account) | Stage `freeze-used`. The push N13 can't be checked |
| J18 | Step 4: a spend saved on the missed day that arrives late repairs the streak and gives the freeze back | `j18-late-entry/02-late-entry.yaml` (**draft 10**, aged account) | Stage `late-entry` makes the entry: the phone's own date can't move |
| J18 | Step 5: a spend dated back to the missed day repairs nothing | `j18-late-entry/01-backdated.yaml` (**draft 10**, aged account) | The spend is added in the app |
| J19 | Steps 1–2, 4: typed entry, correction, save | `j19-voice-text/` | Text only: simulators have no microphone |
| J19 | Step 3: parser-improvement prompt → Allow | `j19-parser-prompt/` (**new**) | J2's user (first correction ever) |
| J19 | Step 5: "We couldn't read an amount"; the examples (VO1, VO2) | `j19-examples/` (**draft 6**) | Typed only |
| J20 | Step 1: under 18 blocks the quiz | `j20-under-18/` | |
| J20 | Step 2: P-Consent without the 18+ tick | `j20-consent-tick/` (**new**) | Test number 2 before J2; no account made. **Draft 10:** taking the 18+ tick away says "PaisaRoll is for people 18 and over." and turns Continue off |
| J20 | Step 3: an existing account edited to under 18 | `j20-account-under-18/` (**draft 6**, aged account) | Ends J2's account, so it is the last aged flow |

**Not journeys, also run nightly:** the screen flows below (`insights/`, `rewards/`, `spends/`, `you/`, the last now with the parser-improvement switch in P-Privacy), and `screens/`, the screenshot pass: every screen J1's user can reach, light and dark, on both platforms (artifacts `screens-android`, `screens-ios`).

**Totals (draft 11):** 89 rows, nine more than draft 10: 82 with a flow; 2 can't yet (J7's push steps; J13 keep, not built); 5 can't (a push, the website, a second phone, the phone's own date). None is left to the api's integration tests alone.

**Order on one device:** see `e2e/flows/config.yaml` and its comment. J1 creates the test user the next flows and `you/` reuse; J11 reinstalls. Test number 4: `j01-otp-errors/` only, which locks it. Test number 2: J20's consent check, J2, then the returning-number, parser-prompt, freeze and salary flows. Test number 3: J9, J14, the batch 5 J4 flows, J3's missing answer and J16's reached goal (no new code), J13 (deletes it, last). The OTP limits (3 sends per number in 10 minutes, 5 a day, a 30-second resend wait; SH §4.2) bound how many flows can sign in with one number: each number stays at 3 or fewer sends a night, number 1 at 3 (J1, J11 and the screenshot pass, which signs in once now), and number 4 at 3 (two from the app, one from the flow's script; a fourth is refused, which is what it checks).

**journeys.md J19 example:** step 3 says "auto" is changed from Other to Travel, but the category dictionary already reads "auto" as travel (`data/categories/v1/categories.json`). The flows correct Lunch (food → eating out) instead. The journey's example needs a different word (product doc; owner's call).

## Screen flows (not one journey)

Flows for screens on `main` that no journey drives end to end. Each reuses J1's signed-in user and is named in `flowsOrder` in both `config.yaml` and `config-ios.yaml` (`flow-order.mjs` checks the names).

| Flow (`name:`) | Screens (source) | File | What it checks |
|---|---|---|---|
| Insights | P-Insights, P-DayMap (screens.md) | `insights/flow.yaml` | Spends' Insights view from `paisaroll://spends?view=insights`, Day by day, Back |
| Home pills and money card | P-Home, P-Rewards, P-StreakSheet, P-EntryList, P-Spends (interaction-pass HM1, HM2; PRD §6.2) | `home/01-pills-money-card.yaml` | Both pills; the money card's day-1 stats (Salary, Next salary, Spent), Spent and the main amount (**batch 7**; day 1 since conflict-log 107 L1) |
| Lifestyle left | P-Home, P-Bucket (HM2) | `home/03-lifestyle-left.yaml` (**draft 7**, aged account) | Past day 1, Lifestyle left opens its bucket |
| Bucket category to entries | P-Bucket, P-EntryList, P-CategoryMap (IN1, Q34) | `insights/02-bucket-entries.yaml` | Food in Daily needs opens its entries; the Move button opens P-CategoryMap (**batch 7**) |
| Notification links | P-Home, P-AddSheet, P-CheckIn, P-StreakSheet (notifications.md N09, N12, N14, N13) | `links/01-notification-links.yaml` | Five of the 14 links in WS-3.md's table, opened as links (a push can't be tapped): `home`, `add` and `check-in/{weekId}` with the app open, `rewards/streak` with it killed (**batch 7**) |
| Notification link to a monthly read | P-MonthlyRead (N11) | `links/02-monthly-read-link.yaml` | The fifth: `monthly-read/{cycleId}` opens the closed cycle, not the month so far. Aged account (**batch 7**) |
| Rewards | P-Rewards, How streaks work, coin history (screens.md §8) | `rewards/flow.yaml` | Home's coin pill → P-Rewards, with today Logged on the seven-day strip (**batch 7**); the streak sheet, Invite friends and coin history open over it and close back to it |
| Rewards badges | P-Rewards, P-BadgeSheet (PRD §9.7) | `rewards/02-badges.yaml` (**batch 8**) | A locked badge opens its sheet, which says Locked; Close returns |
| Insights fold row | P-Insights (IN3) | `insights/03-fold-row.yaml` (**draft 6**) | The fold row opens and closes the rest of the list |
| Monthly read tiles | P-MonthlyRead, P-EntryList (MR1) | `insights/04-monthly-read-tiles.yaml` (**draft 6**, aged account) | The swipe; Biggest day and Top category open their entries; the short first month's words |
| Bucket bars | P-Bucket, P-EntryList (IN2) | `insights/05-bucket-bars.yaml` (**draft 6**, aged account) | A bar gives its amount; See entries keeps the bucket filter |
| Insights past months | P-Insights, P-CyclePicker, P-MonthlyRead (107 C5) | `insights/06-past-months.yaml` (**draft 9**, aged account) | Past months lists the closed month, and its row opens that month's read |
| Spends past cycle | P-Spends for a closed month (107 L3) | `spends/02-past-cycle.yaml` (**draft 9**, aged account) | The month's range as the title, no add bar, its Income and Spent, then Activity and Insights for that month |
| A Grade badge | P-Rewards, P-BadgeSheet (107 C6) | `rewards/04-a-grade-badge.yaml` (**draft 9**, aged account) | Stage `a-grade`, then the two real jobs: the close awards the badge |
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

## Batch 9's screens (lane B's PRD gaps)

By gap number in [lane-B-2026-12-23.md](../../plans/status/lane-B-2026-12-23.md). Flows 07 to 11 are lane M's.

| Gap | What | Covered by |
|---|---|---|
| A1, A2, A3 | Provisional chip on Home, P-Plan and P-Level opens the Not sure answers; How we calculated this from P-Plan and P-Level | `prd-gap/06` |
| A5 | "We couldn't work this out. Try again." | Unit test only: no answer makes the engine fail |
| A7, B1, B3 | P-Share's identity card; P-Phone's two titles; DIS-10 | `prd-gap/01` |
| B4 | P-Phone offline | `prd-gap/02` (Android) |
| C1 | The money card on day 1, and after it | `home/01`, `home/03` (aged) |
| C2 | P-Spends' Set up button with no tracker | `prd-gap/11` (aged, stage `no-tracker`) |
| C3 | A different statement salary asks first | `prd-gap/08` (Android, second statement) |
| C4 | "Add your spends by hand" for a statement that can't be read | `prd-gap/07` (Android, unreadable PDF) |
| C6 | P-Bills suggests adding EMIs | `prd-gap/10` (aged, stage `emis-answered`) |
| C7 | "Needs internet" on P-Setup, P-Balance, P-StmtUpload, P-PlanInputs | `prd-gap/03`, `j15-offline-save/` (Android) |
| D1 | The emergency-fund start card's target | `prd-gap/04`; its "Reach …" form in `prd-gap/15` (aged, stage `no-fund`) |
| D2 | Goal Achiever in the Achieved group | `prd-gap/05` |
| D3 | A deposit that raises the level | `prd-gap/09` (aged, stage `level-below`) |
| D4 | The chip on a provisional emergency-fund suggestion | `prd-gap/06` on P-GoalEdit, `prd-gap/15` on P-Goals' card |

## Built on 24 Dec: where each is checked

Draft 8 listed nine of these with no flow. All nine have one now.

| Conflict-log 107 | What | Flow |
|---|---|---|
| C1 | The offline banner on the four tabs | `j12-offline/02-offline-banner.yaml` (Android) |
| C4 | The money type opens by itself on the first Insights visit, once | `j06-money-type/`, `insights/07-reveal-once.yaml` (aged) |
| C5 | Insights → Past months → a closed month's read | `insights/06-past-months.yaml` (aged) |
| C6 | The A Grade badge at the close | `rewards/04-a-grade-badge.yaml` (aged) |
| C9 | The Investments chip on P-EntryList | `j04-investment/02-investments-chip.yaml` |
| C11 | "Did you add these card spends one by one?" | `j17-bills/02-card-bill.yaml` |
| F2 | "From your setup" and "From your quiz" | `j02-skip-path/`, `prd-gap/12-quiz-retake-prefill.yaml` |
| F4 | Share on P-LevelUp and on the monthly read | `j07-salary-day/`, `insights/08-monthly-read-share.yaml` (aged) |
| G1 | The premium box only once a cover is Yes | `prd-gap/13-premium-field.yaml` |
| K1 | Send code always on; the invalid-number message | `prd-gap/14-phone-invalid.yaml` |
| L3 | A closed month on P-Spends, read-only | `spends/02-past-cycle.yaml` (aged) |

**A past month's categories (B3)** merged after these flows were written: a closed month's bucket list uses that month's own category map. The unit and api tests cover it. A flow would need an account that changed a category's bucket after a close, which no stage makes today.

## Day four's merges: what a member can see, and its flow

Every branch that merged into batch-9 on 24 Dec was checked for a change to shipped code. The ones below change something a member can see. The rest change tests, docs, the admin console, or api rules with no screen.

| Lane | Branch | What changed | Flow |
|---|---|---|---|
| G | `ws3/outbox-combined` | Sync at once when the network is back; an app opened offline syncs by itself; edits and deletes of waiting entries | `j12-offline/03` to `05`, `j12-log-out-unsynced/02` |
| G | `ws3/outbox-combined` | A refused entry stays, says why, and can be fixed | `j04-refused-spend/` |
| G | `ws3/outbox-combined` | An entry changed on both sides | Why not: the docs give no words for it, and it needs a second phone. The api and app tests cover it |
| A | `ws3/a11y-keyboard` | Enter submits from a form's last box | `j04-note-enter/`. The phone and code boxes send a code, and each number has few |
| A | `ws3/a11y-errors-announced` | "Needs internet" on goals, bills, rewards and themes | `screen-states/01` to `03` |
| A | `ws3/a11y-largest-text` | Nothing cut off at 200% | `largest-text/` |
| A | `ws3/a11y-touch-targets` | Bigger touch areas | Why not: a flow taps the middle. `a11y.mjs` checks the size |
| A | `ws3/testids-day4` | New test IDs | Used on `ws9/e2e-testid-switch`; nothing to see |
| H | `ws6/referral-rules` | Which referrals are paid | `j09-referral/02-inviter-list.yaml` for the list. The device check needs two real phones |
| H | goal and cycle results | Tests only on 24 Dec | `j16-goals/`, `j16-goal-coins/`, `j07-monthly-read/`, `j07-fourth-read/` |
| S | `ws3/storage-clear-matrix` | Copies of a picked statement are deleted | Why not: no screen shows it. The app's tests cover it |
| S | `ws2/export-complete` | What's in the data export | Why not: the file has no screen. The api's tests cover it |
| F | `ws5/narration-edges`, `ws5/parser-bad-input` | More statements read; bad files refused | `j10-statement/`, `prd-gap/07`. No new words |
| Q | | Docs, checks and the admin console | Nothing in the app |

## Not covered yet, and what each would need

The fixtures lane M built are in the table above. A *stage* is a new entry in `e2e/fixtures/age-account.mjs`.

| What | Why not today | Fixture or account it needs |
|---|---|---|
| J13: Keep my account | Not built (M21) | None: number 3 after `j13-delete/`, with one more code. That is its fourth send in the run (J9, J14, J13), and the limit is 3 in 10 minutes and 5 a day |
| A5: the engine's error | No input makes it fail | None sensible: a build switch that breaks the engine would be test-only code in the app. Keep the unit test |
| J10 to Apply, C3 and C4 on iOS | The nightly can put the PDFs in the simulator's Files app, and the picker lists them, but a tap doesn't choose one (tried from Safari) | One iOS nightly on `ws9/e2e-ios-files`, to see whether PaisaRoll's own picker takes the tap |
| J15 step 6, B4, C7 on iOS | The iOS nightly can now stop the api, but the docs give no words for a phone that is online with a server it can't reach | The owner's words for that state (lane-E-2026-12-26.md, question 6) |
| Pushes (J4–J8, J14, J17, J18) | A push can't be tapped on either platform, and none is sent without Firebase and APNs accounts | Real devices and the store accounts. The links the pushes carry are covered (`links/`) |
| Voice (J19) | Simulators have no microphone | A real device |
| J11 D–G, J13 web, J9's store install | A second phone, a replayed token, the website, a store | Real devices; W-01 when it exists |

## Test IDs

testing.md §2.4 says flows select by `testID`. Before each flow is written, WS9 lists the IDs it needs and asks the screen's owner for any that are missing. The IDs the first four flows needed were added on `ws3/e2e-test-ids`: the auth buttons and consent ticks, the quiz's chip questions, and the suggested goal's buttons. `ChipGroup` now gives each chip `<testID>-<value>`. The next five flows' IDs were added on `ws8/e2e-test-ids`: category chips, goal tile, by-when and save, add money and take out, deposit save, the milestone sheet's OK, and each parsed voice item's category button (`item-<n>-category`, by position).

**Requests from this lane:** all three are answered (conflict-log 107, M21–M23): the Provisional chip is a button and a deposit opens P-LevelUp, both on batch 9; "Keep my account" (J13) is still to be built. The controls found by their words, with no testID yet, are listed by `node e2e/sweeps/flow-text-selectors.mjs`.

## What the backend needs (WS2)

- **Fixed OTP code for listed test numbers** (testing.md §6): built on `ws2/otp-test-numbers` (`OTP_TEST_NUMBERS`, `OTP_TEST_CODE`; refused outside test adapters). The local Compose stack lists four numbers.
- **A way to move the server's clock** for J7, J8 and J18 (salary day, a missed day): built on `ws2/test-clock`. `TEST_CLOCK_OFFSET_DAYS` (whole days, 0–366, **PROPOSED**) moves every time the api and the jobs read; refused unless test adapters, like the OTP numbers, so never in staging or prod. No route: a harness restarts the Compose `api` with a new value and runs the day's jobs (`docker compose run --rm api dist/jobs.js salary-credit`). The phone's clock isn't moved: the server already logs an entry on its own day when the phone's clock is more than 10 minutes off (offline-sync.md §9). The nightly's test-clock phase is that harness step (J8, 2026-12-18): after the main flows it restarts the api ahead, runs `salary-credit` and runs the flows tagged `clock` (J8, and J18's fresh start since 2026-12-18). The refresh token lasts 30 days and slides at each refresh (policy.ts, SH-BRD §4.4), so a jump of 30 days or more signs the phone out. Reach a salary day a month away in two steps, opening the app in between.
