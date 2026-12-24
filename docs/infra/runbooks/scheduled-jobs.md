# Runbook: each scheduled job

What each of the nine jobs does, how to tell it failed, how to run it again safely, and what a member notices if it is late. The commands are in [re-run a scheduled job](rerun-scheduled-job.md); come here for the job itself.

> Written from the code on 2026-12-27 (`apps/api/src/jobs/` and the modules it calls). Nothing here has run on Google Cloud yet.

## 1. At a glance

Times are IST, from `scheduled_jobs` in `infra/terraform/envs/*/main.tf`.

| Job | When | A missed run |
|---|---|---|
| [`salary-credit`](#31-salary-credit) | 00:05 daily | **Must run the same day.** `cycle-close` also does its work |
| [`cycle-close`](#32-cycle-close) | 00:10 daily | **Must run the same day.** The month is never closed otherwise |
| [`coins`](#33-coins) | 01:00 daily | Streaks and coins catch up by themselves; one push is lost |
| [`coin-expiry`](#34-coin-expiry) | 02:00 daily | Catches up by itself |
| [`bill-reminders`](#35-bill-reminders) | 10:00 daily | **Must run the same day, before 22:00.** That day's reminders are lost otherwise |
| [`nudges`](#36-nudges) | Every 15 minutes | That slot's reminders are lost |
| [`notifications-dispatch`](#37-notifications-dispatch) | Every 5 minutes | Catches up by itself; late messages go out late |
| [`weekly-checkin`](#38-weekly-checkin) | Sunday 19:00 | **Must run the same Sunday.** There is no check-in that week otherwise |
| [`privacy-requests`](#39-privacy-requests) | Every hour | Catches up by itself |

If several daily jobs were missed, run them in the order of the table, on the same IST day. "The same day" ends at midnight IST: every job works out "today" from the clock when it starts, and none takes a date.

## 2. The same for every job

- **It failed** when its Cloud Run execution failed (exit code 1). The log has `job_failed` when the whole job stopped, or `job_user_failed` with a `user_id` for each member it couldn't do. The others are still done.
- **It finished** when the log has its `…_run` line, named in each section. A `failed` or `pushes_failed` count above 0 in that line means some members were left out.
- **It never started** when there is no execution at that time. Look at Cloud Scheduler first: it tries 3 more times to start a job.
- **It retries once by itself.** Cloud Run runs a failed job again straight away, so a failed execution means that both tries failed. One run may take at most 30 minutes.
- **Running it twice is safe.** Every award, entry, message and erasure has a key or a status that stops a second one. Tests run the jobs again and check that nothing changes.
- **Nobody is told, except for `privacy-requests`.** The other eight have no alert today, so a missed `cycle-close` is found only by looking. An alert for a daily job with no success by 06:00 is proposed in [observability §3.1](../../engineering/observability.md) and isn't built.

## 3. The jobs

### 3.1 `salary-credit`

- **What it does:** for members whose salary date is today, writes the salary entry. If they logged nothing in the 5 days before, it marks the balance out of date instead.
- **It finished:** `salary_credit_run`, with `credited`, `skipped`, `not_due`.
- **Run it again:** any time the same day. If `cycle-close` has run since, there is no need: it does this step first for each member.
- **If it's late, a member sees:** no Salary line in this month's entries yet. Their balance is still right, because it is worked out from the salary date and not from that line.
- **If the whole day is missed** and `cycle-close` was missed too: the line is never written, and no later run writes it.

### 3.2 `cycle-close`

- **What it does:** for members whose salary date is today, closes the month that ended yesterday. That means the Roll carried forward, the monthly read, the money type and report card, the month's coins, the level and the new month's plan. Then it plans the 9 am salary-day message.
- **It finished:** `cycle_close_run`, with `closed`, `already_closed`, `not_tracked`, `pushes`.
- **Run it again:** the same IST day, as soon as you can. After 9 am the salary-day message goes out with the next dispatch, or at 8 am the next day if it is after 22:00.
- **If it's late, a member sees:** no monthly read, no month coins, and the old level. If they open the app before the month is closed, the new month's plan starts with **nothing carried over from the Roll, and closing it later doesn't correct that**. This can happen on any salary day between 00:00 and 00:10 too (reported to lane H).
- **If the whole day is missed:** **running it the next day does nothing**, because it takes only members whose salary date is today. That month stays open for good: no read, no coins and no carried Roll. The next month's close doesn't go back for it. Treat it as P1, keep a list of the members whose salary date was that day, and get an engineer. A catch-up run is with lane H.

### 3.3 `coins`

- **What it does:** closes yesterday's streak for every member, and the 3 days before it again. It uses a held freeze for a missed day and pays the 7-day streak coins. Then it plans two messages: a freeze was used (9 am), and the money type is ready (7 pm).
- **It finished:** `coins_run`, with `users`, `freeze_pushes`, `money_type_pushes`.
- **Run it again:** any time, on any day. It closes every day since the last one closed.
- **If it's late, a member sees:** nothing wrong. Opening the app closes the days for that member. The two messages come late.
- **If the whole day is missed:** the next run catches up the streaks, freezes and coins. The "freeze used" message for that day is never sent; the money type one is.

### 3.4 `coin-expiry`

- **What it does:** expires coins whose date has come, then plans the message about coins that expire in 30 days.
- **It finished:** `coin_expiry_run`, with `users`, `expired`, `pushes`.
- **Run it again:** any time, on any day.
- **If it's late, a member sees:** a balance that has already dropped, with no "expired" line in Coin history until the job runs.
- **If the whole day is missed:** the next run expires them, dated the day it runs. The message is still planned for coins with 25 to 30 days left, so up to 5 missed days are caught up.

### 3.5 `bill-reminders`

- **What it does:** plans a message for each unpaid bill due today, and for each due in 2 days. `notifications-dispatch` sends them.
- **It finished:** `bill_reminders_run`, with `scheduled`.
- **Run it again:** the same day, **before 22:00**. After that the message waits until 8 am the next day and still says "is due today", which is then wrong.
- **If it's late, a member sees:** the reminder later in the day.
- **If the whole day is missed:** those reminders are never sent. A bill that was due in 2 days still gets its message on the day itself.

### 3.6 `nudges`

- **What it does:** every 15 minutes, plans the daily reminder for members who chose that time and haven't logged today.
- **It finished:** `nudges_run`, with the `slot` and `scheduled`.
- **Run it again:** only inside the same 15 minutes. A later run does the slot it runs in, which is harmless but doesn't bring back the one missed.
- **If it's late, a member sees:** no reminder that evening. The default time is 21:00, so a failed 21:00 run affects the most people.
- **If it's missed:** nothing to do. A reminder is never sent for a day gone by.

### 3.7 `notifications-dispatch`

- **What it does:** sends every message that is due, following quiet hours (22:00 to 08:00), consent and the 2-a-day limit. It also plans the "your friend joined" message.
- **It finished:** `notifications_dispatch_run`, with `sent`, `skipped`, `waiting`, `deferred`, `failed`, `provider_errors`.
- **It failed** also when the push or SMS service refused a message: `notification_provider_error` or `push_ticket_error`. For a refused push, check Expo's status page and the Expo access token. The only SMS it sends is the account deletion notice.
- **Run it again:** no need. The next run is at most 5 minutes away and takes whatever is still due. A push refused by the service is recorded as failed and **isn't tried again**, so that nobody gets it twice.
- **If it's late, a member sees:** messages late. A daily reminder is dropped once its day is over, and a check-in message once the check-in has closed. A bill message that waits overnight still goes out, with the wrong "today". "Your friend joined" is lost if the job is down for more than 24 hours.

### 3.8 `weekly-checkin`

- **What it does:** on Sunday evening, makes the week's check-in for every member who has already had their first, then plans its message.
- **It finished:** `weekly_checkin_run`, with `created`, `skipped`, `pushes`. A run with `created: 0` and `skipped: 0` was started on another day, or there were no members to do.
- **Run it again:** the same Sunday, before midnight. On any other day it does nothing. After 22:00 the message waits until 8 am on Monday.
- **If it's late, a member sees:** no check-in card on Home from 19:00, when last week's closes, until the job runs.
- **If the whole Sunday is missed:** no check-in that week, and no way to earn its coins. The next one is made the Sunday after. A member's first check-in isn't affected, as the app makes it.

### 3.9 `privacy-requests`

- **What it does,** in this order: erases accounts whose 30 days are over, deletes export files that have expired and builds the ones asked for, deletes analytics data for members who withdrew that consent, and deletes records past their [retention](../../compliance/retention.md) period.
- **It finished:** `privacy_requests_run`, with `erased`, `failed`, `exports_built`, `exports_expired`, `exports_failed`, `analytics_erased`, `analytics_failed` and a count for each kind of record deleted.
- **It failed:** `privacy_deletion_failed`, `privacy_export_failed`, `privacy_export_expiry_failed`, `exports_not_configured` or `analytics_erase_failed`. The first four name the request or the count, the last the member.
- **Run it again:** any time. One run takes up to 100 erasures, 100 exports and 200 analytics deletions, so after a long gap run it until the counts reach 0.
- **If it's late, a member sees:** their data export takes longer. An expired export can't be downloaded even while its file waits to be deleted.
- **The deadline is legal, not technical:** an erasure is due by day 30 ([retention §7](../../compliance/retention.md)). This is the one job with an alert: see [§4 of the re-run page](rerun-scheduled-job.md#4-if-it-fails-again).
