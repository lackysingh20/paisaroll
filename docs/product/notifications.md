# Notifications catalogue (V1)

> Status: V1 product spec. Adapts Shugyo §15 to PaisaRoll and adds the V1 habit loop (check-in, monthly read, streak freeze, referrals, bills/EMIs). Owners: WS6 (jobs, dispatcher, copy rotation), WS2 (OTP, SMS/WhatsApp adapters), WS3 (push registration, deep-link routing), WS8 (reminder settings UI), WS10 (admin copy editor). Copy here is the seed content; live copy is admin-editable (plan §3 area I).
>
> Source keys: **SH** = Shugyo BRD · **plan** = master plan · **site** = paisaroll.com · **copy-style** = `copy-style.md`. **Proposed — needs business sign-off** marks defaults the sources don't give; all are listed in `prd-v1.md` §16.

## 1. Global rules

| # | Rule | Source |
|---|---|---|
| G1 | Push text **never contains balance or salary**. | plan §4 |
| G2 | Stricter default: push and SMS text contain **no rupee amounts at all** (no ₹ a day, no bill amounts). Coin counts are allowed. Numbers without ₹, Rs or INR in a bill or goal name the user typed (for example "Bike 80000") are allowed too: the check can't tell them from other numbers (owner, conflict-log 107 G8). **Proposed — needs business sign-off.** Reason: lock screens are visible to others. | Proposed |
| G3 | **Quiet hours 10 pm – 8 am IST.** Only OTP is exempt (SH §15). Proposed extra exemption: the new-device security alert (N03). Anything else due in quiet hours is deferred to 8:00–8:15 am if still relevant, otherwise dropped. | SH §15; plan §4 |
| G4 | **At most 2 non-transactional pushes per user per IST day.** Transactional messages (class T below) don't count. | plan §4 |
| G5 | **No nudge once the user has already acted** (e.g. no daily reminder after an entry today, no check-in push after it was opened). | plan §4 |
| G6 | **Copy variants rotate.** Never the same variant twice in a row for a user; pick the least recently used. | plan §4 |
| G7 | Channels: push first. SMS/WhatsApp only where marked, covered by required consent 2 ("account updates on SMS and WhatsApp"). Marketing needs the optional `marketing` consent and isn't sent until the steps in `regulatory-boundaries.md` §8 are done. | SH §15, §4.2 |
| G8 | Every push has a deep link to the exact screen; if the screen needs data that isn't there yet, it opens with a loading state, never a blank. | SH §15 "Opens" |
| G9 | In-app first: if the user is in the app when the trigger fires, show the in-app moment (toast, card or sheet) and do **not** also send the push. In V1 this holds for goal deposits only (conflict-log 95); the server can't see whether the app is open, so N13, N16, N18 and N19 may arrive while it is (owner, conflict-log 107 G6). | plan §4 anti-repetition |
| G10 | Users control categories in You → Reminders (P-Reminders), using the switches in §1.3. OS permission off → nothing is sent; the setting screen says so. | SH §14.1 |
| G11 | Ignored-reminder backoff: after 5 consecutive unopened class-N pushes with no app open, send class N at most every 3rd day; after 21 days without an app open, stop class N except the salary-day push, until the next open. **Proposed — needs business sign-off** (anti-nagging, CCPA). | Proposed |
| G12 | All timing is IST (Asia/Kolkata). Jobs store UTC. | plan §6 |
| G13 | Notification permission is asked in context after the first spend, tied to the daily reminder, never at launch. The pre-prompt text and the `reminders` consent it records are in `compliance/consents.md` §4.2; the OS dialog appears only after "Turn on reminders". Class N pushes need the `reminders` consent; class T doesn't. | plan §4 stage 5; consents.md §4.2 |
| G14 | Every send is logged in `notifications` (type, channel, variant, sent_at, opened_at) and fires `notification_sent` / `notification_opened` (events.md). | SH §16 |

### 1.1 Classes

| Class | Meaning | Counts in G4 cap | Quiet hours |
|---|---|---|---|
| **T** Transactional | Direct result of the user's own action, a security or privacy event, or a reminder for a money due date the user set up | No | Respected, except OTP (and N03, proposed) |
| **N** Non-transactional | Habit, insight, reward and engagement messages | Yes | Respected |
| **I** In-app only | Toast, card or sheet; never a push | — | — |

### 1.2 Priority when the daily cap would be exceeded (class N)

