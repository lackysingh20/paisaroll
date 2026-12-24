# PRD rule map for the api

Lane H, 2026-12-24. Base `ws9/batch-9` at `2d33a26e`. Every rule `docs/product/prd-v1.md` states for 14 api modules, with the test that proves it or **no test**. It drives lane H's tasks 2–8. The topic files next to this one (Lane R, 2026-12-23) go deeper on other sources (engine-spec, consents.md, notifications.md); this map follows the PRD only.

Tests are in `apps/api/test/integration/domain/` unless a path is given: `unit/` and `integration/` are under `apps/api/test/`, `engine/` is `packages/engine/test/`. The words after a file name are part of the test's title.

Updated on day five. The rows name tests on branches that merge with or before this one: `ws6/coins-rules`, `ws6/goal-states`, `ws6/cycle-close-correct`, `ws6/insight-rules`, `ws2/no-score-responses`, `ws6/bill-dates`, `ws2/statement-lifecycle`, `ws2/webhook-rules` and `ws2/admin-business-rules`.

Proof: **api** = proved through the api or its job; **engine** = the pure rule is proved in `packages/engine`, but no test shows the api applies it; **no test** = nothing proves it; **differs** = the code does something else, or the rule can't happen as written. Rules only a screen can keep (wording, sheets, art) are left out.

## Coins (PRD §9.2, §9.3, §9.9, §13.6)

| # | Rule | Proof | Test |
|---|---|---|---|
| C1 | The balance is always computed from the ledger (`earn`, `spend`, `expire`, `reverse`) | api | coins-rules.test.ts "after every kind of row"; engine/coins.test.ts "balance is the ledger sum" |
| C2 | Coins expire 12 months after earning, oldest first | engine; api for the job | engine/coins.test.ts "spending takes the oldest coins first", "expiry removes what is left"; pushes.test.ts "N17 30 days before coins expire" |
| C3 | Nightly expiry job, once per lot | api | pushes.test.ts "expires what is left of a lot on its date, once"; job-failures.test.ts "coin-expiry still expires the others’ coins" |
| C4 | Next expiry is shown with its date | api | rewards.test.ts "the next expiry and up to 4 live tasks" |
| C5 | No cash value; never shown as rupees; never bought, paid out or linked to loans | api | unit/coins-no-cash.conformance.test.ts for the documents; coins-rules.test.ts "no response about coins carries an amount"; integration/webhook-rules.test.ts "no event of any type for any product changes anything a member has" |
| C6 | Tracker setup 50, once | api | tracker.test.ts "+50 coins once" |
| C7 | First goal 25, once | api | goals.test.ts "the first goal earns +25 once" |
| C8 | Milestones 25 each at 25/50/75%, target ₹2,000 or more | api | goals.test.ts "coins only for a ₹2,000+ target" |
| C9 | Goal achieved 250, at most one a month | api | goals.test.ts "pays the goal reward only when every check holds"; coins-rules.test.ts "one goal reward a calendar month" |
| C10 | 7-day streak 20, every completed 7 days | api | streaks.test.ts "pays the weekly coins once on every 7th streak day" |
| C11 | "No spend today" 5, once a day, 8 a month | api | streaks.test.ts "pays 5 coins once"; coins-rules.test.ts "pays 8 times a calendar month" |
| C12 | Lifestyle within plan 50, at cycle close | api | cycle-close.test.ts "closes once", "no lifestyle_within_plan when Lifestyle went over plan"; cycle-close-numbers.test.ts "10 spends within the lifestyle plan earn the 50" |
| C13 | Balance never outdated 20, at cycle close | api | cycle-close.test.ts "no balance_fresh when the balance went stale" |
| C14 | Weekly check-in 10, once a week | api | checkins.test.ts "Done pays 10 coins once" |
| C15 | Referral 100, 5 a month | api | referrals.test.ts "RF-1", "RF-3" |
| C16 | At most 200 habit coins a day; the last grant is partial (AC 5) | api | coins-rules.test.ts "the 20-coin streak reward pays 10"; engine/coins.test.ts "habit coins stop at 200 a day" |
| C17 | One-time, goal and referral coins are outside the daily cap | api | coins-rules.test.ts "goal coins still pay in full"; engine/coins.test.ts "one-off rewards are not capped" |
| C18 | A retry never awards twice (unique award keys) | api | bills, goals, streaks and referral tests above; integration/concurrency.test.ts |
| C19 | A freeze costs 50, themes 50 and 100; not enough coins is refused | api | rewards.test.ts "costs 50 coins, holds at most 2", "buys once with coins" |
| C20 | History: newest first, only the caller's | api | rewards.test.ts "lists the history newest first" |
| C21 | Referral coins held for review are listed as pending, never in the balance | api | pending-coins.test.ts "lists each held referral with 100 coins"; insights-data.test.ts "never in the balance" |
| C22 | A reversal takes only unspent coins; the balance never goes below zero (§7.6 r6, AC 6) | api | goals.test.ts "deleting takes back only the unspent goal coins"; coins-rules.test.ts "AC 6" |
| C23 | A staff adjustment needs a reason and an amount; a removal never goes below zero | api | integration/admin-coins.test.ts; integration/admin-coins-bounds.test.ts |
| C24 | §13.6 writes a staff removal as a `reverse` row | differs | The code writes `spend` with the reason `support_adjustment` (owner, 2026-12-15, WS-10 R-5). The PRD text is older |

