# User journeys (V1)

> Status: V1 product spec. End-to-end flows, step by step, with the screen (`P-…`, see `screens.md`), what the system does, the analytics event (`events.md`) and any notification (`notifications.md`). Rules and acceptance criteria for each screen are in `prd-v1.md`. Where a step uses a default that no source defines, it is marked **Proposed** and listed in `prd-v1.md` §16 (Open questions).
>
> Sources: plan §4 (journey stages 0–12, skip path, anti-repetition, notification and navigation rules), plan §2 (decisions), SH §4, §10–§15, PR-BRD §03–§04, PR-ID, PR-BR, `compliance/consents.md`, `engineering/offline-sync.md`.

## 0. How to read a journey

- Each step is: **screen → what the user does → what the system does**. Events are in `code`. ⓐ marks an anonymous pre-sign-up counter (`events.md` §3 rule 5, consents.md §10 option A); every other event goes to PostHog only after the user allows analytics.
- "Engine" means `@paisaroll/engine`, which runs on the phone and on the server (plan §6). Server-authoritative values (coins, streaks, freezes, referrals, badges, money type, grade, monthly read) show as "pending" on the phone until the server confirms (offline-sync §2, §10).
- Times are IST (notifications.md G12).

## 1. Journey index

| # | Journey | Plan §4 stage | Main screens |
|---|---|---|---|
| J1 | First open → quiz → reveal → save → setup → first spend | 0–5 | P-Intro, P-Quiz1–5, P-Reveal, P-Phone, P-OTP, P-Consent, P-Name, P-Setup, P-GoalEdit, P-AnalyticsCard, P-Home, P-FirstSpend, P-NotifPrime |
| J2 | Skip path ("Do it later") and taking the quiz later | Skip path, D2 | P-Intro, P-Phone … P-Setup, P-Home (empty money rings), P-Quiz1 |
| J3 | Provisional result ("Not sure" answers) | 1–2 | P-Quiz1–5, P-Reveal, P-PlanInputs |
| J4 | Days 1–6: the daily habit | 6 | P-Home, P-AddSheet, P-Entry, P-VoiceText |
| J5 | Day 7: first check-in, badge and freeze | 7 | P-CheckIn, P-BadgeSheet, P-FreezeSheet |
| J6 | Money type unlocks | 8 | P-MoneyTypeReveal, P-Insights |
| J7 | Salary day: salary added, monthly read, level-up | 9 | P-MonthlyRead, P-LevelUp, P-Home |
| J8 | Salary day: balance outdated | 9 | P-Home (outdated), P-Balance |
| J9 | Referral: inviter and friend | 10 | P-Referral, W-02, P-Consent |
| J10 | Statement suggestion → upload → apply | 11 | P-StmtUpload, P-StmtPattern, P-StmtReview |
| J11 | Returning user: reopen, session expiry, new phone | — | P-Splash, P-Welcome, P-Phone, P-OTP |
| J12 | Offline use and sync | — | P-Home, P-Entry, P-Spends |
| J13 | Account deletion (app and web) | — | P-Privacy, P-Delete, W-01 |
| J14 | Data export | — | P-Privacy, P-Export |
| J15 | Changing plan inputs or salary; level changes | — | P-PlanInputs, P-Setup (edit), P-LevelUp |
| J16 | Goal: deposits, milestones, achieved, reversal | — | P-Goals, P-GoalDetail, P-Deposit |
| J17 | Bill reminder → mark paid | — | P-Bills, P-Entry |
| J18 | Missed day: freeze used, or a fresh start | 6–7 | P-Home, P-StreakSheet |
| J19 | Voice/text entry with a correction | 6 | P-VoiceText, parser-improvement prompt |
| J20 | Under-18 block | 1, 3 | P-Quiz1, P-Consent |

---

## J1. First open → quiz → reveal → save → setup → first spend

**Goal:** a new user goes from install to a saved plan, a set-up tracker and a logged first spend (plan §4 stages 0–5). KPI funnel: quiz start → reveal ≥ 80%, reveal → account ≥ 60%, tracker setup ≥ 70% (plan §3 KPIs).

