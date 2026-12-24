# Numbers the app shows: rupees, coins and days

Day six, 2026-12-27 (lane A). Every screen of `apps/mobile/src/features/testing/every-screen.tsx` was opened with the test account and its words read for ₹ amounts, coins and days; the code was then searched for amounts made any other way. Nothing was run on a phone.

## Result

- **Rupees: every amount uses the shared formatter.** It is `formatInr` in `packages/engine/src/money.ts`, called directly, through `AmountText`, or through a feature's `labels.ts`. Chart bars use `formatInrCompact`, and spoken amounts `amountToWords`. No `toLocaleString` and no `Intl` anywhere ([copy-style §8](../../product/copy-style.md)).
- **Days and months: no shared formatter, and none needed.** They are whole numbers in translated lines, each with a singular and a plural where both can happen.
- **Coins: no shared formatter exists.** The number is printed as it is, so a balance of 1,250 shows as "1250 coins". Copy-style §8 says "{n} coins" and nothing about commas, so nothing was changed. This is question B8 in the [day-six status](../../plans/status/lane-A-2026-12-27.md).
- Fixes: none needed under today's rules.

## Screen by screen

"Shared" means the engine's formatter. A ₹ alone before a box is the field's prefix, not an amount.

| Screen | Rupees | Coins | Days and months |
|---|---|---|---|
| P-Quiz1, P-Quiz3 | Prefix only | — | — |
| P-Quiz2 | "₹28,500 of ₹50,000 spent · ₹21,500 left": shared | — | — |
| P-Quiz4 | The full emergency fund: shared | — | Months of salary |
| P-Quiz5 | Prefix only | — | — |
| P-Reveal, P-HowCalc | Plan bars, next steps, milestone: shared | — | "about 7 months", "about a month" |
| P-Plan | Plan bars, Roll used and left: shared | — | — |
| P-PlanInputs | Salary and spends: shared | — | — |
| P-Level | Milestone and next steps: shared | — | "about 7 months" |
| P-Home, P-FirstSpend | Money card, bills, milestone, insight: shared | Balance, "+70 pending", what changed: plain number | Streak, "22 days to salary" |
| P-Setup | Prefix only | — | Fixed text |
| P-Spends | Money card, goal, bills, entries: shared | — | "22 days to salary" |
| P-Entry | Prefix; "Saved ₹250": shared | — | — |
| P-VoiceText | Each item, the balance after: shared | — | — |
| P-Balance | Prefix only | — | — |
| P-EntryList | Totals and entries: shared | — | — |
| P-StmtPattern | Averages, bars, salary, bills: shared | — | Day of the month |
| P-StmtReview | Salary, bills, balance: shared | — | Day of the month |
| P-Bills | Amounts: shared | — | "Due in 3 days" |
| P-BillEdit | Prefix only | — | — |
| P-Goals, P-GoalDetail | Saved, target, pace, deposits: shared | Milestone sheet: plain number | "about 4 months" |
| P-GoalEdit | Monthly and daily amounts: shared | — | "6 months" |
| P-Deposit | Chips and the toast: shared | — | — |
| P-Insights | Totals, buckets, Roll, tiles: shared | — | "about 4.0 days of your salary": one decimal, as PRD §8.11 asks |
| P-Bucket | Totals: shared; bars: shared, short form | — | "Last 3 months" |
| P-DayMap | Facts and weekday bars: shared | — | No-spend days |
| P-MoneyType | — | — | Fixed text; months in a row |
| P-Grade | Category amounts: shared | — | Salary days left |
| P-MonthlyRead | Cards: shared | — | Days logged |
| P-CheckIn | Bills to come: shared | "+20 coins" toast: plain number | Days logged, streak, days to salary |
| P-Rewards | Fixed text (₹10K Saver) | Balance, pending, expiry, prices: plain number | Streak, days left |
| P-CoinHistory | — | Each row: plain number | — |
| P-Themes, P-FreezeSheet, P-StreakSheet | — | Prices, "You need 50 coins": plain number | Fixed text |
| P-BadgeSheet | Fixed text | — | — |
| P-Referral | — | Reward: plain number | — |
| P-Consent, P-Delete | — | — | Fixed text: 30 days |
| P-EMI | Amounts and results: shared | — | Years and months |

Every other screen shows none of the three.