## Streaks and freezes (PRD §6.18 r10, §9.5, journeys J18)

| # | Rule | Proof | Test |
|---|---|---|---|
| S1 | A day counts with an entry or a "No spend today" mark | api | streaks.test.ts "counts today once it's logged", "counts as the day, pays 5 coins once" |
| S2 | A bill marked paid counts (CL 107 J4) | api | streaks.test.ts "marking a bill paid logs the day" |
| S3 | The day is the IST date the entry was saved | api | streaks.test.ts "S-11" (18:29:59 and 18:30:00 UTC) |
| S4 | An entry arriving more than 48 hours after saving counts on the day received (AC 4) | api | streak-rules.test.ts "arriving exactly 48 hours after it was saved", "one millisecond later" |
| S5 | Backdating never repairs a streak | api | streaks.test.ts "a backdated entry never repairs a missed day" |
| S6 | A freeze costs 50 coins; at most 2 held (AC 3) | api | rewards.test.ts "costs 50 coins, holds at most 2" |
| S7 | A held freeze is used by itself on a missed day (AC 1) | api | coins-job.test.ts "uses a held freeze for a missed day" |
| S8 | Two missed days use two freezes; a third breaks the streak | api | streak-rules.test.ts "each missed day uses one freeze" |
| S9 | No repair after a break: a freeze bought later doesn't bring the streak back | api | streak-rules.test.ts "a freeze bought after the break" |
| S10 | A frozen day keeps the streak but doesn't add a day | api | streaks.test.ts "S-10"; coins-job.test.ts "uses a held freeze for a missed day" |
| S11 | Held freezes don't expire | api | streak-rules.test.ts "a held freeze does not expire" |
| S12 | A late entry for the frozen day within 48 hours gives the freeze back | api | streaks.test.ts "S-10" |
| S13 | A returned freeze never takes a member past 2 held | api for what is shown | streak-rules.test.ts "shows at most 2 freezes". The database can hold a third (owner, 2026-12-24: leave it) |
| S14 | A broken streak goes to 0 with no push (AC 2) | api | streaks.test.ts "S-9"; pushes.test.ts "N13 at 9 am when a held freeze covered yesterday" (a second member whose streak broke gets nothing) |
| S15 | Freezes are never sold for money | api (contract) | unit/coins-no-cash.conformance.test.ts "no route sells coins, freezes or themes" |
| S16 | The best streak is kept after a break | api | streaks.test.ts "S-9" |
| S17 | Statement imports and salary credits don't count as logging | api | streak-rules.test.ts "statement spends and the salary credit do not" |
| S18 | The day turns at midnight in India whatever zone the phone is set to; flying out and back keeps the streak | api | streak-days.test.ts "a phone in another time zone" |
| S19 | A phone clock more than 10 minutes out: the save counts on the day received | api | streak-days.test.ts "a phone whose clock is wrong" |
| S20 | "No spend today" tapped offline counts if it arrives within 48 hours, and is refused after | api | streak-days.test.ts "tapped offline" |