Highest first. A message that loses is **deferred** (if marked) to the next allowed slot, otherwise **dropped**.

| Rank | ID | If it loses |
|---|---|---|
| 1 | N09 / N10 Salary day | never loses (merged instead, §3) |
| 2 | N14 Weekly check-in ready | defer to next day 7 pm, once |
| 3 | N12 Daily log reminder | drop |
| 4 | N13 Streak freeze used | drop (in-app card shows it) |
| 5 | N16 Money type ready | defer to the next 7 pm, up to 2 days (conflict-log 107 G7) |
| 6 | N19 Referral reward | defer up to 2 days |
| 7 | N18 Friend joined | drop |
| 8 | N17 Coins expiring | defer up to 3 days, still ≥ 25 days before expiry |
| 9 | N15 / N20 background milestone / level-up | drop (shown in-app on next open) |

### 1.3 Reminder switches

This is the one list of switches in P-Reminders; `prd-v1.md` §10.4 and `events.md` (`reminder_changed`) use the same names. Every notification maps to exactly one switch or is always on. The grouping follows §2 (**Proposed — needs business sign-off**).

| Switch | Notifications | `reminder` value in events |
|---|---|---|
| Always on (not a switch) | N01–N06: login codes, new-phone login, export and deletion messages (class T) | — |
| Bill reminders | N07, N08 (plus a per-bill switch in P-BillEdit) | `bills` |
| Salary day and monthly read | N09, N10, N11 | `salary_day` |
| Daily log reminder (with its time) | N12, N13 | `daily` |
| Weekly check-in | N14 | `checkin` |
| Goals, levels and insights | N15, N16, N20 | `goals_levels` |
| Coins and invites | N17, N18, N19 | `coins_invites` |