| # | Screen | User | System | Event / notification |
|---|---|---|---|---|
| 1 | P-Splash | Opens the app for the first time | Loads remote config (cached copy if offline); checks `min_supported_version` and `maintenance_mode` → P-SystemGate if needed; rooted device → P-RootWarning once (plan §8) | ⓐ `app_opened` |
| 2 | P-Intro | Swipes 3 cards: "Salary aayi → Salary gayi → Let's roll" (plan §4 stage 0) | Shown once per install; can be skipped | ⓐ `intro_viewed`, `intro_completed` |
| 3 | P-Intro | Taps **Find my money level** | Opens the quiz. ("Do it later" → J2; "I already have an account" → J11) | ⓐ `quiz_started` (`entry=intro`) |
| 4 | P-Quiz1 | Age, city, monthly in-hand salary, optional additional income (PR-BRD §01 screen 1; plan §5.2 order) | Salary uses slider + amount box (D1); no pre-filled amount (plan §5.2). Age under 18 → J20 | ⓐ `quiz_step_completed` (`step=1`) |
| 5 | P-Quiz2 | Five monthly amounts: home & bills, daily needs, family, loans/EMIs, lifestyle (PR-BRD §01 screen 2) | Live bar: "₹28,500 of ₹50,000 spent · ₹21,500 left" (plan §4 stage 1) | ⓐ `quiz_step_completed` (`step=2`) |
| 6 | P-Quiz3 | Own health cover, family health cover, term cover; optional monthly premium (PR-BRD §01 screen 3) | Chips Yes / No / Not sure / Not applicable (plan §5.2); own cover has no "Not applicable" (Q9 WS1-5) | ⓐ `quiz_step_completed` (`step=3`) |
| 7 | P-Quiz4 | Emergency fund balance, or "Nothing yet" (PR-BRD §01 screen 4) | Shows the 6-month target for context (PR-BRD §03) | ⓐ `quiz_step_completed` (`step=4`) |
| 8 | P-Quiz5 | Monthly investments, or "Nothing yet"; taps **See my money identity** (PR-BRD §01 screen 5) | Engine runs on the phone; no network needed (plan §6). Answers stay on the phone (consents.md §3) as a draft for 30 days (**Proposed**) | ⓐ `quiz_completed` |
| 9 | P-Reveal | Watches staged checks: emergency fund → insurance → investing, ≤ 2 s, tap to skip (plan §5.2) | Real checks only, no fake progress; one success haptic (plan §5.2, §5.5) | ⓐ `reveal_viewed` |
| 10 | P-Reveal | Scrolls: identity + ladder → personal reason → plan bars → "What you might be missing" → 3 next steps (one highlighted) → milestone + ETA (plan §4 stage 2) | Example (master plan §11, parity test): salary ₹50,000 → The Grinder; plan Essentials ₹23,500 · Emergency ₹7,500 · Lifestyle ₹5,000 · Monthly Roll ₹2,500 · Investing ₹11,500; next milestone "Emergency fund ₹50,000 → The Strategist, about 7 months" | `reveal_section_viewed` (after analytics consent only; pre-sign-up counters cover steps only) |
| 11 | P-Reveal | Taps **Save my plan** | — | ⓐ `reveal_cta_tapped` (`cta=save_plan`) |
| 12 | P-Phone | Types a 10-digit mobile number starting 6–9; taps **Send code** (SH §4.2; conflict-log 107, E1) | OTP sent by SMS (N01). Limits: 3 sends / 10 min, 5 / day (SH §4.2) | `otp_requested`; **N01** |
| 13 | P-OTP | Code auto-fills (Android SMS Retriever, iOS one-time code) or is typed into the single field (plan §6) | After the 2nd resend, "Get it on WhatsApp" appears (N02, SH §4.2). 3 wrong codes → 15-minute lock (SH §4.2). A new number gets `422 consents_required`; the code stays valid (contracts `VerifyOtpRequest`) | `otp_autofilled`, `otp_verified` |
| 14 | P-Consent | Reads "Before we save your plan"; ticks 18+, Terms + processing, and account messages (consents.md §4.1, §9); optional invite code, pre-filled from the invite link or install referrer (J9; plan §3 B) | Button enabled only when all 3 are ticked. **Continue** verifies again with the same code, the consents and the invite code: the account is created. Each grant is stored with notice version, time, device and app version (SH §4.2; consents.md §6) | `consent_given` ×2 (`terms_privacy`, `account_updates`), `account_created` |
| 15 | P-Name | Types name (2–50 letters and spaces) and optional email (SH §4.3) | Saved with `PATCH /me`; quiz answers saved to `financial_profiles` (one source of truth, plan §4); the server re-runs the same engine version and stores the assessment. **No question is asked twice** (plan §4 stage 3) | `profile_completed`, `assessment_recalculated` (`trigger=quiz`) |
| 16 | P-Setup | Sets salary date (default 1st, SH §10.1) and "Money in your bank today"; salary is **not** asked because the quiz has it (plan §2.3 skip path rule) | Info card on how salary is added (SH §10.1). Balance definition: PRD §6.3. +50 coins for finishing setup (SH §13.3) | `tracker_setup_completed`; `coins_earned` |
| 17 | P-GoalEdit (suggested) | Sees the first goal pre-filled from the next milestone: "Emergency fund ₹50,000 → The Strategist" (plan §4 stage 4); taps **Start my goal** or **Later** | Goal is suggested, never forced (plan §5.2, Duolingo finding). +25 coins for the first goal (SH §13.3) | `goal_suggestion_shown`, `goal_created`; `coins_earned` |
| 18 | P-AnalyticsCard | **Allow** or **Not now** (consents.md §3, §4.3) | Shown once. PostHog starts only after Allow (consents.md §10 option A) | `consent_given` (`analytics`) if allowed |
| 19 | P-Home + P-FirstSpend | Sees Home with a coach mark on the add bar: "Try: Aaj 240 ka lunch" (plan §4 stage 5) | Toast I11 "+75 coins for setup and your first goal" | — |
| 20 | P-FirstSpend | Types or says the spend; confirms the parsed item | Rules-only parser (D7). Saves within 400 ms with a light haptic (plan §5.2). ₹ a day and "Left until salary" update live. Streak day 1 (pending until synced) | `first_spend_guided`, `entry_added` |
| 21 | P-NotifPrime | Sees "Want a 9pm nudge?" → **Turn on reminders** → OS dialog; or **Not now** (consents.md §4.2) | Permission asked here, never at launch (plan §4 stage 5; notifications.md G13). `reminders` consent recorded on "Turn on" | `notification_permission_prompted`, `notification_permission_result`, `consent_given` (`reminders`) |
| 22 | P-Home | Lands on Home | Home now shows ₹ a day, left until salary, the money level card (rings with 8 arcs filled for The Grinder, direction-ac.md §2) and one insight slot | `screen_viewed` |