## Goals (PRD §7.4–7.7)

| # | Rule | Proof | Test |
|---|---|---|---|
| G1 | The emergency fund is created only when accepted; opens at the quiz answer, which isn't a deposit | api | goals.test.ts "starts from the quiz answer" |
| G2 | Its target steps 1×, 3×, 6× salary | api | goals.test.ts "steps the target up when reached"; goal-states.test.ts "steps 1×, 3×, 6× and is achieved only at the last" |
| G3 | Emergency fund + 5 custom goals (AC 2) | api | goals.test.ts "allows 5 custom goals at a time" |
| G4 | Target ₹500–₹50,00,000; name 2–30 characters | api | limits-badge-theme.test.ts "goal limits" |
| G5 | Monthly = (target − saved) ÷ months left; daily = ÷ 30 (AC 1) | api | goals.test.ts "works out the monthly and daily amounts" |
| G6 | By when: 3, 6 or 12 months | differs | The api takes any date from today (goals.test.ts "refuses a custom goal dated before today"); the app offers the three choices |
| G7 | Deposits this cycle, or the one just closed for 7 days | api | goals.test.ts "taken until salary day + 6" |
| G8 | Take out at most what is saved | api | goals.test.ts "takes out only what is saved" |
| G9 | Milestones 25/50/75/100%, first crossing only | api | goals.test.ts "crosses milestones once" |
| G10 | Goal reward: 30 days old, ₹2,000+, 4 deposits, balance updated in 7 days (AC 4) | api; engine for each check | goals.test.ts "pays the goal reward only when every check holds"; engine/goals.test.ts "each check fails on its own" |
| G11 | A goal deleted within 30 days of a reward loses the unspent coins (AC 6) | api | goals.test.ts "deleting takes back only the unspent goal coins"; coins-rules.test.ts "AC 6" and the days around 30 |
| G12 | A target lowered within 30 days of a reward loses the unspent coins | api for milestones | goals.test.ts "lowering the target takes back recent unspent goal coins" |
| G13 | AC 5: a target lowered after the 250 takes the 250 back | differs | An achieved goal can't be edited (409 `goal_not_active`), so this can't happen |
| G14 | A deposit leaves the spending balance; a take-out returns to it (AC 8) | no test | `tracker.test.ts` doesn't cover it; Lane R found the balance ignores deposits (goals.md question 1) |
| G15 | An emergency-fund deposit or take-out re-runs the assessment (AC 7) | api | goals.test.ts "re-runs the assessment on a deposit", "can lower the level" |
| G16 | A milestone reached in the background sends N15; a deposit synced within 5 minutes doesn't | api | background-deposits.test.ts; background-pushes.test.ts |
| G17 | What each action does to an active, achieved or deleted goal | api | goal-states.test.ts "a goal that is …", every state against every action. There is no paused state |

## Bills (PRD §6.16–6.19)