The master switch is the `reminders` consent (not in the contract's consent types yet; contract change requested): off sends no class N push at all. In-app messages (§2.8) are never switched off.

## 2. Catalogue

Copy is English with at most one Hinglish touch (copy-style §5). `{goal}` is the user's goal name; `{bill}` the bill name the user typed; `{month}` a month name. No amounts (G2).

### 2.1 Account, security and privacy (class T)

| ID | Trigger | Timing (IST) | Channel | Copy | Deep link | Sender |
|---|---|---|---|---|---|---|
| N01 OTP (SMS) | User taps Send code / Resend (P-Phone, P-OTP, P-PhoneChange, export/delete confirm) | Immediately, any hour | SMS (DLT template) | Android: `{otp} is your PaisaRoll code. It's valid for 5 minutes. Never share it with anyone. {app_hash}` · iOS: `{otp} is your PaisaRoll code. It's valid for 5 minutes. Never share it with anyone.` + last line `@paisaroll.com #{otp}`. Two DLT templates, chosen by the platform sent with the request. Android SMS ≤ 140 bytes with the 11-character app hash; iOS last line is the domain-bound code (plan §6 auth row). | — | WS2 `/auth/otp/send` |
| N02 OTP (WhatsApp) | "Get the code on WhatsApp", offered after the 2nd resend | Immediately | WhatsApp authentication template | `{otp} is your PaisaRoll verification code. For your security, do not share this code.` (Meta auth template format) | — | WS2 |
| N03 New phone login | Account verified on a new device; the old device's session is revoked (one active device, SH §4.4). One per revoked session; nothing when the same phone signs in again or the old phone had no live session | Immediately (quiet-hours exemption **Proposed**; until it is signed off, quiet hours hold it to 8 am) | Push to the old device (the one exception to §4.4) | Title: `Logged in on another phone` · Body: `Your PaisaRoll account was just opened on a new phone. Not you? Contact support from the app.` | `paisaroll://you/help` | WS2 auth |
| N04 Data export ready | Export job finished (≤ 72 h, SH §14.2); the file is downloaded in the app (`compliance/consents.md` §4.8) | Next allowed slot | Push | Title: `Your data is ready` · Body: `Your PaisaRoll data export is ready to download for 7 days.` | `paisaroll://you/privacy/export` | WS2 export job |
| N05 Deletion requested | User confirms account deletion (app or web) | Immediately after request (quiet hours respected for SMS: next 8 am) | SMS (DLT) | `Your PaisaRoll account deletion request is confirmed. Your data will be erased by {date}. Didn't ask for this? Call us 9 am to 9 pm.` **Proposed.** | — | WS2 privacy |
| N06 Export/delete OTP | See N01 | — | — | Same templates as N01 | — | WS2 |

### 2.2 Money due dates (class T)

| ID | Trigger | Timing (IST) | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|
| N07 Bill/EMI due in 2 days | Active bill, not marked paid, due date − 2 days (SH §11.4) | 10:00 am | Push | v1 `{bill} is due on {date}. Mark it paid once it's done.` · v2 `Heads-up: {bill} is due on {date}.` · v3 `{bill} is due in 2 days. Keep the money ready.` | `paisaroll://bills` | WS6 bill reminders 10:00 |
| N08 Bill/EMI due today | Due date, not marked paid | 10:00 am | Push | v1 `{bill} is due today.` · v2 `Today's the day for {bill}. Tap to mark it paid.` | `paisaroll://bills` | WS6 bill reminders 10:00 |

Rules: suppressed if the bill is marked paid or skipped for this month (G5); a bill due on the 29th–31st in a short month is due on the month's last day (SH §10.7). SH's sample "Credit card bill of ₹8,200 due on 5 Dec" is replaced because of G2.

### 2.3 Salary day and the monthly read (class N)

| ID | Trigger | Timing (IST) | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|
| N09 Salary added | Salary credit job added salary (≥ 1 spend in the last 5 days, SH §10.7) | 9:00 am salary day | Push | v1 `Salary aayi! Your new month is set up. See today's ₹ a day.` · v2 `New month, fresh plan. Your ₹ a day is ready.` | `paisaroll://home` | WS6 salary credit 00:05 → dispatcher 09:00 |
| N10 Balance outdated | Salary not added (no spend in last 5 days) or balance 8+ days old on salary day (SH §10.6) | 9:00 am salary day | Push | v1 `Update your balance to start the new month.` (SH §15) · v2 `Salary day! Add today's balance and your plan is ready.` | `paisaroll://balance` | same |
| N11 Monthly read ready | Cycle close job generated the read for the cycle that ended (SH §12.9) | 10:00 am salary day (SH §15), **merged into N09/N10 when both are due** (§3) | Push | v1 `Your {month} read is ready. 5 quick cards.` · v2 `How did {month} go? Your read is ready.` | `paisaroll://monthly-read/{cycleId}` | WS6 cycle close 00:10 |

### 2.4 Daily habit and streak (class N)

| ID | Trigger | Timing (IST) | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|
| N12 Daily log reminder | No entry and no "No spend today" marker created today (SH §15) | User's reminder time, default 9:00 pm (SH §14.1); selectable 8:00 am – 9:45 pm in 15-min steps (**Proposed**, keeps clear of quiet hours) | Push | v1 `Log today's spends to keep your streak going.` (SH) · v2 `Aaj ka hisaab? It takes 10 seconds.` · v3 `Keep your {n}-day streak going. One spend is enough.` (only when streak ≥ 2) · v4 `Spent nothing today? Tap to mark a no-spend day.` | `paisaroll://add` | WS6 nudge dispatcher (every 15 min) |
| N13 Streak freeze used | Nightly streak job used a held freeze for a missed day (plan D6) | 9:00 am next day (or next allowed slot) | Push | v1 `We used a streak freeze for yesterday. Your {n}-day streak is safe.` · v2 `Missed yesterday? Your freeze kept your {n}-day streak going.` | `paisaroll://rewards/streak` | WS6 coins/streak 01:00 |
| — Streak reset | Missed day with no freeze | — | In-app only (I03) | **No push about a broken streak.** On next open, Home shows a fresh-start card: `New day, fresh start. Log one spend to begin a new streak.` | — | WS8 |

### 2.5 Weekly check-in (class N)

| ID | Trigger | Timing (IST) | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|
| N14 Check-in ready | First: the day the user reaches a 7-day streak (plan §4 stage 7), in the app only, with no push (owner, conflict-log 107 G5). Then weekly at the configured slot, Sunday 7 pm (plan §2.4 Q3, **Proposed**) | 7:00 pm (the first one is in the app only) | Push | v1 `Your weekly check-in is ready. 2 minutes, one small win.` · v2 `How did your week go? Your check-in is ready.` | `paisaroll://check-in/{weekId}` | WS6 weekly check-in job |

Rules: suppressed if the check-in was already opened (G5); one push per check-in, never a second reminder (no nagging).

### 2.6 Goals, levels and insights

| ID | Class | Trigger | Timing | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|---|
| N15 Goal milestone | N | Goal crosses 25/50/75/100% **from a background event only** (e.g. a deposit synced from offline). A deposit made in the app shows the in-app celebration instead (G9). A queued deposit that syncs within 5 minutes of being recorded is celebrated in the app; later than that, by this push (owner, conflict-log 107 B1/G11; conflict-log 95). | Next allowed slot | Push | v1 `You're {pct}% of the way to {goal}!` (SH §15, without the coin amount: goals under ₹2,000 earn no milestone coins, prd §7.6 r4) · v2 `{goal} is {pct}% done. Shabaash!` · 100%: `You did it: {goal} is fully saved.` | `paisaroll://goals/{id}` | WS6 goals |
| N16 Money type ready | N | Nightly check finds ≥ 10 spends and ≥ 15 days of data for the first time (SH §12.7; plan §4 stage 8) | 7:00 pm next day | Push | v1 `Your money type is ready. Want to see it?` · v2 `We've spotted your spending style. Tap to meet your money type.` | `paisaroll://insights/money-type/reveal` | WS6 coins/insights 01:00 |
| N20 Level up (background) | N | Identity moves up outside the salary-day flow (rare: a recalculation after a synced emergency-fund deposit) | Next allowed slot | Push | v1 `Good news about your money level. Tap to see.` | `paisaroll://level-up` | WS6 assessment |

On salary day a level-up is announced inside the merged salary-day push (§3) and shown in-app after the monthly read (plan §4 stage 9).

Built (WS6, 2026-12-20): N15 announces only the highest milestone a background event crossed, once per goal and percent, and is skipped if the goal is deleted before it goes; N20 is sent once per assessment and skipped if a newer assessment has replaced it (**Proposed**). Wired (WS6, 2026-12-22, conflict-log 95): a deposit that reaches the server more than 5 minutes after its recorded time (`recordedAt` on `POST /goals/{id}/deposits`) plans N15, and N20 if the level rose; a higher N15 replaces the goal's unsent lower one, and an unsent N20 follows a later background deposit that leaves the level unchanged (**Proposed**). Any other deposit is celebrated in the app (G9). The app doesn't send `recordedAt` yet, so neither push goes out until it does.

### 2.7 Coins and referrals (class N)

| ID | Trigger | Timing | Channel | Copy variants | Deep link | Sender |
|---|---|---|---|---|---|---|
| N17 Coins expiring | Earned coins reach 30 days before `expires_at` (SH §13.7); one push per expiry date, batched per user | 10:00 am | Push | v1 `{n} coins expire on {date}. You can use them on streak freezes or themes.` · v2 `Reminder: {n} of your coins expire on {date}.` (no "Use them now", copy-style §6 false urgency) | `paisaroll://rewards` | WS6 coin expiry 02:00 → dispatcher |
| N18 Friend joined | Account created with the user's referral code | Next allowed slot | Push | v1 `A friend joined PaisaRoll with your invite.` · v2 `Your invite worked: a friend just joined.` (no friend name or phone, privacy) | `paisaroll://invite` | WS6 referrals |
| N19 Referral reward | Friend qualified: new phone + new device + attestation passed + tracker setup done (plan §2.3) | Next allowed slot | Push | v1 `+100 coins: a friend you invited finished setting up.` · v2 `Your friend is all set up. +100 coins for you.` | `paisaroll://rewards` | WS6 referrals |

### 2.8 In-app only messages (class I)

| ID | Trigger | Surface | Copy | Source |
|---|---|---|---|---|
| I01 Coins earned | Any ledger earn while in the app | Toast, 3 s | `+20 coins for a 7-day streak` (SH §15 pattern: "+{n} coins for {reason}") | SH §15 |
| I02 Badge earned | Badge awarded while in the app | Sheet with badge art | `New badge: {badge}` + one line on how it was earned | SH §13.6 |
| I03 Fresh start | Streak reset found on open | Home contextual card | See §2.4 | plan §5.2 |
| I04 Freeze intro | Day 7 streak (plan §4 stage 7) | Card in the first check-in and once on Home | `Protect your streak: a streak freeze costs 50 coins and covers one missed day.` No countdown. | plan D6 |
| I05 Statement suggestion | Weeks 2–3, sparse logging, ≤ once per 30 days (plan §4 stage 11) | Home contextual card | `Missed a few days? Upload a bank statement and we'll fill in the picture.` · `Upload statement` / `Not now` | plan §4 |
| I06 What changed | Return visit with changes since the last visit (plan §4) | Home top line | e.g. `Since yesterday: 2 spends synced · 6-day streak · +5 coins` | plan §4 |
| I07 Outdated balance | Balance outdated (SH §10.6) | Replaces the money card | SH §10.6 copy | SH §10.6 |
| I08 Level changed down | Recalculation lowers identity | Home card, once | `Your level changed to {identity} because {reason}. Here's the way back.` No celebration, no shame. **Proposed.** | Proposed |
| I09 Referral invite | After a peak moment: first level-up or first monthly read (plan §4 stage 10); once | Sheet after the moment | `Know someone whose salary disappears by the 20th? Invite them and earn 100 coins when they set up.` | plan §4 |
| I10 Sync done | Offline entries synced | Subtle toast | `All caught up. {n} spends synced.` | plan §6 |
| I11 Day-1 coins | Setup done (+ first goal, if started) | Toast on the first P-Home view after setup (SH §10.3 shows it on day-1 Expenses; PaisaRoll's onboarding lands on Home, plan §4 stage 5) | `+75 coins for setup and your first goal` (SH §10.3) · goal skipped: `+50 coins for setting up` | SH §10.3, §13.3 |

### 2.9 Defined but off in V1

| ID | Notification | Why off | Turns on with |
|---|---|---|---|
| D01 | Plus ending soon (SH §15) | Plus is off (plan C5) | `plus_enabled` flag; store billing handles renewal |
| D02 | Score refreshed (SH §15) | Credit score is Phase 2 (plan C6) | Phase 2 |
| D03 | Loan offer ready (SH §15) | Loans are Phase 2 | Phase 2 |
| D04 | Payment success SMS (SH §15) | No payments in V1; store receipts cover Plus later | Phase 2 / Plus |

## 3. Salary-day merge rule

Salary day can trigger N09 or N10, N11 and a level-up together. To respect the cap (G4) and avoid noise:
1. One push at 9:00 am combines what is due. Variants: `Salary aayi! Your {month} read is ready and your new month is set up.` · with level-up: `Salary day, and good news about your money level. Your {month} read is ready.` · outdated: `Salary day! Update your balance, then read how {month} went.`
2. The deep link opens the monthly read (P-MonthlyRead) if it exists, otherwise Home. After the read: plan rollover summary → level-up moment if any (P-LevelUp) → referral invite once (I09).
3. That leaves one class-N slot for the rest of the day (normally the daily reminder).

## 4. Delivery mechanics (for WS6/WS2)

1. **Dispatcher** runs every 5 minutes: applies opt-outs, OS-permission state (last known), quiet hours, daily cap, priority (§1.2), dedupe (same ID + same target within 24 h), variant rotation, then sends via Expo Push (FCM/APNs) (plan §6).
2. **Jobs** (plan §6 Cloud Scheduler): salary credit 00:05 · cycle close 00:10 · coins/streak/insight checks 01:00 · coin expiry 02:00 · bill reminders 10:00 · nudge dispatcher every 15 min for reminder slots · weekly check-in Sunday 19:00 (config) · export/delete runs. Every handler is idempotent.
3. **Receipts:** Expo push receipts are checked; invalid tokens are removed from `devices`.
4. **One active device:** pushes go only to the active device's token.
5. **Payload privacy:** payloads carry IDs and the deep link only, never amounts or names beyond `{goal}`/`{bill}` labels the user typed. **Proposed:** goal and bill names are user text; a user who writes sensitive text in a bill name sees it on the lock screen, so P-BillEdit hints "This name appears in reminders".
6. **Admin:** copy variants are edited in A-Content; changes are versioned and audited (plan §3 area I).

## 5. Acceptance criteria

1. Given a user who logged a spend at 7 pm, when 9 pm arrives, then N12 is not sent.
2. Given two class-N pushes already sent today, when a third is due, then it is deferred or dropped per §1.2 and never sent the same day.
3. Given salary day with salary added and a monthly read ready, when 9 am arrives, then exactly one push is sent, containing no rupee amount.
4. Given 10:30 pm, when a referral reward is earned, then N19 is sent at the next allowed slot after 8 am.
5. Given a missed day without a freeze, then no push mentions the streak and the next open shows the fresh-start card.
6. Given any push in the catalogue, then its text never includes the balance, salary, ₹ a day or any rupee amount.
7. Given the user turned off "Goals, levels and insights" in P-Reminders, then N15, N16 and N20 are never sent and in-app toasts still appear.