**Branches**
- Back on any quiz step keeps answers (plan §5.1 rule 1).
- "Change my numbers" on P-Reveal → P-Quiz1 with every answer kept; "Start again" → clears the draft after a ConfirmSheet.
- "Share on WhatsApp" on P-Reveal → P-Share: identity and milestone only, never amounts (plan §3 F).
- App killed mid-quiz: next open resumes at the last unfinished step (draft, **Proposed** 30-day expiry).
- No internet at step 12: P-Phone shows the offline state; the plan stays on the phone; the user can retry later.
- OTP lockout, expired code, rate limit: see PRD §5.3.
- Returning number at step 13 (existing account): skip P-Consent and P-Name (unless a notice version changed, consents.md §8); the new quiz answers replace the saved ones only after a ConfirmSheet: "Use these new answers for your plan?" (**Proposed**, so a re-install doesn't silently overwrite an older profile).

---

## J2. Skip path ("Do it later") and taking the quiz later

**Goal:** a user who doesn't want the quiz yet still gets a working tracker (plan D2, §4 skip path).

| # | Screen | User | System | Event |
|---|---|---|---|---|
| 1 | P-Intro or any quiz step (P-Quiz1 to P-Quiz5) | Taps **Do it later** | Any answers already given stay in the draft and pre-fill later (plan §4 skip path) | ⓐ `quiz_skipped` (`at_step`) |
| 2 | P-Phone → P-OTP → P-Consent → P-Name | As J1 steps 12–15 | The 18+ tick on P-Consent is the only age check on this path (consents.md §9) | `account_created` (`has_quiz=false`) |
| 3 | P-Setup | Enters **monthly in-hand salary** (₹1,000–₹10,00,000, SH §10.1), salary date and today's balance | Salary is asked here only because the quiz was skipped (plan §2.3). It is written to `financial_profiles`, so the quiz never asks it again (plan §4) | `tracker_setup_completed` (`salary_asked=true`) |
| 4 | P-GoalEdit (suggested) | Sees "Emergency fund" pre-selected with a target of one month's salary (**Proposed**: the first emergency-fund level in PR-ID §3) | No identity yet, so the milestone line is not shown | `goal_suggestion_shown` |
| 5 | P-AnalyticsCard | As J1 step 18 | | |
| 6 | P-Home | Sees the money level card with **every ring empty** (conflict-log 106), obstacle "Spends money without a clear monthly plan" (PR-BR §1), and a persistent **Find your money level** card (plan D2) | Card stays until the quiz is done; it is not dismissible (plan D2 "persistent") | `screen_viewed` |
| 7 | P-Spends / P-Insights | Logs spends as in J4 | Without a plan there are no bucket targets: buckets show actuals only, with "Find your money level to see your plan" (PRD §8.2 no-plan state). The Roll is not computed | |
| 8 | P-Home → P-Quiz1 | Taps **Find your money level** | Quiz opens with salary (and any draft answers) pre-filled and marked "From your setup" (plan §4: known answers pre-filled) | `quiz_started` (`entry=home_card`) |
| 9 | P-Quiz1–5 → P-Reveal | Completes the quiz | Reveal as J1 steps 9–10. CTAs: **Done** (to Home), Share, Change my numbers. No save step: already signed in | `quiz_completed`, `assessment_recalculated` |
| 10 | P-Home | Sees the money rings filled to the real identity's arc count; the card is gone | The plan applies from the current cycle (**Proposed**; there was no plan to replace). Roll opening = ₹0, contribution = the plan's Roll line (PR-BRD §04) | `level_viewed` |

---

## J3. Provisional result ("Not sure" answers)

**Goal:** "Not sure" is a full answer, never treated as zero (plan §3 rule 2; plan §5.1 rule 2).

1. **P-Quiz3:** the user picks "Not sure" for family health cover. **P-Quiz4:** "Not sure" for the emergency fund.
2. **System:** stores each as `unknown` (plan §5.1). The engine scores unknowns as 0 points with the weight kept, and the result is provisional (Q9 WS1-3). Any unknown expense, premium or investment caps the identity at The Money Master ("unconfirmed", Q9 WS1-4). Unknown critical protection blocks a confirmed High Roller (PR-BRD §06).
3. **P-Reveal:** identity shows a **Provisional** chip and DIS-5 (copy-style §7). The reason names what is unknown in words, for example "We don't know your emergency fund yet." Next steps include confirming the missing answer. No follow-up question is forced (PR-ID §4).
4. **Plan bars:** an unknown expense is left out of the plan maths and the plan is marked provisional (Q9 WS1-10). **Unknown salary:** plan bars are replaced by "Add your salary to see your plan"; the obstacle is "Spends money without a clear monthly plan" (Q9 WS1-11).
5. **Later:** the Provisional chip on P-Plan, P-Level, Home's money level card and the emergency-fund suggestion (P-Goals, P-GoalEdit) opens **P-PlanInputs** at the step with the unknown; with several, the first in quiz order (conflict-log 107, C2). Saving a real answer recalculates (PR-BRD §04 "Unknown obligations: mark plan provisional; ask for missing data").
6. **Unsupported city ("Other city")** or age over 60: shown as provisional with "Benchmarks for your city/age aren't available yet; we used your own numbers" (Q9 WS1-12; plan §2.3 age rule).
7. **Events:** `reveal_viewed` (`provisional=true`), `plan_inputs_saved` (`unknowns_resolved`).

---

## J4. Days 1–6: the daily habit

**Goal:** logging becomes a habit; each visit shows something new (plan §4 stage 6, anti-repetition rules).

1. **Open → P-Home.** Top line I06 "what changed": e.g. "Since yesterday: 2 spends synced · 6-day streak · +5 coins" (plan §4 "each return visit leads with what changed"). Shown only when something changed.
2. **Money card:** ₹ a day and left until salary (SH §10.7; PRD §6.2). Money level card (direction-ac.md §3.2). One insight from the micro-insight pool, never the same insight twice in a row, each with a cooldown (plan §4 stage 6; PRD §8.11).
3. **Add a spend:** add bar ("Type or say: 'Lunch 250'") → P-VoiceText; or **+** → P-AddSheet → "Add a spend" → P-Entry (keypad first → category chips → save, plan §5.2). Toast "Saved ₹250" (SH §10.5). `entry_added`.
4. **No spend today:** P-AddSheet → "No spend today" saves a marker for today. It counts for the streak and for the no-spend coins (5 coins, at most 8 a month, SH §13.3). A day with nothing logged earns nothing (conflict-log 33, decided). `no_spend_marked`.
5. **Streak:** a day counts when at least one entry or a no-spend marker is saved that IST day (SH §10.7; offline-sync §9 streak credit). StreakChip on Home shows the count.
6. **9 pm:** if nothing was logged and no marker saved today, N12 at the user's reminder time (default 9 pm). If they already logged, nothing is sent (notifications.md G5).
7. **Each later day:** the insight changes; the "what changed" line updates; Home never repeats yesterday's card (plan §4 anti-repetition).

---

## J5. Day 7: first check-in, badge and freeze

**Goal:** reward the first full week and introduce the freeze (plan §4 stage 7; D6).

1. **Trigger:** the server receives the first entry (or marker) of the 7th consecutive day (offline-sync §10: streak days recomputed on every push).
2. **System:** +20 coins for a 7-day streak (SH §13.3, weekly); 7-Day Streak badge (SH §13.6); first weekly check-in generated (`checkin_available`, `is_first=true`).
3. **In the app:** toast I01 "+20 coins for a 7-day streak"; badge sheet I02 (P-BadgeSheet); Home contextual card "Your first weekly check-in is ready". **Not in the app:** N14 at the next allowed slot (in-app first, notifications.md G9).
4. **P-CheckIn:** up to 5 cards (PRD §9.6), ending with I04 "Protect your streak: a streak freeze costs 50 coins and covers one missed day." No countdown (plan §5.2).
5. **"Get a freeze"** → P-FreezeSheet → **Use 50 coins** (online only; at most 2 held, D6) → `freeze_purchased`. **Not now** → nothing else is asked; the freeze card shows once more on Home (I04) and then never again.
6. **Done** on the last card → +10 coins for the check-in (**Proposed**; SH has no check-in reward) → `checkin_completed`.
7. **Reminders declined at J1 step 21:** P-NotifPrime is offered once more after this check-in (**Proposed**), then never again; the user can still turn reminders on in P-Reminders.
8. **Every following week:** the check-in is generated for Sunday 7 pm (plan §2.4 Q3, **Proposed**); N14 unless the user opens it in the app first.

---

## J6. Money type unlocks

**Goal:** reveal the user's spending style once there is enough data (plan §4 stage 8; SH §12.7).

1. **Trigger:** nightly check finds ≥ 10 spends and ≥ 15 days since the first spend (SH §12.7 step 1; "15 days of data" read as days since the first spend, **Proposed**).
2. **System:** computes the type with the 7-step selection (SH §12.7), thresholds re-based on PaisaRoll buckets and kept in config (plan §2.3). `money_type_unlocked`.
3. **Next visit to Insights:** P-MoneyTypeReveal as a story card (plan §4 stage 8; conflict-log 107, C4). **Not in the app by 7 pm next day:** N16.
4. **P-MoneyTypeReveal:** type name, proof line, one "also" type (SH §12.7 step 7). Share → P-Share (type only, no amounts, plan §3 F).
5. **P-Insights:** money type card shows "So far this month" until salary day, when it locks for the monthly read (SH §12.7).
6. **Before unlock:** the card on P-Insights reads "Your money type unlocks after 10 spends" (SH §12.7 step 1).

---

## J7. Salary day: salary added, monthly read, level-up

**Goal:** close the month kindly, roll the plan over and show progress (plan §4 stage 9; Peak-End rule, plan §5.1 rule 6).

| # | Time | Who | What happens | Event / notification |
|---|---|---|---|---|
| 1 | 00:05 | Salary credit job | If the user logged at least one spend in the last 5 days: salary is added to the balance (SH §10.7). Salary day 29–31 in a short month = last day of the month (SH §10.7) | `salary_credited` (`added=true`) |
| 2 | 00:05 | Salary credit job | This cycle's planned set-asides (emergency fund, goals, investing) are reserved: they leave "Left until salary" until moved (SH §10.7 goal set-aside; PRD §6.2) | — |
| 3 | 00:10 | Cycle close job | Closes the cycle that ended: plan vs actual per bucket (plan §2.3); Roll closing = max(0, opening + contribution − Roll spend), excess recorded separately, never negative (PR-BRD §04; D5); money type locks (SH §12.7); first grade on the 4th salary day, against a full 3-cycle average (conflict-log 32) | `monthly_read_generated` |
| 4 | 00:10 | Cycle close job | New cycle's plan from the engine (salary changes made last cycle take effect now, J15). Identity recalculated on current answers and emergency-fund balance (PR-BRD §04 "Monthly close") | `assessment_recalculated` (`trigger=cycle_close`), `level_changed` |
| 5 | 01:00 | Coins job | Cycle coins: +50 if lifestyle stayed within plan without using the Roll (plan §2.3, replacing SH "wants within 30%"); +20 if the balance was never outdated in the cycle (SH §13.3) | `coins_earned` |
| 6 | 9:00 am | Dispatcher | One merged push for salary added + monthly read (+ level-up when it happened): notifications.md §3 merge rule. Push text has no amounts (G1, G2) | **N09 + N11** merged |
| 7 | On open | P-MonthlyRead | 5 story cards: headline → stats → plan check and Roll → report card (or "building your baseline" before the 4th salary day, conflict-log 32) → money type → ends on next month's milestone (plan §5.2; SH §12.9). Cards appear only with enough data (plan §5.2 Spotify Wrapped rule) | `monthly_read_opened`, `monthly_read_card_viewed`, `monthly_read_completed` |
| 8 | After the read | P-LevelUp | Only if the identity went up: the new arcs of the money rings fill (direction-ac.md §3.4, conflict-log 104); one success haptic; Reduce Motion → fade (plan §5.5) | `level_up_viewed` |
| 9 | After Done | I09 sheet | Done on the monthly read, when there is no level-up to show, or Done on P-LevelUp: the invite sheet can show, once per account (plan §4 stage 10; conflict-log 90). **Not now** closes it and carries on to step 10; the invite button → J9. When it isn't due, Done goes straight on | `referral_prompt_shown` |
| 10 | Done | P-Home | New cycle: ₹ a day, left until salary, cycle chip shows the new dates | — |

**Branches**
- **Level went down:** no P-LevelUp. Home shows I08 once: "Your level changed to {identity} because {reason}. Here's the way back." No celebration, no shame (plan §3 rule 5; **Proposed** copy).
- **Not enough data for a full read** (fewer than 10 spends, SH §12.6 min data): a short read with the cards that have data and "Log a few more spends next month for a fuller read" (plan §5.2).
- **Monthly read for an earlier month:** P-Insights → "Past months" → the month picker; read-only (conflict-log 107, C5).
- **First (partial) cycle:** amounts are not prorated (**Proposed**); the read says "Your first month was short, so this read covers {n} days."

---

## J8. Salary day: balance outdated

**Goal:** never add salary to a stale balance (SH §10.6–§10.7).

1. **00:05:** no spend in the last 5 days → salary **not** added; the balance is marked outdated (SH §10.7). Also outdated: balance 8+ days old with no entries (SH §10.6).
2. **9:00 am:** N10 "Update your balance to start the new month." merged with N11 if the read is ready (notifications.md §3).
3. **P-Home / P-Spends:** the money card is replaced by the outdated card I07: "Bank balance · Outdated · 8 days ago", greyed amount, "You haven't logged spends for 8 days, so we didn't add your salary." (SH §10.6). ₹ a day is hidden. `balance_outdated_shown`.
4. **P-Balance:** the user enters today's balance → the outdated state clears; the new cycle starts from it (SH §10.6). `balance_updated` (`was_outdated=true`).
5. **Coins:** the "balance never outdated" +20 is not awarded for the cycle (SH §13.3).
6. The monthly read still opens (J7 step 7); its stats use the logged entries only.

---

## J9. Referral: inviter and friend

**Goal:** let happy users invite friends, with fraud checks that work without PAN (plan D8, §2.3, §4 stage 10).

**Inviter**
1. **Entry:** I09 after the first peak moment (J7 step 9), P-Rewards "Invite friends", P-You. → **P-Referral**: the user's 8-character code (conflict-log 79), "Earn 100 coins when a friend finishes setting up. Up to 5 a month." (plan §2.3).
2. **Share:** WhatsApp or the system share sheet with the link `https://paisaroll.com/r/{CODE}` (W-02; the app's App Links use `/r/`, plan D17). `referral_link_shared`.
3. **Status list:** "Joined", "Finishing setup", "Rewarded", "Not eligible". **No friend names or numbers are shown** (**Proposed**, privacy). Invites are counted, never ranked (plan §3 rule 5: no leaderboards).

**Friend**
4. Taps the link → W-02 shows the code → Android: Play Store with the install referrer; iOS: App Store (no referrer on iOS).
5. Installs → J1 or J2. On **P-Consent**, the invite field is pre-filled from the Play Install Referrer (Android) and shown as "Invite code applied: {CODE}" (plan §3 B; WS3 brief). **iOS:** the friend types the code into the collapsible field (**Proposed**: no clipboard reading, to avoid the iOS paste prompt). `referral_code_applied`.
6. Invalid, expired or own code: "That code didn't work. You can carry on without it." Sign-up continues (**Proposed**).

**Qualification and reward (server)**
7. Friend's account created → `referral_signed_up` → N18 to the inviter ("A friend joined PaisaRoll with your invite.", no name).
8. Qualified when all hold (plan §2.3): the phone is new to PaisaRoll; the device is new; Play Integrity / App Attest passes; the friend finishes tracker setup. Then +100 coins to the inviter (at most 5 rewards a calendar month, plan §2.3) → N19. `referral_qualified`, `referral_rewarded`.
9. Third qualified friend → **Squad Builder** badge (plan §2.3; SH §13.6).
10. **Not qualified** (owner, 2026-12-14: split by certainty): a phone or device seen before is "Not eligible" at once, with a neutral reason ("This phone was already used with PaisaRoll"); a failed or missing attestation is held for support (admin review A-07) and counts as "Finishing setup" until decided. **Monthly cap reached** (owner, 2026-12-14): past the month's 5, a qualified friend pays nothing, now or later, shows as "Not eligible" and still counts for Squad Builder. Message: "You've earned this month's invite rewards. New ones count from {date}." (**Proposed**). `referral_rejected`.
11. The friend gets no coins in V1 (**Proposed**; plan §2.3 names only the inviter's reward). Phone and device hashes are kept after deletion only as long as needed for fraud checks (12 months, `compliance/dpdp.md` §12 L8, counsel to confirm).

---

## J10. Statement suggestion → upload → apply

**Goal:** fill gaps for users who log sparsely, without storing more than needed (plan §4 stage 11; SH §11.5–§11.7; Q6).

1. **Trigger (Home card I05):** tracker days 8–21 (weeks 2–3) and fewer than 4 of the last 7 days logged, at most once per 30 days (plan §4 stage 11; conflict-log 89). Lower priority than the monthly read, check-in and fresh start (§4 of this doc). `statement_suggestion_shown`.
2. **"Not now"** hides it for 30 days. **"Upload statement"** → **P-StmtUpload**. Also reachable from P-AddSheet any time (free while Plus is off, plan §2.3).
3. **P-StmtUpload:** pick a PDF with the system document picker (no photo-library access, plan §3 rule 8); optional PDF password ("Usually your customer ID or date of birth", SH §11.5); checklist; **statement tick**, required on every upload (consents.md §4.5). **Show my pattern**. `statement_upload_started`, `consent_given` (`statement_processing`).
4. **Parsing** (≤ 30 s target; WS5 limits, Q10): errors use the parser's own messages (`engineering/statement-parser.md` errors): wrong password, too short ("Upload at least 3 months"), not a PDF, too large, unreadable, unsupported layout. When the statement can't be read, the error carries **Add your spends by hand** → P-Entry (PRD §6.19). The file is never stored (SH §11.6; statement-parser.md "Memory only"). `statement_parsed` / `statement_failed`.
5. **P-StmtPattern:** average monthly spend, 6 monthly bars with the highest highlighted, where it goes (top 4 categories with ₹ and %), "We found" (salary + date, EMIs, subscriptions) (SH §11.7). Category averages are shown as **"Your usual spend"**, not as budgets (Q6, **Proposed**). Button: **Use this to set up my tracker**.
6. **P-StmtReview** ("Check what we found", plan §8 risks): one switch per item: salary amount and salary day; each bill; today's balance (only if the statement ended within 7 days, SH §11.6); and an optional tick, **off** by default, "Also add this cycle's spends" with a duplicate check against existing entries (**Proposed**). The plan itself is not changed (Q6).
7. **Apply:** turning on a salary that differs from the saved one first asks with the salary-change ConfirmSheet ("Change your salary?"); applied, it is a salary change (J15: identity now, plan from next salary day). Bills are created with `source=statement`. Past transactions are not stored as entries (**Proposed**, data minimisation; consents.md §4.5 open question). → P-Spends with a toast "Your tracker is set up from your statement." `statement_applied`.
8. **Later:** P-Privacy → "Statements you shared" → "Delete data from this statement" removes the bills and spends it created (consents.md §4.8–§4.9).

---

## J11. Returning user: reopen, session expiry, new phone

| Case | Flow | Source |
|---|---|---|
| A. Reopen with a valid session | P-Splash → P-Home. The access token (30 min) refreshes silently with the rotating refresh token. Home leads with I06 "what changed" | plan §3 B; plan §4 |
| B. Refresh token expired (30 days without use) | P-Splash → P-Welcome with "You've been logged out. Log in to carry on." → P-Phone → P-OTP → P-Home. Consents are not asked again unless a notice version changed | SH §4.4; consents.md §8 |
| C. New phone or reinstall | P-Intro (first launch on this install) → "I already have an account" → P-Phone → P-OTP → server revokes the old device's session (one active device) → N03 to the old phone → data pulls from the server → P-Home. No quiz, no consent, no name | SH §4.4; notifications.md N03 |
| D. The old phone, after case C | Next request gets 401 → P-Welcome with "You logged in on another phone." Its local database stays encrypted; if the same user logs back in here, unsynced entries resume syncing (and the other phone is logged out) | offline-sync §12 |
| E. Refresh-token reuse detected | All sessions revoked; P-Welcome "You've been logged out. Log in to carry on." (conflict-log 84) | plan §6 sessions (RFC 9700) |
| F. Early-access sign-up from the website | Joins the Android closed beta, installs, takes the quiz in the app (no web import) | plan D16 |
| G. Different person logs in on a shared phone | Previous user's local database deleted first | offline-sync §12 |

---

## J12. Offline use and sync

**Goal:** logging never waits for the network (SH §18.3; offline-sync §1).

1. **Works offline:** the quiz and reveal (engine on the phone), adding, editing and deleting spends and income, the "No spend today" marker (**Proposed**: offline-sync §1 lists entries only; the marker needs the same outbox, logged as a contract change), and reading cached Home, Spends, plan, goals, coins and streak (offline-sync §1).
2. **Needs the network:** OTP, consents, profile, quiz save, setup, creating, editing and deleting goals, taking money out of a goal, bills, balance updates, statement upload, coin redemption and freeze purchase, referrals, export and delete (offline-sync §1). These show "Needs internet" with the action disabled, never a silent failure. Adding money to a goal works offline: the deposit waits in the outbox and the goal shows "+₹500 · Waiting to sync" beside the saved amount until it syncs (conflict-log 103; offline-sync §1).
3. **Offline banner:** shown at the top of tab screens while offline (SH §18.3). `offline_banner_shown`.
4. **Add a spend offline:** saved to the encrypted outbox; the row shows "Waiting to sync"; ₹ a day and left until salary update locally (offline-sync §3, §10).
5. **Pending values:** coins show a separate "+N pending" chip; today's streak tick shows "saved on this phone, syncing"; a streak is never shown as broken while that day's entries are unsynced (offline-sync §10).
6. **Back online:** sync runs within 2 s (offline-sync §11) → toast I10 "All caught up. {n} spends synced." → server values replace predictions. `sync_completed`.
7. **Late sync:** an entry synced more than 48 h after it was saved counts for the streak on the day the server received it (offline-sync §9, **Proposed**). Entries dated in the cycle that just closed are accepted for 7 days after the close and update that cycle's plan vs actual; the money type and grade stay locked (offline-sync §9; conflict-log 63, decided).
8. **Log out with unsynced entries:** "N changes haven't synced yet. Logging out now removes them from this phone." (offline-sync §12, **Proposed**).

---

## J13. Account deletion (app and web)

**Goal:** deletion is easy, final and confirmed; available in the app and on the web (plan §3 G; Play policy, plan §8).

**In the app**
1. P-You → P-Privacy → **Delete my account** → P-Delete: what is deleted, what is kept by law (consent logs; SH §14.2; consents.md §6), and that it can't be undone.
2. Unsynced entries warning if the outbox isn't empty (offline-sync §12).
3. OTP to the registered number (fresh OTP for delete, plan §6 sessions) → final ConfirmSheet "Delete my account" / "Keep my account".
4. **System:** account switched off at once and all sessions revoked. Signing in with the same number within 30 days offers **Keep my account**, which cancels the deletion; personal data is erased on day 30 (SH §14.2; plan §3 G; conflict-log 62). SMS confirmation N05. `deletion_requested`.
5. App → P-Welcome with "Your account will be deleted on {date}. Sign in before then to keep it." Local database wiped (conflict-log 62).

**On the web (W-01)**
6. `paisaroll.com/delete-account` (**Proposed** path) → phone → OTP → same confirmation → same system steps; `source=web`.

**Other routes**
- Withdrawing a required consent (`terms_privacy`, `account_updates`) in P-Privacy shows "These are needed to run your account. To stop them, delete your account." → P-Delete (consents.md §4.9).
- Under-18 found on an existing account → J20.
- Coins are forfeited; they have no cash value (plan §3 rule 7).

---

## J14. Data export

1. P-Privacy → **Download my data** → P-Export → OTP (plan §6) → "We'll have it ready within 72 hours." (SH §14.2). `export_requested`.
2. Job builds the file (profile, answers, assessments without the internal score, entries, goals, bills, coins ledger, consent history: consents.md §6 "In the export").
3. N04 push when ready → P-Export shows **Download** for 7 days (**Proposed**), delivered in the app, not by email (consents.md §4.8). `export_ready`, `export_downloaded`.
4. One active request at a time; a second tap shows the status (**Proposed**).
5. The export never includes the numeric score (plan §3 rule 1); it includes the inputs, identity and plan and explains the assessment in words (`compliance/dpdp.md` §12 L7, counsel to confirm).

---

## J15. Changing plan inputs or salary; level changes

**Goal:** answers live in one place and edits recalculate (plan §4 anti-repetition; PR-BRD §04 triggers).

1. **Entry:** P-You → "Plan inputs" → **P-PlanInputs**: list of the 5 quiz steps with current answers; tap one → the same step component, pre-filled.
2. **Save:** summary sheet "Here's what changed": identity, plan lines, milestone. Recalculation triggers (PR-BRD §04): salary change, rent/loan/insurance change, expense change, unknown resolved. `plan_inputs_saved`, `assessment_recalculated`.
3. **Salary changed** (here, in P-Setup edit or from a statement): identity updates now; the plan and the tracker's salary credit change from the next salary day (SH §10.7 edge cases "changing salary applies from the next salary day"; **Proposed** split).
4. **Level went up** → P-LevelUp. **Level went down** → I08 once on Home (J7 branch).
5. **Age changed to under 18** → J20.
6. **Offline:** saving is blocked with "Needs internet" (offline-sync §1 "quiz save").

---

## J16. Goal: deposits, milestones, achieved, reversal

1. **Create:** P-Goals → **New goal** → P-GoalEdit: tile (New phone, Trip, Emergency fund, Bike, Wedding, Education, SH §10.2; plus Custom, **Proposed**), target ₹500–₹50,00,000, by when 3 / 6 / 12 months or a date, "Save every month" card ((target − saved) ÷ months left; "about ₹X a day" = monthly ÷ 30) (SH §10.2). Up to 5 custom goals plus the emergency fund (SH §11.3 Plus limit, free while Plus is off, plan §2.3). `goal_created`.
2. **Deposit:** P-GoalDetail → **Add money** → P-Deposit. Offline, the deposit waits in the outbox and syncs later (conflict-log 103; offline-sync §1); taking money out still needs internet. Goal deposits move money out of the spending balance (PRD §6.2). `goal_deposit_added`.
3. **Milestones** 25 / 50 / 75 / 100 % (plan §3 D): in-app celebration sheet; +25 coins each at 25/50/75 (SH §13.3) if the target is ≥ ₹2,000 (**Proposed**, extending SH §13.4's target rule to milestone coins). Background milestone (e.g. a synced deposit) → N15.
4. **Achieved (100 %):** +250 coins only if: goal ≥ 30 days old, target ≥ ₹2,000, ≥ 4 separate deposits, balance updated in the last 7 days (SH §13.4; "and ≥ goal amount" dropped because deposits leave the spending balance, **Proposed**); at most one achieved-goal reward a month (SH §13.3). Goal Achiever badge (plan §3 E).
5. **Reversal:** goal deleted or target lowered within 30 days after a reward → the coins still unspent are reversed (SH §13.4); coins already spent aren't taken back and the balance never goes below zero (conflict-log 34). Coin history shows a plain note: "Reversed: goal target lowered". `coins_reversed`.
6. **Emergency fund goal:** feeds the identity. Each EF deposit recalculates; a level-up outside salary day shows P-LevelUp in the app or N20 if it happened in the background (notifications.md N20).
7. **Take money out:** P-Deposit in "take out" mode; no shame copy; milestones already passed stay passed (**Proposed**).

---

## J17. Bill reminder → mark paid

1. **Create:** P-Bills → **Add** → P-BillEdit: name, amount, due day, repeat monthly, category (SH §11.4); or from P-EMI "Add as an EMI reminder", P-StmtReview, or the quiz's loans/EMIs answer prompt (**Proposed**). `bill_added`.
2. **Reminders:** N07 two days before and N08 on the due day, 10:00 am (SH §11.4; plan §6 job). No amount in the push (notifications.md G2, **Proposed**).
3. **Mark paid** (P-Bills or the push) → creates a spend in the bill's category (SH §11.4), editable before save. Credit-card bill → asks "Did you add these card spends one by one?": **Yes** records a `card_bill_payment` that is neither a spend nor a second balance deduction; **No** adds the amount as one spend (PR-BRD §05 "count underlying purchases once"; categories.md §8, **Proposed**). `bill_marked_paid`.
4. **Unpaid bills due before the next salary** reduce "Left until salary" (SH §10.7, free while Plus is off).

---

## J18. Missed day: freeze used, or a fresh start

1. **01:00 job** finds a missed IST day (no entry, no marker).
2. **Freeze held** → used automatically (D6): the streak is kept but the frozen day doesn't add to it (**Proposed**). N13 at 9 am: "We used a streak freeze for yesterday. Your {n}-day streak is safe." `streak_frozen`.
3. **No freeze** → streak resets. **No push about a broken streak** (notifications.md). Next open: Home card I03 "New day, fresh start. Log one spend to begin a new streak." (plan §5.2). No repair, no purchase offer on this card (D6; plan §5.7 rule 12). `streak_reset`.
4. **Late entry for the missed day** synced within 48 h: the freeze is returned or the streak restored (offline-sync §10).
5. **Backdating** an entry to a missed day never repairs a streak (offline-sync §9; D6).

---

## J19. Voice/text entry with a correction

1. **P-Home add bar** → types "Lunch 250, auto 80" or taps the mic (OS speech recognition on the phone; audio never leaves it, consents.md §2). Mic permission asked on first tap only.
2. **Parse** (rules only, D7): split on comma, "and", new line; number = amount; words → category (SH §11.3; categories.md §9). Shows "PaisaRoll understood" list with a category chip per item and "Left until salary after this" (SH §11.3). `text_parsed`.
3. The user changes "auto" from Other to Travel → **first correction ever** → parser-improvement prompt (consents.md §4.4): **Allow** / **No thanks**, shown once. `consent_given` (`parser_improvement`) if allowed.
4. **Save 2 spends** → toast. Unlimited voice/text entries while Plus is off (plan §2.3). `parse_saved`.
5. **Can't read it:** "We couldn't read an amount. Try 'Lunch 250'." with the text kept. **Mic denied:** typing still works; a link opens settings.

---

## J20. Under-18 block

1. **P-Quiz1** age under 18 → "PaisaRoll is for people 18 and over." The draft is cleared; no account can be created from it (plan §2.3; consents.md §9).
2. **P-Consent** without the 18+ tick → button stays disabled (consents.md §9).
3. **Existing account** whose age is later edited to under 18 → the account is blocked and deletion starts, with a support route if it was a typo (consents.md §9, **Proposed**).

---

## 2. Anti-repetition rules (plan §4) and how they apply

| # | Rule (plan §4) | How V1 applies it |
|---|---|---|
| AR1 | One source of truth per answer (`financial_profile`) | Salary, salary day, expenses, insurance, emergency fund and investments are each stored once. P-Setup, P-PlanInputs, the quiz retake and statement apply all read and write the same fields. A field that already has a value is pre-filled and labelled "From your setup" / "From your quiz" |
| AR2 | No question is ever asked twice (plan §4 stage 3; WCAG 3.3.7) | Setup asks salary only on the skip path; the quiz then pre-fills it. Login on a new phone asks nothing but the OTP. Consents are asked again only on a MAJOR notice version change (consents.md §5) |
| AR3 | Each return visit leads with what changed since the last visit | I06 line on Home. Nothing changed → no line (never "Nothing new") |
| AR4 | One primary action per screen | Each screen in `screens.md` has one filled primary Button; others are secondary or text links |
| AR5 | Insights never repeat back-to-back | Micro-insights and insight tiles: never the same `insight_code` on consecutive days or cycles (SH §12.6); per-insight cooldown in config (**Proposed** 7 days) |
| AR6 | Celebrate saving behaviour, never spending | Celebrations only for goal milestones, emergency-fund progress, streaks, no-spend days, level-ups, check-ins. Never for adding a spend or for spend totals (plan §5.7 rule 1) |
| AR7 | Each stage unlocks something new (plan §4 title) | Unlock order is fixed: identity → account → tracker + goal → streak + coins → check-in + freeze → money type → monthly read + grade → referrals → statement suggestion |
| AR8 | One-time moments are one-time | Intro, analytics card, reminders pre-prompt (+ one retry, J5), parser-improvement prompt, money type reveal, first check-in, I09 invite prompt and I04 freeze intro each show once; their "seen" flags are stored on the server so a new phone doesn't repeat them (**Proposed**) |

## 3. Notification rules (plan §4) and how they apply

Full catalogue and global rules G1–G14 are in `notifications.md`. Summary:

| # | Rule (plan §4) | Applied as |
|---|---|---|
| NR1 | Quiet hours 10 pm – 8 am | Nothing but OTP (and **Proposed** N03) is sent in quiet hours; due messages move to 8:00–8:15 am if still relevant (G3) |
| NR2 | At most 2 non-transactional pushes a day | Class N cap per IST day; priority order decides which two (notifications.md §1.2) |
| NR3 | No nudge once the user has already acted | N12 skipped after any entry or marker today; N14 skipped once opened; I05 hidden after upload (G5) |
| NR4 | Copy variants rotate | Least-recently-used variant per user (G6) |
| NR5 | Push text never contains balance or salary | And no rupee amounts at all (G1, G2 **Proposed**) |
| NR6 | Permission asked in context | After the first spend, never at launch (plan §4 stage 5; G13) |
| NR7 | In-app first | If the user is in the app, show the toast/card/sheet and skip the push (G9) |

## 4. Home contextual card: one at a time

Home has one contextual card slot (plan §5.2 "a few glanceable modules"; AR4). When several are due, the highest wins; the rest wait for a later visit (**Proposed** order):

| Priority | Card | Shown until |
|---|---|---|
| 1 | Monthly read ready (salary day) | Opened, or 7 days |
| 2 | Weekly check-in ready | Opened, or the next check-in |
| 3 | Fresh start (I03) | First entry of the new streak |
| 4 | Level changed down (I08) | Seen once |
| 5 | Freeze intro (I04) | Seen once on Home |
| 6 | Invite friends (after a peak, if the I09 sheet was dismissed) | Seen once |
| 7 | Statement suggestion (I05) | Tapped or dismissed; then 30 days |
| 8 | Otherwise: today's micro-insight | Next day |

The "Find your money level" card (skip path) and the tracker setup card are not in this slot: they are persistent modules until done (plan D2; SH §5 tracker card).