| # | Rule | Proof | Test |
|---|---|---|---|
| B1 | Unpaid first, by due date; paid ones in "Paid this cycle" | api | bills.test.ts "lists unpaid first by due date" |
| B2 | Mark paid makes a spend in the bill's category, once | api | bills.test.ts "marks paid as a spend in the bill’s category" |
| B3 | A card bill already added spend by spend makes no spend (AC 10) | api | bills.test.ts "keeps the balance (AC 10)" |
| B4 | Skip this month; a missed date stays until the next (PQ-29) | api | bills.test.ts "skips this month" |
| B5 | Can be paid early | api | bills.test.ts "marks paid as a spend"; unit/bill-occurrences.test.ts |
| B6 | Due day 31 is the last day of a short month | api | unit/bill-occurrences.test.ts; unit/bill-dates.test.ts (24 months, one a leap February) |
| B7 | Name 2–30 characters, ₹1–₹10,00,000, due day 1–31 | api | limits-badge-theme.test.ts "bill limits" |
| B8 | Defaults: repeats, reminds, category Bills | api | bills.test.ts "adds a bill with the defaults" |
| B9 | Unpaid bills before salary come off "left until salary" (§6.18 r6) | api | bills.test.ts "takes unpaid bills due before the salary day" |
| B10 | N07 two days before and N08 on the day, 10:00, unless paid (AC 8) | api | bill-reminders.test.ts "N07 two days before", "N08 on the day" |
| B11 | Two bills on one day: one push each | api | bill-reminders.test.ts "two bills due the same day" |
| B12 | A bill's dates are IST dates: added, paid or skipped around midnight | api | bill-dates.test.ts |

## Referrals (PRD §9.8, §13.7)

| # | Rule | Proof | Test |
|---|---|---|---|
| R1 | Paid 100 coins only when the friend's phone and device are new, the device passes, and setup is finished | api | referrals.test.ts "RF-1" |
| R2 | A device used by another account: Not eligible at once (AC 7) | api | referrals.test.ts "RF-2", "the inviter's own device counts as seen" |
| R3 | The same, when the friend changed phones before finishing setup | api | referral-rules.test.ts "a sign-up on the inviter's phone" |
| R4 | A number seen before: Not eligible at once | api for erased accounts | referrals.test.ts "erased in the last 12 months". A number given up through P-PhoneChange leaves no trace: **question** |
| R5 | A failed or missing attestation is held for support | api | referrals.test.ts "held for review" |
| R6 | Approve pays, reject doesn't, decided once | api | referrals.test.ts "A-07: approve pays" |
| R7 | At most 5 paid a calendar month; the 6th is Not eligible, never paid later, counts for Squad Builder (AC 8) | api | referrals.test.ts "RF-3" |
| R8 | Never paid twice for one friend | api | referral-rules.test.ts "running the check again after setup", "two approvals of a held referral at once" |
| R9 | Never paid for inviting yourself | api | referrals.test.ts "the inviter's own device"; referral-rules.test.ts "signing in again on the same number" |
| R10 | The friend gets no reward | api | referrals.test.ts "RF-1" |
| R11 | Counts only: Joined, Finishing setup, Rewarded, Not eligible; no names | api | referrals.test.ts "RF-1", "shows each user only their own invites" |
| R12 | A held referral is released or expires as documented | differs | Released by A-07 (R6). No expiry is documented; `REFERRAL_POLICY.reviewDays` is only the expected date: **question** |

## Notifications (PRD §9.10, §10.4, §12.5, §14.1 r4)

| # | Rule | Proof | Test |
|---|---|---|---|
| N1 | Nothing from 10 pm to 8 am | api | unit/notification-rules.test.ts "starts at 22:00 and ends at 08:00"; notifications-dispatch.test.ts "holds a push due at 23:59" |
| N2 | At most 2 reminders a day; bill reminders don't count | api | notifications-dispatch.test.ts "drops or defers a third class-N push"; unit/notification-rules.test.ts "never counts class T" |
| N3 | No reminder without the `reminders` consent; it stops when withdrawn | api | notifications-dispatch.test.ts "a withdrawn reminders consent stops class N" |
| N4 | A switch per group | api for daily and by rule | unit/notification-rules.test.ts "follows the user's switches"; notifications-dispatch.test.ts "switched-off kinds" |
| N5 | Security and privacy messages can't be switched off | api | notifications-dispatch.test.ts "class T still goes out with every switch off" |
| N6 | Daily reminder: 9:00 pm by default, 8:00 am–9:45 pm in 15-minute steps (AC 6) | api | notification-prefs.test.ts |
| N7 | No balance, salary or amount in a push | api | unit/notifications.conformance.test.ts; bill-reminders.test.ts "refuses a push whose bill name carries a rupee amount" |
| N8 | Salary day and the monthly read are one push | api | pushes.test.ts "one push at 9 am, merged" |
| N9 | A freeze used on a missed day sends N13 (AC 1) | api | pushes.test.ts "N13 at 9 am when a held freeze covered yesterday" |
| N10 | N17 30 days before coins expire (AC 6) | api | pushes.test.ts "N17 30 days before coins expire" |
| N11 | In the app first: a moment seen in the app isn't pushed | api for goal deposits | background-pushes.test.ts "an in-app deposit plans neither"; other kinds are Lane R's open question |
| N12 | N18 and N19 for referrals | api | referral-pushes.test.ts |

