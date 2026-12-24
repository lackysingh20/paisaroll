# Which day is it? Every place the api decides by a date

Lane H, 2026-12-26. Base `ws9/batch-9` at `45895b63`. The IST day turns at 18:30 UTC, so code that takes the UTC date is wrong from 00:00 to 05:30 IST. **No place in `apps/api/src` decides by the UTC date.** Every one goes through one of the helpers below, or does the same sum itself (the hour in `insights/facts.ts`).

How it was checked: a search of `apps/api/src`, `packages/engine/src`, `packages/db` and its migrations for every way to turn an instant into a day, month or hour (`toISOString`, `getUTC…`, `getDate`, `Date.UTC`, `::date`, `date_trunc`, `current_date`, `now()`), then a reading of each match. Then each helper was changed to use the UTC day, to see that tests fail: `istToday` against the whole integration run, the others against the 30 files with a time near midnight. That proves the helpers, not every caller: a caller that stopped using its helper is caught only where it has its own test near midnight.

| Helper | What it gives | Tests that fail when it uses UTC |
|---|---|---|
| `istToday` (`tracker/dates.ts`) | Today's date | 50 in 16 files (the whole integration run) |
| `istDateOf` (`tracker/dates.ts`) | The date of a stored instant | 5 in 4 files |
| `istMidnight` (`tracker/dates.ts`) | The instant a date starts | 11 in 3 files |
| `istDayStart`, `istDate` (`core/clock.ts`) | The same, for auth, limits, pushes and privacy | 51 in 16 files |

## What is decided by a date

| Area | Decision | Helper |
|---|---|---|
| Tracker, plan, categories | The current cycle, days to salary, the balance's age, when a salary change starts | `istToday`, `istDateOf` |
| Entries and sync | Future dates, the 7-day late window, the day a synced entry counts for the streak, the first sync's start | `istToday`, `istDateOf` |
| Streaks and freezes | Today, the days to close, whether a freeze was bought before the day ended | `istToday`, `istMidnight` |
| Coins | The day and month of an award (daily and monthly limits), expiry, coins expiring soon, live tasks | `istToday` |
| Goals | Created on, the 30-day and 7-day reward checks, the goal's date, deposit dates | `istToday`, `istDateOf` |
| Bills | The first due date, the date paid or skipped, what is due | `istToday`, `istDateOf` |
| Salary credit, cycle close | Who has a salary date today, which salary applies, late entries | `istToday`, `istDateOf` |
| Insights and check-ins | Today's insight, days so far, the hour of a spend, Sunday 7 pm | `istToday`, `istMidnight`, `istHour` |
| Statements | 5 attempts a day, this cycle's spends, late dates | `ist-day` limit, `istToday` |
| Referrals | 5 rewards a calendar month, the expected review date | `istToday`, `istDate` |
| Pushes | Quiet hours, 2 a day, reminder slots, the day a reminder is for, dates in the text | `istDayStart`, `istToday`, `istDate` |
| Sign-in | Codes a day for a number and a device | `istDayStart` |
| Privacy | The day an account is erased | `istDayStart` |
| Admin | Coin balance and adjustments, the referral queue's month, the audit file's name | `istToday`, `istDate` |
| Funnel | Today or yesterday only | `istDate` |

## Not a date

These count elapsed time, so no day is involved: session, code and lock lifetimes, the other rate-limit windows (all an hour or less), the 48-hour entry rule, the 72-hour export and its 7-day download, and retention periods. Instants in responses are UTC with a `Z`; the app turns them into IST. The admin lists' `from` and `to` are instants chosen by the console.