## Insights (PRD §8.2–8.6, §8.8, §8.11)

| # | Rule | Proof | Test |
|---|---|---|---|
| I1 | No tiles under 10 spends (AC 1) | api | insights-summary.test.ts "tilesLocked is true under 10 spends" |
| I2 | The Roll covers Lifestyle above plan; what's left is shown (AC 2) | api | plan.test.ts "draws the Roll only for lifestyle spend above plan" |
| I3 | A closed cycle keeps its money type (AC 3) | api | insights.test.ts "returns the stored type" |
| I4 | The first grade comes on the 4th salary day (AC 4) | api | insights.test.ts "GR-1", "GR-1a" |
| I5 | Moving a category changes this cycle, not a closed one (AC 6) | api | categories.test.ts "applies them from the current cycle"; cycle-map.test.ts; cycle-close-numbers.test.ts "moving a category afterwards changes none of it" |
| I6 | Vs usual only after 3 full cycles | api | insights-data.test.ts "null until 3 full cycles" |
| I7 | Day map: ₹300 and ₹800 bands without a plan; a day not logged isn't a no-spend day | api | insights.test.ts "DM-1 with no plan" |
| I8 | Money type unlocks at 10 spends and 15 days; the last 6 kept | api | insights.test.ts "unlocks at 10 spends and 15 days", "lists the last 6 closed types" |
| I9 | Grade bands and overall | engine | engine/grade.test.ts |
| I10 | Home: one a day, never yesterday's, 7-day rest | api | insights-summary.test.ts "early pool: one a day"; unit/insight-rules.test.ts "never yesterday’s, rested for 7 days" |
| I11 | Tiles: the top 2, never the same two cycles running | api | insights-summary.test.ts "tiles from 10 spends"; unit/insight-rules.test.ts "two at most" |
| I12 | Each insight appears only when its condition holds (§8.11 r1–2) | api | unit/insight-rules.test.ts "each insight appears only under its condition"; insight-early-pool.test.ts. Merchant group and subscriptions never appear: entries hold no merchant names |
| I13 | Saving news first; no comparison with other people (§8.11 r4) | api | unit/insight-rules.test.ts "saving news comes first", "carries only the member’s own numbers". The words are the app's: `e2e/sweeps/copy-words.mjs` |

## Cycle close and the monthly read (PRD §4.10 r7, §6.18 r1–4, §8.9)

| # | Rule | Proof | Test |
|---|---|---|---|
| Y1 | A salary day of 29–31 falls on a short month's last day | api | cycle-close.test.ts "29–31 fall on the last day of a short month" |
| Y2 | Salary is added only with a spend or a mark in the last 5 days (§6.19 AC 4) | api | cycle-close.test.ts "credits once on salary day", "skips the credit"; tracker.test.ts "counts a "No spend today" tap" |
| Y3 | The read is made once, at close, with what the cycle closed with | api | cycle-close.test.ts "closes once"; cycle-close-numbers.test.ts "closes at 00:00 IST, not a millisecond before, and never twice" |
| Y4 | Entries dated in the closed cycle are taken for 7 days, then refused | api | sync.test.ts "takes the cycle that just closed for 7 days" |
| Y5 | A late entry changes the numbers and adds the note; the type and grade stay | api | late-entries.test.ts |
| Y6 | The identity is worked out again at close | api | cycle-close.test.ts "closes once"; cycle-close-numbers.test.ts "stores the numbers the month closed with" |
| Y7 | A card shows only with enough data | api | cycle-close.test.ts "your month so far" |

## Plan (PRD §4.6, §4.10)

| # | Rule | Proof | Test |
|---|---|---|---|
| P1 | The allocation rules | engine; api for the parity profile | engine/allocation.test.ts; plan.test.ts "the parity plan" |
| P2 | No plan without the quiz | api | plan.test.ts "needs the quiz, then tracker setup" |
| P3 | A salary change moves the identity now and the plan from the next salary day | api | assessment.test.ts "a salary change updates the identity now" |
| P4 | "Not sure" makes the plan provisional, never zero | api | assessment.test.ts "keeps "Not sure" as unknown" |
| P5 | Every month's plan is kept | api | plan.test.ts "pages through earlier cycles" |
| P6 | The score never leaves the server | api | no-score.test.ts; unit/no-score-responses.test.ts; test/support/no-score.ts, on every response of the integration run |
| P7 | The most restrictive cap wins, on the unrounded score | engine | engine/assessment.test.ts |
| P8 | Under 18: refused, nothing stored, deletion asked for | api | assessment.test.ts "refuses under 18" |

## Themes (PRD §9.4)

| # | Rule | Proof | Test |
|---|---|---|---|
| T1 | Classic is free and owned; the others cost 50 and 100 | api | rewards.test.ts "starts with Classic" |
| T2 | Bought once, kept forever; only an owned theme can be used | api | rewards.test.ts "buys once with coins" |
| T3 | The chosen theme styles the monthly read | api | limits-badge-theme.test.ts "the chosen theme styles the monthly read" |

## Badges (PRD §9.7)

| # | Rule | Proof | Test |
|---|---|---|---|
| D1 | Goal Achiever: the first goal at 100% | api | goals.test.ts "but still gives the badge" |
| D2 | 7-Day Streak | api | rewards.test.ts "7-Day Streak comes with the first 7 logged days" |
| D3 | No-Spend Hero: 8 marks in one cycle | api | rewards.test.ts "No-Spend Hero needs 8 marks" |
| D4 | ₹10K Saver: ₹10,000 of net deposits | api | limits-badge-theme.test.ts "₹10K Saver" |
| D5 | A Grade: an overall A | api | a-grade.test.ts |
| D6 | Squad Builder: 3 friends qualified | api | referrals.test.ts "Squad Builder at 3" |

## Weekly check-in (PRD §9.6)

| # | Rule | Proof | Test |
|---|---|---|---|
| K1 | The first at a 7-day streak, then Sundays at 7 pm, until the next | api | checkins.test.ts "none before a 7-day streak", "Sundays at 7 pm only" |
| K2 | Cards only with data; the week's 7 days | api | checkins.test.ts "carries the week day by day", "a later week" |
| K3 | Done pays 10 coins once a week | api | checkins.test.ts "Done pays 10 coins once" |
| K4 | A check-in can be opened and finished until the next Sunday 7 pm, and not after | api | streak-days.test.ts "stays to the last moment" |
| K5 | After the first, one comes every Sunday even if the streak breaks | api | streak-days.test.ts "keeps coming each Sunday" |

## Statements (PRD §6.13–6.15)

| # | Rule | Proof | Test |
|---|---|---|---|
| M1 | The tick is needed on every upload (AC 7) | api | statements.test.ts "needs the statement tick" |
| M2 | PDF only, 10 MB at most; refused files don't count | api | statements.test.ts "refuses a file over 10 MB", "refuses a file that isn't a PDF" |
| M3 | 5 parse attempts an IST day, failures included | api | statements.test.ts "allows 5 parse attempts a day" |
| M4 | The file is never kept; only the summary and applied items | api | statements.test.ts "keeps only the summary and the grant", "records when the file left memory"; statement-lifecycle.test.ts "no table and no log holds the file" |
| M5 | A different salary is off by default, and a salary change when ticked (AC 6) | api | statements.test.ts "a different salary is a salary change", "keeps the saved salary" |
| M6 | With no tracker, Apply sets one up | api | statements.test.ts "sets up the tracker from the statement" |
| M7 | Likely duplicates are marked | api | statements.test.ts "marking the ones already added" |
| M8 | Delete data from this statement removes its bills and spends | api | statements.test.ts "removes its bills and spends"; statement-lifecycle.test.ts "every state against apply and delete" |
| M9 | Statements are trimmed to the latest 6 months; under 3 is refused | parser | `apps/statement-parser`; the api passes the error on: "passes the parser's errors on" |
| M10 | Apply is all or nothing, and once | api | statement-lifecycle.test.ts "an apply refused", "a second tap at the same moment" |

## A whole year (PRD §6.18, §7.6, §8.9, §9.4–9.9)

| # | Rule | Proof | Test |
|---|---|---|---|
| Y1 | 13 months of one member through the api and the nightly jobs: every monthly read, plan, coin row, level and streak equals figures worked out from the PRD, with no shared code | api | domain/year-in-the-life.test.ts |
| Y2 | Money saved to the emergency fund during a cycle changes the plan from the next one (engine-spec §5.2) | api | domain/plan-fund.test.ts |

## Privacy (PRD §10.3, §10.5–10.7)

| # | Rule | Proof | Test |
|---|---|---|---|
| V1 | Consents are listed with type, version, date and status | api | integration/account.test.ts "lists the current state of each consent" |
| V2 | `terms_privacy` can't be withdrawn in place; it leads to deletion (AC 2) | api | integration/account.test.ts "refuses changes that belong elsewhere" |
| V3 | A withdrawal is a new row (AC 1) | api | integration/account.test.ts "each change a new ledger row"; integration/consents-append-only.test.ts |
| V4 | An export needs a fresh code; one at a time; ready in 72 hours; 7 days to download (AC 3) | api | integration/privacy-export.test.ts |
| V5 | The file has the consent history, the inputs, identity and plan, and no score | api | integration/privacy-export.test.ts "holds the account data and consent history"; privacy-hooks.test.ts "never includes the internal score" |
| V6 | The file is complete | api | integration/privacy-export.test.ts "covers every user-linked table"; unit/export-complete.test.ts |
| V7 | Deletion: signed out at once, N05, erased on day 30; the number is free only then (AC 4) | api | integration/privacy-deletion.test.ts; integration/privacy-erasure.test.ts |
| V8 | Keep my account cancels it | api | integration/privacy-deletion.test.ts "cancels a waiting deletion" |
| V9 | Everything is erased, or kept for its period | api | integration/privacy-erasure.test.ts "covers every table that links to users"; integration/erasure-complete.test.ts |
| V10 | The new number gets the code, and can't belong to another account | api | integration/account.test.ts "changes the number with a fresh code", "refuses a number that belongs to another account" |
| V11 | Name 2–50 letters and spaces; email checked | api | integration/account.test.ts "rejects names outside 2–50 letters" |

## Money stays exact (engine-spec §1.3)

| # | Rule | Proof | Test |
|---|---|---|---|
| X1 | Every division, rounding and fractional factor in the api is listed with how it rounds; a new one fails | api | unit/paise-exact.test.ts "no division or rounding that is not explained" |
| X2 | A sum of money keeps its full size when it is read from the database | api | unit/paise-exact.test.ts "never squeezes an amount"; domain/largest-amounts.test.ts |
| X3 | Shares, changes and goal targets equal exact whole-number arithmetic up to ₹10 crore | engine | unit/paise-exact.test.ts "the engine at the largest amounts" |
| X4 | With every amount at the contract's maximum, each route that shows money answers with the exact paise, before and after the close | api | domain/largest-amounts.test.ts |

## What has no test

| Area | Rules |
|---|---|
| Goals | G14 (the balance ignores goal deposits): a question for the owner |
| Notifications | N11 for moments other than goal deposits: Lane R's open question |

## Where the code and the PRD differ

C24, G6, G13, G14 and R12. Each is a question for the owner in lane H's status file, or already one in Lane R's files.
