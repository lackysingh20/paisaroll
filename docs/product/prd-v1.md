# PaisaRoll V1: Product Requirements Document

> Status: V1 product spec, built from the approved master plan (2026-12-05). Engineering sessions build from this document. Every rule cites its source. A default that no source defines is marked **Proposed — needs business sign-off** and listed in §16 (Open questions).
>
> Companion docs: `screens.md` (every screen, route, states), `journeys.md` (end-to-end flows), `categories.md` (categories, buckets, Roll rule, parser hints), `notifications.md` (every push/SMS/in-app message), `events.md` (analytics), `copy-style.md` (voice, banned words, disclaimers DIS-1…DIS-12).

## 0. Map of this document

| §   | Content                                                                          | Plan §3 area | Owner workstreams (plan §10)                                                          |
| --- | -------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------- |
| 1   | Purpose, sources, precedence                                                     | —            | —                                                                                     |
| 2   | Scope: in, off, Phase 2 hooks                                                    | —            | —                                                                                     |
| 3   | Global requirements (apply to every screen)                                      | —            | All                                                                                   |
| 4   | Assessment: intro, quiz, reveal, plan, level                                     | A            | **WS7** mobile · WS6 assessment/plan API · WS1 engine                                 |
| 5   | Account: phone, OTP, consent, name, sessions                                     | B            | **WS3** mobile · WS2 auth/consents                                                    |
| 6   | Tracker: Home, setup, spends, voice, balance, statements, bills                  | C            | **WS7** (Home, setup, first spend) · **WS8** (Spends and the rest) · WS6 · WS5 parser |
| 7   | Goals                                                                            | D            | **WS8** · WS6                                                                         |
| 8   | Insights: plan vs actual, money type, grade, day map, monthly read               | F            | **WS8** · WS6                                                                         |
| 9   | Habits and rewards: streaks, freezes, coins, badges, themes, check-in, referrals | E            | **WS8** · WS6                                                                         |
| 10  | You: profile, reminders, privacy, export, delete, help, legal                    | G            | **WS8** · WS2                                                                         |
| 11  | Tools: EMI calculator                                                            | H            | **WS8** · WS1                                                                         |
| 12  | Platform: bootstrap, config, Plus (off), Phase 2 hooks, push, offline, analytics | J            | **WS3** · WS2 · WS6 · WS4                                                             |
| 13  | Admin console                                                                    | I            | **WS10**                                                                              |
| 14  | Cross-feature rules and config keys                                              | —            | All                                                                                   |
| 15  | Conflicts resolved in this PRD                                                   | —            | —                                                                                     |
| 16  | Open questions                                                                   | —            | Business                                                                              |

## 1. Purpose, sources and precedence

**One line.** PaisaRoll turns a monthly salary into a plan, a level and a daily habit (plan §3).

**Users.** Salaried Indians, mostly 21–35 (18–60 supported), earning ₹15k to ₹1L+ in hand; first or second job; UPI-native; mostly Android, often mid- and low-end phones (plan §3).

**Source abbreviations used in citations**

| Code     | Source                                                                       |
| -------- | ---------------------------------------------------------------------------- |
| plan     | `docs/plans/master-plan.md` (decisions C1–C9, D1–D20, §2.3 derived rules)    |
| PR-BRD   | `docs/business/source/PaisaRoll_V1_BRD.docx` (3 Dec 2026), sections 01–08    |
| PR-ID    | `PaisaRoll_V1_Financial_Identity.md` (identity names, caps)                  |
| PR-BR    | `PaisaRoll_Bridge_Story_Logic.docx` (planks, obstacles)                      |
| PR-XLSX  | `PaisaRoll_V1_Master_and_Tests.xlsx` (cities, age bands, anchors, scenarios) |
| site     | live paisaroll.com quiz and engine                                           |
| site65   | Shugyo website v6.5                                                          |
| SH       | Shugyo BRD (section numbers)                                                 |
| SJ       | Shugyo App Journeys (page numbers)                                           |
| Q / CL   | `docs/business/open-questions.md` / `conflict-log.md` (row numbers)          |
| consents | `docs/compliance/consents.md`                                                |
| sync     | `docs/engineering/offline-sync.md`                                           |
| parser   | `docs/engineering/statement-parser.md`                                       |

**Precedence** (plan C2): PaisaRoll docs (3 Dec) > paisaroll.com > Shugyo site v6.5 > Shugyo BRD/Journeys. The owner's decisions in plan §2 override all of them. Where PR-BRD and PR-ID are silent on an engine rule, the live paisaroll.com engine is the reference (Q2; Q9; CL 31).

## 2. Scope

### 2.1 In V1 (plan §3, C3, C4)

| Area                | Contents                                                                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Assessment       | 5-step quiz (slider + amount box, "Not sure" everywhere, skippable) → identity + ladder → monthly plan (Essentials · Emergency · Lifestyle · Monthly Roll · Investing) → what you might be missing → top-3 next steps → milestone + ETA; provisional results; recalculation |
| B. Account          | Phone OTP (SMS, WhatsApp fallback), required consents, name, optional email, optional invite code, one active device                                                                                                                                                        |
| C. Tracker          | Setup, ₹ a day, left until salary, outdated state, salary credit, manual add, voice/text add (rules only), income, balance update, statement upload → pattern → setup, bills & EMI reminders, offline add, category → bucket roll-up, D5 Roll rule                          |
| D. Goals            | Emergency fund system goal + custom goals, deposits, milestones, reward anti-fraud                                                                                                                                                                                          |
| E. Habits & rewards | Strict streak + coin-bought freeze, daily reminder, weekly check-in, coins, badges, themes, referrals                                                                                                                                                                       |
| F. Insights         | Plan vs actual by bucket, money type, report grade, insight tiles, day map, monthly read, level-up moments                                                                                                                                                                  |
| G. You              | Profile, plan inputs, salary and salary date, reminders, haptics, theme follows phone, privacy and consents, export, deletion (app + web), help                                                                                                                             |
| H. Tools            | EMI calculator (loan button hidden)                                                                                                                                                                                                                                         |
| I. Admin            | Support lookup (masked), session revoke, OTP unlock, privacy queue, coin adjustments, referral review, config, content, audit, roles                                                                                                                                        |
| J. Platform         | Remote config, Plus plumbing (off), partner adapter interfaces, PII-free analytics, push, accessibility, offline, light + dark                                                                                                                                              |

### 2.2 Built but off

1. **Plus** (₹99/month, ₹599/year) is built on store billing through RevenueCat behind `plus_enabled = false` (plan C5). While it is off, **every feature is free** to every user: statement upload, unlimited voice/text entries, up to 5 goals, bill reminders, full analytics, monthly read (plan §2.3; CL 9–10). No PLUS tags, locks or upsells appear anywhere (§12.3).
2. Plus auto-renews through the stores when it is switched on (plan §2.3; CL 8).

### 2.3 Phase 2 (hooks only in V1)

Loans (LSP/NBFC), bureau credit score, credit-card offers, ₹10/₹49 memberships (plan C6; CL 11–12). V1 builds the data model, consent types (defined, unused: consents §4.7), flags (off) and adapter interfaces (`CreditBureauAdapter`, `LenderAdapter`, `CardOffersAdapter`) only (plan §6). No screen, card, banner, tile or copy mentions loans, scores or cards. Partner products, when they come, appear only after 3 months of saving and are clearly labelled (plan §3 rule 9).

### 2.4 Not in V1 (plan §3)

Plus switched on, Hindi UI, web-quiz import (early-access users retake the quiz, D16), AI parsing (D7), Account Aggregator, Truecaller login, reading SMS, app lock (SH §4.4 "later"), sending marketing messages (the optional opt-in is collected from V1, but nothing promotional is sent: consents §4.6; conflict-log 64).

## 3. Global requirements

### 3.1 Non-negotiable product rules (plan §3)

| #   | Rule                                                                                                                                          | What it means in every screen and API                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Never show a numeric score, weight, threshold, rank or numeric level. The API never returns the score                                         | Identity names, ladder position and the money rings only. The rings never show "12 of 20" or "ring 3" (direction-ac.md §2 rule 4). Screen-reader text is words only (plan §5.2). Exports exclude the score (J14)      |
| R2  | Unknown is not zero                                                                                                                           | "Not sure" is stored as `unknown`; results become provisional (§4.10)                                                                                                                                                 |
| R3  | Most restrictive cap wins; income alone never decides identity; classify on the unrounded score                                               | Engine rule (PR-ID §3); no UI ever implies income sets the level                                                                                                                                                      |
| R4  | Money is integer paise; shown as rounded ₹ with Indian grouping; plan and actual stored separately; a planned investment never counts as done | §3.5 formatting                                                                                                                                                                                                       |
| R5  | Positive, plain language: no shame, comparisons, leaderboards or false urgency                                                                | `copy-style.md` §1, §6; CCPA dark patterns (plan §5.1 rule 9)                                                                                                                                                         |
| R6  | Never name a security, fund, insurer or policy; disclaimers stay visible                                                                      | DIS-1…DIS-12 (`copy-style.md` §7); next steps say "health cover", never a brand                                                                                                                                       |
| R7  | Coins have no cash value, can't be bought, closed loop, never linked to loans; freezes cost coins only                                        | §9.9                                                                                                                                                                                                                  |
| R8  | Never ask for net-banking passwords, card PINs or UPI PINs; no SMS, contacts or photo-library access                                          | Statement PDF password is the file's password, never saved (consents §4.5). PDFs are picked with the system document picker. OTP is read by SMS Retriever / iOS one-time code, which need no SMS permission (SH §4.2) |
| R9  | Partner products Phase 2 only, after 3 months of saving, labelled                                                                             | §2.3                                                                                                                                                                                                                  |

### 3.2 Standard states (plan §4 navigation; `screens.md` legend)

| State       | Requirement                                                                                                                                                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty       | Says what will appear and offers one action (plan §5.2; NN/g). Copy pattern: `copy-style.md` §9.3                                                                                                                                         |
| Loading     | Skeleton on first load of a screen with server data; never a blank screen or spinner-only page for more than 300 ms (**Proposed** threshold). Cached data shows immediately with a quiet refresh                                          |
| Error       | Inline message saying what happened and what to do, with Retry; user input is kept (`copy-style.md` §9.2). Server messages from the API error catalogue are shown as is only when marked user-facing (parser errors are, parser "Errors") |
| Offline     | Cached content + offline banner (SH §18.3). Offline-capable actions per sync §1 (entries, quiz, reveal). Every other action is disabled with "Needs internet", never a silent failure                                                     |
| Provisional | Provisional chip + DIS-5 wherever an identity, plan line or milestone built on unknowns is shown (plan §3 rule 2)                                                                                                                         |
| Dark        | Follows the phone setting (D8); every screen, chart and illustration has a dark variant; tokens per plan §5.3                                                                                                                             |

### 3.3 Accessibility and motion (plan §5.1 rule 11, §5.5, §5.6)

1. WCAG 2.2 AA in both themes: text contrast 4.5:1, large text and UI 3:1.
2. Touch targets ≥ 44 pt (iOS) / 48 dp (Android).
3. Text scales to 200% without loss; only share cards cap scaling (plan §5.4). SH's "1.3×" and "one page, no scroll" rules are superseded (§15).
4. Every amount is read as words by TalkBack/VoiceOver ("one lakh rupees"). Every chart has a title and an accessibility label describing it in words (plan §5.1 rule 10).
5. Colour is never the only signal; charts use labels or patterns (plan §5.2 "Charts").
6. Reduce Motion swaps movement for fades and is listened to live (plan §5.5).
7. Haptics follow the plan §5.5 map, are optional (toggle in P-You) and never the only signal.
8. Sliders always have a typed path and the track is tappable (WCAG 2.5.7; plan §5.2).

### 3.4 Performance and platform (SH §18.3; plan §5.2, §6)

| Item             | Target                                                                          |
| ---------------- | ------------------------------------------------------------------------------- |
| Platforms        | Android 8+ (API 26+) (SH §18.3); iOS version floor set by Expo SDK 58 (plan §6) |
| App size         | < 30 MB; art ≤ ~4 MB (SH §18.3; plan §5.8)                                      |
| Cold start       | < 2 s on mid-range phones (SH §18.3)                                            |
| Screen load      | < 1 s (SH §18.3)                                                                |
| Saving a spend   | Responds within 400 ms (Doherty threshold, plan §5.2)                           |
| Reveal staging   | ≤ 2 s total, tap to skip (plan §5.2)                                            |
| Statement parse  | ≤ 30 s end to end (**Proposed**; parser limit 20 s, Q10)                        |
| API availability | 99.5% monthly for core APIs (SH §18.3)                                          |

### 3.5 Money, numbers and dates (plan §3 rule 4, §5.4; `copy-style.md` §8)

1. Stored as integer paise (`bigint`). Calculations at paise precision; display rounds to the nearest rupee (PR-BRD §05).
2. Display: `₹1,00,000` (Indian grouping) with tabular figures. Compact form (`₹1.2L`, `₹2.5Cr`) only on chart axes and chips where space is short (**Proposed**); never on share cards, which show no amounts (plan §3 F; §8.10). The engine's own INR formatter is used, never `Intl` compact (plan §5.4).
3. Amount inputs format as you type and accept digits only; no decimals in V1 (**Proposed**: SH ranges are whole rupees).
4. Dates are IST (Asia/Kolkata). Cycle labels: "1–30 Nov" (SH §10.3). Relative times: "Updated 2 hours ago".
5. Percentages appear only for the user's own spending shares and goal progress (SH §12), never as a score.

### 3.6 Language and copy (D10; `copy-style.md`)

English with Hinglish touches; every string externalised to per-feature i18n files and Hindi-ready (D10; plan §10 protocol). Identity names and taglines exactly as PR-ID §2. Banned words and patterns: `copy-style.md` §6.

### 3.7 Security on screens (SH §18.2; WS3 brief)

1. OTP screens (P-OTP, OTP step of P-PhoneChange, P-Export, P-Delete) block screenshots on Android (`FLAG_SECURE`) and iOS (`expo-screen-capture`; `apps/mobile/src/app/(auth)/otp.tsx`). The iOS app switcher shows them blurred (conflict-log 107, M9; `apps/mobile/src/core/auth/hide-code.ts`).
2. Rooted Android phones: warn only (P-RootWarning, SH §18.2). Android only, from Play Integrity; not built yet, because it needs device attestation (conflict-log 107, C12, C13 and E16).
3. Certificate pinning; TLS 1.2+ (SH §18.2; plan §6).
4. Never log OTPs, tokens, passwords, statement contents or exact amounts in analytics (events.md §3).

### 3.8 Navigation (plan §4)

1. Four native tabs: **Home · Spends · Goals · You** (Expo Router native tabs; system tab bar on iOS 26).
2. Add bar (voice + text) on Home and Spends.
3. Full-screen flows hide the tab bar: intro, auth, quiz, reveal, level-up, setup, monthly read, check-in.
4. Insights live inside Spends as a segment (Activity · Insights) (**Proposed**: plan §4 has 4 tabs and no Insights tab; SH §10 put Expenses and Analytics side by side).
5. Rewards opens from the Home coin pill and P-You (SH §5 coin pill → S-Coins).
6. Every push deep-links to its exact screen (notifications.md G8). Deep-link scheme `paisaroll://` (D20 app id `com.paisaroll.app`).

---

## 4. Area A: Assessment (intro, quiz, reveal, plan, level)

**Owner:** WS7 (screens) · WS6 (`/profile/financial`, `/assessment`, `/plan`) · WS1 (`@paisaroll/engine`). **Journeys:** J1, J2, J3, J7, J15, J20.

### 4.1 Goal and user stories

**Goal.** In under 3 minutes, turn five answers into a money identity, a monthly plan, what the user might be missing, three next steps and the next milestone, without showing any score (plan §3 A; PR-ID §1; PR-BRD §01).

| #     | As a…                           | I want…                                            | So that…                                                                        |
| ----- | ------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| A-US1 | new user                        | to answer a few quick questions without signing up | I can see what PaisaRoll gives me before sharing my number (plan §4 stages 1–3) |
| A-US2 | user who doesn't know an amount | to say "Not sure"                                  | I'm not forced to guess and my result is honest (D1; plan §3 rule 2)            |
| A-US3 | user                            | to type an exact amount as well as slide           | my salary is right to the rupee (D1; plan §5.1 rule 3)                          |
| A-US4 | user                            | to see who I am financially and why                | I understand my starting point (PR-ID §4)                                       |
| A-US5 | user                            | a plan in rupees for my salary                     | I know what to set aside each month (PR-BRD §03)                                |
| A-US6 | user                            | the next milestone and how long it takes           | I have one clear target (plan §4 stage 2)                                       |
| A-US7 | user in a hurry                 | to skip the quiz and come back later               | I can start tracking now (D2)                                                   |
| A-US8 | user whose life changed         | to edit my answers                                 | my plan and level stay right (PR-BRD §04; PR-ID §4)                             |

### 4.2 P-Intro and P-Welcome

**P-Intro** (first launch only, plan §4 stage 0)

| Element                                   | Rule                                                                                                                                                     | Source               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 3 StoryCards                              | Titles "Salary aayi", "Salary gayi", "Let's roll"; one short line each (**Proposed** copy in `copy-style.md` §5); swipe or tap to advance; progress dots | plan §4 stage 0      |
| Skip (top right)                          | Jumps to card 3                                                                                                                                          | plan §4 "skippable"  |
| **Find my money level** (primary, card 3) | → P-Quiz1                                                                                                                                                | plan §4 stage 1      |
| Do it later (secondary)                   | → P-Phone (skip path, J2)                                                                                                                                | D2                   |
| I already have an account (link)          | → P-Phone in log-in mode                                                                                                                                 | SH §4.1              |
| Shown once                                | Flag stored on the device; a reinstall shows it again                                                                                                    | plan §4 "shown once" |

**P-Welcome** (no session, intro already seen): logo, one-line promise (**Proposed**: "Your salary, planned. Every month."), **Find my money level**, **I already have an account**, Do it later. Banner variants: "You logged in on another phone", "Your account will be deleted on {date}. Sign in before then to keep it." (conflict-log 62), "You've been logged out. Log in to carry on." (J11, J13).

### 4.3 Quiz (P-Quiz1 … P-Quiz5)

**Common rules** (plan §5.1, §5.2; D1)

1. One theme per screen, "Step N of 5" (StepProgress), Back keeps answers.
2. Amount questions use AmountInput (Quiz): label above; slider with coarse, non-linear steps; tapping the box opens the numeric keypad and formats as you type (₹1,00,000); the track is tappable.
3. **No pre-filled amounts.** Untouched questions are empty. **Next** stays disabled until every required question has an answer or "Not sure".
4. "Not sure" is a chip on every question and is stored as `unknown`, never ₹0 (plan §5.1 rule 2). "Nothing yet" / "None" is a real ₹0 and is different from "Not sure".
5. Optional questions say "(optional)". Validation runs when the user leaves a field (plan §5.2).
6. Each screen says in one line why it asks (plan §5.1 rule 4).
7. "Do it later" text link on every step (D2) → J2. Answers given so far are kept and pre-fill later (plan §4 skip path).
8. Answers are kept on the phone only (encrypted local storage) until the account is created (consents §3). The draft expires after 30 days (**Proposed**).
9. Signed-in users (retake or skip path) see known answers pre-filled and labelled "From your setup" or "From your quiz" (plan §4 anti-repetition; WCAG 3.3.7).

**Slider steps (owner, 2026-12-10, conflict-log 71):** the same scales as paisaroll.com's quiz (`levelquiz.js`), kept in one config table. The slider offers only these values.

| Field                                                               | Range and step                                                                                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Salary                                                              | ₹5,000–₹1,00,000 in ₹1,000 · ₹1,00,000–₹2,00,000 in ₹2,500 · ₹2,00,000–₹5,00,000 in ₹10,000 · ₹5,00,000–₹10,00,000 in ₹25,000 |
| Spends (Home & bills, Daily needs, Family, Loans & EMIs, Lifestyle) | ₹0–₹50,000 in ₹500 · ₹50,000–₹1,00,000 in ₹1,000 · ₹1,00,000–₹3,00,000 in ₹5,000                                              |
| Additional income                                                   | ₹0–₹50,000 in ₹500 · ₹50,000–₹2,00,000 in ₹2,500                                                                              |
| Insurance premium                                                   | ₹0–₹10,000 in ₹100 · ₹10,000–₹30,000 in ₹500                                                                                  |
| Emergency fund                                                      | ₹0–₹1,00,000 in ₹1,000 · ₹1,00,000–₹10,00,000 in ₹10,000 · ₹10,00,000–₹50,00,000 in ₹50,000                                   |
| Investments                                                         | ₹0–₹25,000 in ₹250 · ₹25,000–₹1,00,000 in ₹1,000 · ₹1,00,000–₹3,00,000 in ₹5,000                                              |

The amount box accepts any whole rupee up to ₹10,00,000 a month, or ₹10,00,00,000 for the emergency fund (**Proposed**). Age is a number box, not a slider (conflict-log 72).

**P-Quiz1: Let's get to know you** (PR-BRD §01 screen 1; plan §5.2 order: easy before sensitive)

| Element                         | Type                                                       | Rule                                                                                                                                                                                                                                                                             | Source                             |
| ------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Age                             | TextField (numeric, 2–3 digits) + "Prefer not to say" chip | 18–100 accepted (owner, 2026-12-10, conflict-log 72). Under 18 → block (§4.10 rule 12, J20). Over 60 → allowed, benchmarks flagged "unsupported reference" (DIS-7). "Prefer not to say" → unknown → provisional                                                                  | plan §2.3; PR-BRD §02; consents §9 |
| City                            | Chip list, single select                                   | The 15 workbook cities (Mumbai, Bengaluru, Pune, Delhi, Hyderabad, Chennai, Kolkata, Jaipur, Nagpur, Surat, Indore, Lucknow, Ajmer, Satara, Rewa) + "Other city". "Other city" is the fallback instead of "Not sure" (**Proposed**) and makes the result provisional (Q9 WS1-12) | PR-XLSX "City factors"; site       |
| Monthly in-hand salary          | AmountInput (Quiz) + "Not sure"                            | ₹1,000–₹10,00,000. Helper: "What reaches your bank each month, after tax and PF" (**Proposed**). Unknown salary → no plan amounts (Q9 WS1-11)                                                                                                                                    | SH §10.1; PR-BRD §02               |
| Other regular income (optional) | AmountInput (Quiz)                                         | Shown separately on the plan; not used in V1 targets                                                                                                                                                                                                                             | PR-BRD §02                         |
| Next                            | Button                                                     | Enabled when age, city and salary are answered                                                                                                                                                                                                                                   | plan §5.2                          |

**P-Quiz2: Where does your money go?** (PR-BRD §01 screen 2)

| Element      | Rule                                                                                                                                                                                           | Source                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Home & bills | Rent or home-loan EMI, electricity, internet, mobile recharge, maintenance. If the home is owned with a loan, its EMI goes here, not under loans (**Proposed** helper; avoids double counting) | PR-BRD §02 "with ownership, shift rent to actual mortgage EMI" |
| Daily needs  | Groceries, commute, medicines (**Proposed** helper)                                                                                                                                            | PR-BRD §02                                                     |
| Family       | Money sent home or spent on family                                                                                                                                                             | PR-BRD §01                                                     |
| Loans & EMIs | Other loan and card EMIs. "None" = ₹0 = no EMI allocation                                                                                                                                      | PR-BRD §02 "No loan means no EMI allocation"                   |
| Lifestyle    | Eating out, shopping, trips, subscriptions                                                                                                                                                     | PR-BRD §01; conflict-log 61                                    |
| Live bar     | "₹28,500 of ₹50,000 spent · ₹21,500 left"; over salary: "₹55,000 of ₹50,000 spent · ₹5,000 more than your salary" in ink, no red alarm; salary unknown: total only                             | plan §4 stage 1; plan §3 rule 5                                |
| Each field   | Amount or "None" or "Not sure"                                                                                                                                                                 | D1                                                             |

**P-Quiz3: Insurance** (PR-BRD §01 screen 3; plan §5.2 chips)

| Element                            | Chips                                             | Rule                                                                                                                 | Source                                         |
| ---------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Your own health insurance          | Yes / No / Not sure                               | No "Not applicable": own cover always applies (Q9 WS1-5). Cover through an employer counts as Yes (**Proposed**, Q1) | PR-BRD §01; Q1                                 |
| Family health insurance            | Yes / No / Not sure / No family to cover          | "No family to cover" = not applicable, weight excluded                                                               | PR-BRD §06                                     |
| Term life insurance                | Yes / No / Not sure / No one depends on my income | "No one depends…" = not applicable                                                                                   | PR-BRD §06                                     |
| Total premium per month (optional) | AmountInput                                       | Helper "Paying yearly? Divide by 12. Don't add this again in step 2." Counted once in mandatory expenses             | PR-BRD §01 "prevent double counting insurance" |
| Disclaimer                         | DIS-4                                             | —                                                                                                                    | plan §8 IRDAI                                  |

**P-Quiz4: Emergency fund** (PR-BRD §01 screen 4)

| Element              | Rule                                                                                                                           | Source     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Emergency fund today | Amount, "Nothing yet" (₹0) or "Not sure". Helper "Savings you could use within a few days. Don't count long-term investments." | PR-BRD §01 |
| Target line          | "A full emergency fund is 6 months of salary: ₹3,00,000 for you." Salary unknown → "6 months of your salary"                   | PR-BRD §03 |

**P-Quiz5: Investments** (PR-BRD §01 screen 5)

| Element                   | Rule                                                                                                                                 | Source                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Monthly investments       | Amount, "Nothing yet" or "Not sure". Helper "SIPs, PPF, NPS, RDs. Don't count your emergency fund." No product is named or suggested | PR-BRD §01 "excluding emergency and Roll"; plan §3 rule 6 |
| **See my money identity** | Runs the engine on the phone → P-Reveal                                                                                              | plan §6                                                   |

### 4.4 P-Reveal

Order is fixed (plan §4 stage 2; plan §5.2):

| #   | Element                               | Rule                                                                                                                                                                                                                                    | Source                             |
| --- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1   | RevealChecklist                       | "Checking your emergency fund… insurance… investing…" Each line ticks as the real check finishes; ≤ 2 s total; tap anywhere to skip; no fake progress bar                                                                               | plan §5.2                          |
| 2   | Identity hero + Ladder                | Identity name and tagline exactly as PR-ID §2; Ladder of the 5 identities with the user's rung highlighted; no numbers. Provisional chip when provisional. One success haptic                                                           | D3; PR-ID §2; plan §5.5            |
| 3   | Personal reason                       | 1–2 sentences built from the engine's reason keys, naming the user's actual gaps (PR-ID §4, §6), e.g. "Your spending is under control and you have no loan repayments. Next, build your emergency fund and start investing."            | PR-ID §5                           |
| 4   | Plan bars (PlanBar)                   | Five labelled horizontal bars with ₹ printed: Essentials · Emergency · Lifestyle · Monthly Roll · Investing. Other income shown as a note below. Deficit: "Your fixed costs are ₹X more than your salary" and contribution bars show ₹0 | plan §3 A; PR-BRD §03              |
| 5   | What you might be missing (dark Card) | The highest-priority obstacle in words (PR-BR §2; `copy-style.md` §3.1). High Roller: "You're at the top level. Keep it this way." (conflict-log 105)                                                                                   | PR-BR §2–3                         |
| 6   | 3 next steps                          | From PR-BRD §07's ranking; at most 3, each with amount, reason and action; first one highlighted. Unknown answers produce "Confirm…" steps                                                                                              | PR-BRD §07; plan §5.2 (Hick's law) |
| 7   | Next milestone + ETA                  | "Next: emergency fund ₹50,000 → The Strategist · about 7 months". No monthly contribution possible → "Free up some money each month to start" (**Proposed**). High Roller → "Keep your plan steady"                                     | plan §4 stage 2; WS-1 milestone    |
| 8   | **Save my plan** (primary)            | Not signed in → P-Phone. Signed in → label **Done** → P-Home                                                                                                                                                                            | plan §4 stage 3                    |
| 9   | Share on WhatsApp                     | → P-Share (identity + milestone only, no amounts)                                                                                                                                                                                       | plan §3 F                          |
| 10  | Change my numbers                     | → P-Quiz1 with answers kept                                                                                                                                                                                                             | site                               |
| 11  | Start again (link)                    | ConfirmSheet → clears the draft → P-Quiz1                                                                                                                                                                                               | site                               |
| 12  | How we calculated this (link)         | → P-HowCalc                                                                                                                                                                                                                             | plan §5.2                          |
| 13  | Disclaimers                           | DIS-1 visible; DIS-5 when provisional; DIS-6/DIS-7 when benchmarks are provisional or unavailable                                                                                                                                       | plan §3 rule 6                     |

A milestone may name its target amount (plan §4 stage 4 "Emergency fund ₹50,000 → The Strategist"). Score bands, weights, points and cap thresholds as numbers are never shown (R1).

### 4.5 P-HowCalc (sheet)

Words only, no points or weights (R1): what the identity looks at (essentials vs salary, health and term cover, emergency fund, investing, lifestyle); that the most limiting gap sets the level; how the plan is built (emergency up to 15% of salary until 6 months are saved; lifestyle up to 10%; Monthly Roll 5%, or 10% once the emergency fund is full, held at one month's salary; the rest is investing capacity) (PR-BRD §01 approved rules, §03); that reference costs outside Mumbai are provisional (PR-BRD §02). DIS-2, DIS-3, DIS-6/DIS-7. The exact wording needs professional and legal review (Q5).

### 4.6 P-Plan

| Element           | Rule                                                                                                                                                                                                                                                                                                                                       | Source         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| Header            | "Your monthly plan" + cycle label; Provisional chip if provisional                                                                                                                                                                                                                                                                         | plan §3 A      |
| PlanBar ×5        | As reveal; tap Essentials → breakdown of the four essential buckets from the quiz; tap Investing → DIS-3 sheet                                                                                                                                                                                                                             | PR-BRD §03     |
| Monthly Roll card | One bar, used and left, with the two amounts printed under it; opening and added one tap down, and all four read out on the closed card (interaction-pass PL2; owner, 2026-12-23). "Roll is for unplanned lifestyle spends this month. Unused Roll carries forward." At cap: "Your Roll is full, so this month's share goes to investing." | PR-BRD §04; D5 |
| Deficit banner    | When M > S: "Your fixed costs are more than your salary. Update your plan if something changed." No contributions shown as negative                                                                                                                                                                                                        | PR-BRD §03     |
| Update your plan  | → P-PlanInputs                                                                                                                                                                                                                                                                                                                             | PR-BRD §04     |
| Empty (no quiz)   | "Find your money level to see your plan" → P-Quiz1                                                                                                                                                                                                                                                                                         | D2             |
| DIS-1, DIS-2      | Visible                                                                                                                                                                                                                                                                                                                                    | plan §3 rule 6 |

### 4.7 P-PlanInputs

List of the five steps with a one-line summary of the current answers ("Not sure" rows show an **Add** chip). Tapping a row opens that quiz step pre-filled. **Save** → summary sheet "Here's what changed" (identity, plan lines, milestone) → P-Plan, or P-LevelUp if the level rose. Saving needs internet (sync §1).

### 4.8 P-Level (money rings)

| Element                            | Rule                                                                                                                                                                                                                                                    | Source                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| MoneyRings                         | Five rings of four arcs; arcs filled for the identity's stage (no quiz 0, Rookie 2, Grinder 8, Strategist 12, Money Master 16, High Roller 20); next arc outlined; obstacle in words. The API sends only the stage key; arc counts live in the renderer | direction-ac.md §2–3; conflict-log 104, 106 |
| Screen-reader text                 | Words only: "You're The Grinder. Next: build your emergency fund to one month's salary."                                                                                                                                                                | plan §5.2                                   |
| Identity + tagline, Ladder         | As reveal                                                                                                                                                                                                                                               | D3                                          |
| What's stopping you                | Obstacle line (PR-BR §2)                                                                                                                                                                                                                                | PR-BR §2                                    |
| Next milestone + ETA; 3 next steps | As reveal                                                                                                                                                                                                                                               | plan §4                                     |
| No-quiz state                      | Every ring empty; "Spends money without a clear monthly plan"; **Find your money level**                                                                                                                                                                | PR-BR §1; D2                                |

### 4.9 P-LevelUp

Full-screen moment: the new arcs of the money rings fill, the closed ring glows once and a tick draws in (direction-ac.md §3.4; the arcs fill within 1000 ms); "You're now {identity}" + tagline; one success haptic; Reduce Motion → fade. **See what's next** → P-Level; **Done** → back. Shown once per level change. Never shown for a level-down (I08 instead).

### 4.10 Rules

1. **Allocation** (PR-BRD §03): S = salary, M = confirmed mandatory expenses incl. insurance and debt, E = emergency balance, R = opening Roll. Target emergency = 6S. Available = max(0, S − M). Emergency = min(0.15S, max(0, 6S − E), Available). Lifestyle = min(0.10S, remaining). Roll = min(rate × S, max(0, S − R), remaining), rate 5% before the emergency fund is complete, 10% after. Investing = max(0, remaining). Deficit = max(0, M − S). Rates come from config (`data/benchmarks/v1/rules.json`).
2. **Identity** (PR-ID §3): base identity from the internal score band; then every applicable cap; the most restrictive wins; classify on the unrounded score. Extra caps per Q9 WS1-4. Unknown critical protection blocks a confirmed High Roller (PR-BRD §06).
3. **Score is never returned** by any API, export or analytics event (R1). `assess()` returns `{result, internal}`; only `result` leaves the server (WS-1 notes).
4. **Bridge obstacle** (PR-BR §2): first applicable in priority order 1–8; "high debt" = EMIs above 30% of salary (Q9 WS1-6); "lifestyle overspending" = lifestyle above the plan's lifestyle (WS1-7); no confirmed gap or unknown salary → "Spends money without a clear monthly plan" (WS1-8, WS1-11). "Not sure" never triggers a scene (WS-1).
5. **Unknowns** (plan §3 rule 2; Q9 WS1-3, WS1-10): 0 points with the weight kept; unknown expenses left out of the plan maths; result and plan marked provisional; next steps ask to confirm.
6. **Unsupported reference** (PR-BRD §02; plan §2.3): age outside 18–60, "Other city", unknown or zero salary → flagged; the plan uses the user's own numbers; result provisional.
7. **Recalculation triggers** (PR-BRD §04): quiz completed; plan inputs saved; salary changed (any route); emergency-fund goal deposit or withdrawal; statement salary applied; cycle close. Each stores a new assessment with engine and benchmark versions (plan §6 data model).
8. **Salary change timing:** identity updates at once; the plan lines and the tracker's salary credit change from the next salary day (SH §10.7 edge cases; **Proposed** split, J15).
9. **Emergency balance after setup:** if the emergency-fund goal exists, E = its saved amount, which starts at the Step 4 answer (**Proposed**); otherwise the Step 4 answer.
10. **Investments after setup:** the Step 5 answer is used until edited; tracker investment entries show in plan vs actual but don't change the answer (**Proposed**).
11. **History:** each month's plan and assessment are kept (PR-BRD §05).
12. **Under 18** (plan §2.3; consents §9): quiz age < 18 → "PaisaRoll is for people 18 and over." Draft cleared; no account can be created. An existing account edited to < 18 → blocked and deletion started, with a support route for typos (**Proposed**).
13. **Share card** shows identity, tagline and milestone name only; never amounts, salary or balance (plan §3 F).
14. **Level-down:** no celebration; I08 once on Home (notifications.md I08).
15. **Early-access users** retake the quiz in the app; there is no web import (D16).

### 4.11 States and edge cases

| Case                        | Behaviour                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Offline                     | Quiz, reveal, P-HowCalc work fully (engine on device); saving answers when signed in needs internet (sync §1)                     |
| App killed mid-quiz         | Resume at the last unfinished step from the draft                                                                                 |
| Engine error                | P-Reveal error state "We couldn't work this out" · "Your answers are still saved on this phone." with **Try again**; answers kept |
| All "Not sure"              | Identity provisional; obstacle "no clear plan"; next steps are confirm steps                                                      |
| Salary unknown              | No plan bars; "Add your monthly in-hand salary to see your plan."                                                                 |
| Expenses > salary           | Deficit shown plainly; contributions ₹0; identity capped (PR-ID §3)                                                               |
| Emergency fund already ≥ 6S | Emergency line ₹0, Roll at 10% (PR-BRD §08 "Emergency complete")                                                                  |
| Roll at cap                 | Roll line ₹0, investing increases (PR-BRD §08)                                                                                    |
| Dark                        | All charts and MoneyRings have dark variants                                                                                      |
| 200% text                   | Reveal sections stack; plan bars wrap labels above bars                                                                           |

### 4.12 Analytics events

`intro_viewed`, `intro_completed`, `quiz_started`, `quiz_step_completed`, `quiz_back_tapped`, `quiz_skipped`, `quiz_completed`, `reveal_viewed`, `reveal_section_viewed`, `how_calculated_opened`, `reveal_cta_tapped`, `plan_viewed`, `plan_inputs_saved`, `assessment_recalculated`, `level_changed`, `level_up_viewed`, `level_viewed`, `share_card_created` (events.md §4.2). Pre-sign-up events are anonymous counters only (events.md §3 rule 5).

### 4.13 Acceptance criteria

1. **Given** a fresh quiz, **when** any amount question is shown, **then** it is empty and Next is disabled until an amount, "None"/"Nothing yet" or "Not sure" is chosen.
2. **Given** the user types 125000 in the salary box, **then** it shows ₹1,25,000 and the slider moves to the nearest step without changing the typed value.
3. **Given** "Not sure" for the emergency fund, **when** the reveal shows, **then** the identity is at most The Money Master, the Provisional chip and DIS-5 are visible, and a "Confirm your emergency fund" step is in the next steps.
4. **Given** the plan §11 parity inputs (age 25, Mumbai, salary ₹50,000, essentials ₹23,500, health insured, no dependants, emergency fund ₹0, investments ₹0), **when** the reveal shows, **then** the identity is The Grinder, the plan reads Essentials ₹23,500 · Emergency ₹7,500 · Lifestyle ₹5,000 · Monthly Roll ₹2,500 · Investing ₹11,500, and the milestone reads "emergency fund ₹50,000 → The Strategist · about 7 months" (plan §11 parity).
5. **Given** any assessment, **when** the API response, export or analytics payload is inspected, **then** no field contains a score, points, weight, band edge, plank count or numeric level (WS6 contract test; plan §10 WS6).
6. **Given** age 17, **when** the user taps Next, **then** the under-18 message shows, the draft is cleared and no account can be created.
7. **Given** "Do it later" on step 3, **when** the user later opens the quiz from Home, **then** steps 1–2 answers and salary are pre-filled and labelled.
8. **Given** the reveal, **when** it opens, **then** the staged checks finish or are skipped within 2 s and exactly one success haptic fires.
9. **Given** a level change upward after P-PlanInputs save, **then** P-LevelUp shows once; **given** a downward change, **then** no P-LevelUp shows and I08 appears once on Home.
10. **Given** Reduce Motion on, **then** P-Reveal and P-LevelUp use fades only.
11. **Given** the share card, **then** it contains no rupee amount.
12. **Given** no network, **then** the whole quiz and reveal work and "Save my plan" shows the offline state on P-Phone.

### 4.14 Dependencies

WS1 engine (`assess`, allocation, bridge stage, milestone), WS6 assessment/plan endpoints, WS3 design system (AmountInput, Ladder, PlanBar, RevealChecklist, MoneyRings), art per direction-ac.md (no Rive bridge, conflict-log 104/105), copy and legal review (Q5), Q1, Q2, Q9 sign-off.

---

## 5. Area B: Account (phone, OTP, consent, name, sessions)

**Owner:** WS3 (screens, OTP field, SMS Retriever, install referrer) · WS2 (OTP, sessions, devices, consents ledger, attestation). **Journeys:** J1 steps 12–15, J2, J9, J11.

### 5.1 Goal and user stories

**Goal.** Save the plan with the fewest steps: number, code, consent, name. Never ask a question twice (plan §4 stage 3; SH §1.3 goal 1 "under 60 seconds").

| #     | As a…                        | I want…                                     | So that…                                              |
| ----- | ---------------------------- | ------------------------------------------- | ----------------------------------------------------- |
| B-US1 | new user                     | to sign up with my mobile number and a code | I don't need a password (SH §4.2)                     |
| B-US2 | user without SMS reaching me | to get the code on WhatsApp                 | I can still sign up (SH §4.2)                         |
| B-US3 | user                         | to read in plain words what is used and why | I can decide with confidence (consents §4.1; DPDP §6) |
| B-US4 | invited user                 | my friend's code filled in for me           | my friend gets the credit (plan §3 B)                 |
| B-US5 | user with a new phone        | to log in and find everything               | I don't lose my history (SH §4.4)                     |

### 5.2 P-Phone

| Element       | Rule                                                                                                                                                                                        | Source            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Title         | "Enter your mobile number"; line "We'll send a code to save your plan." (log-in mode: "Welcome back")                                                                                       | plan §5.1 rule 4  |
| Mobile number | +91 fixed; 10 digits; must start 6–9; numeric keypad; error on leave "Enter a valid 10-digit mobile number"                                                                                 | SH §4.2           |
| **Send code** | Enabled when valid; sends a 6-digit code by SMS (N01)                                                                                                                                       | SH §4.2           |
| DIS-10        | "We never ask for your net-banking password, card PIN or UPI PIN…"                                                                                                                          | copy-style DIS-10 |
| Rate limits   | 3 sends per 10 minutes, 5 per day per number (SH §4.2): "You've asked for a few codes already. Try again in {n} minutes." / "Try again tomorrow, or contact support." (conflict-log 107 K2) | SH §4.2           |
| Offline       | Button disabled: "Needs internet to send your code." The quiz result stays on the phone                                                                                                     | sync §1           |

### 5.3 P-OTP

| Element                   | Rule                                                                                                                                                                                                                         | Source                                            |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Title                     | "Enter the code sent to +91 {number}" + **Change number** → P-Phone                                                                                                                                                          | SH §4.2                                           |
| OTPField (single field)   | 6 digits; Android SMS Retriever auto-fill (11-character app hash; no SMS permission); iOS `oneTimeCode` with the domain-bound line `@paisaroll.com #123456`. Verifies automatically when 6 digits are present (**Proposed**) | plan §6 Auth; SH §4.2                             |
| Resend                    | After a 30 s countdown                                                                                                                                                                                                       | SH §4.2                                           |
| Get the code on WhatsApp  | Shown after the 2nd resend; sends N02                                                                                                                                                                                        | SH §4.2; plan §3 B                                |
| Validity                  | 5 minutes: "That code has expired. Get a new one."                                                                                                                                                                           | SH §4.2                                           |
| Wrong code                | "That code didn't match. {n} tries left." 3 wrong codes → 15-minute lock: "Too many tries. Try again in 15 minutes."                                                                                                         | SH §4.2                                           |
| Screenshots               | Blocked on this screen                                                                                                                                                                                                       | SH §18.2; WS3 brief                               |
| Success, new number       | The server answers `422 consents_required` and the code stays valid → P-Consent                                                                                                                                              | contracts `VerifyOtpRequest`; WS3 M2; consents §3 |
| Success, existing account | Consent skipped unless a notice MAJOR version changed (consents §5, §8); → P-Setup if setup isn't done, else P-Home                                                                                                          | SH §4.2; consents §8                              |

### 5.4 P-Consent ("Before we save your plan")

1. Shows the full notice text from consents §4.1: what is used and why, what is never asked for, where data goes, how long, the user's choices, the Grievance Officer.
2. Three required ticks, none pre-ticked (consents §4.1; consents §10 option C rejected): **I'm 18 or older** · **I agree to the Terms of Use, and I consent to PaisaRoll using my details as described above** · **Send me account messages, like login codes and security alerts, by SMS and WhatsApp**.
   2a. **Optional tick, never pre-ticked:** "Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time." (`marketing`; consents §4.6, **Proposed** copy; conflict-log 64). Continue works without it.
3. **Continue** enabled only when all three required boxes are ticked (SH §4.2). No helper shaming copy; the button simply stays disabled with the hint "Tick all three to continue." Continue verifies again with the same code, the two required consents (`terms_privacy`, `account_updates`), `marketing` when ticked, and the invite code, if any. This call creates the account (contracts `VerifyOtpRequest`). The "I'm 18 or older" tick has no contract field yet (§16.3 item 1).
4. **Invite code (optional, collapsed):** "Have an invite code?" expands a field; pre-filled and expanded when the Play Install Referrer or the invite link carried a code ("Invite code applied: {CODE}"); 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no 0/O/1/I), case-insensitive (owner, 2026-12-10, conflict-log 79; ADR 0200). An unknown code is ignored, never blocks sign-up. Invalid: "That code didn't work. You can carry on without it." (plan §3 B; WS3 brief)
5. Terms and Privacy Policy links open in the in-app browser (W-03).
6. Each grant stores: user, consent type, notice version and locale, text hash, timestamp, device ID, app version, IP (SH §4.2; consents §6).
7. Back = cancel: nothing is stored; the user returns to P-Welcome with the quiz draft intact.
8. "Loan updates" from SH §4.2 is not in the tick (consents §4.1 notes; plan C6).

### 5.5 P-Name ("What should we call you?")

| Element          | Rule                                                                                                                                                  | Source                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Full name        | Required; 2–50 letters and spaces; used for the greeting with the first name                                                                          | SH §4.3                 |
| Email (optional) | Format checked only if filled                                                                                                                         | SH §4.3                 |
| **Continue**     | Saves the name and email (`PATCH /me`); the account already exists from P-Consent. Uploads the quiz answers (if any), stores the assessment → P-Setup | plan §4 stage 3; WS3 M2 |

No PAN, bank statement or credit report is asked at onboarding (SH §4.3).

### 5.6 P-AnalyticsCard ("Help us improve PaisaRoll?")

Shown once after tracker setup (consents §3). Text per consents §4.3. **Allow** records the `analytics` consent (not in the contract yet; contract change requested) and starts PostHog; **Not now** records nothing and the card never returns; analytics can be turned on later in P-Privacy (consents §10 option A; events.md §3 rule 5). Offline: retried on the next open (needs the server to record consent, consents §8). **Proposed — legal sign-off** (consents §4.3).

### 5.7 Sessions and devices

1. Access token (JWT) 30 minutes; opaque refresh token 30 days, stored hashed, rotated on every use, with reuse detection that revokes the whole family (plan §6; CL 26).
2. **One active device:** verifying on a new device revokes the old device's session and sends N03 to the old device (SH §4.4; plan §3 B).
3. Fresh OTP is required for phone change, export and deletion (plan §6 Sessions).
4. Logout: ConfirmSheet → final sync → unsynced warning if needed (sync §12) → local data cleared → P-Welcome. Consent state is unchanged (consents §8).
5. Device attestation (Play Integrity / App Attest) runs at sign-up and login and is verified server-side; a failure doesn't block sign-up in V1 but makes the account ineligible to trigger referral rewards (**Proposed**; plan §2.3 uses attestation for referral fraud).
6. Greeting by time: Good morning (5–12), Good afternoon (12–17), Good evening (17–5) (SH §4.4).

### 5.8 States and edge cases

| Case                                                   | Behaviour                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| SMS not arriving                                       | Resend after 30 s; WhatsApp after the 2nd resend; after the daily limit: "Try again tomorrow, or contact support" with the Help links (D12) |
| OTP lockout                                            | 15-minute lock; support can unlock in admin A-04 with a reason (plan §3 I)                                                                  |
| Number already registered (sign-up via "Save my plan") | Treated as a login; see J1 branch on new quiz answers                                                                                       |
| Notice version changed (MAJOR)                         | P-Consent shown after the next OTP or on next open, with "What's changed" (consents §5)                                                     |
| Session revoked while offline                          | Detected on the next request; P-Welcome banner; local data kept encrypted (sync §12)                                                        |
| Phone change                                           | P-PhoneChange (§10.3); the new number must not belong to another account                                                                    |

### 5.9 Analytics events

`otp_requested`, `otp_autofilled`, `otp_verified`, `otp_failed`, `consent_given`, `consent_withdrawn`, `account_created`, `profile_completed`, `referral_code_applied`, `logged_out`, `session_revoked` (events.md §4.3).

### 5.10 Acceptance criteria

1. **Given** "5123456789", **when** the field loses focus, **then** "Enter a valid 10-digit mobile number" shows and Send code is disabled.
2. **Given** an Android phone, **when** the SMS arrives, **then** the code fills automatically without any SMS permission prompt.
3. **Given** two resends, **then** "Get the code on WhatsApp" appears.
4. **Given** 3 wrong codes, **then** further attempts are blocked for 15 minutes with the lock message.
5. **Given** P-Consent, **then** no tick is pre-ticked and Continue is disabled until all three are ticked; **when** Continue is tapped, **then** two consent rows (`terms_privacy`, `account_updates`) are stored with notice version and text hash.
6. **Given** a Play install from an invite link, **when** P-Consent opens, **then** the invite field is expanded and shows the code.
7. **Given** a login on phone B, **then** phone A's session is revoked, phone A gets N03, and phone A's next request shows P-Welcome with "You logged in on another phone."
8. **Given** a refresh token is reused, **then** every session of that user is revoked.
9. **Given** P-OTP is open, **when** the user takes a screenshot on Android, **then** it is blocked.

### 5.11 Dependencies

MSG91 DLT templates and WhatsApp authentication template (plan §10 external blockers; test adapter until ready), Play Integrity / App Attest set-up, consent notice final text and legal sign-off (consents §4.1), W-03 legal pages (D17), Play Install Referrer library (needs an ADR in `docs/engineering/adr/`).

---

## 6. Area C: Tracker (Home, setup, spends, voice, balance, statements, bills)

**Owner:** WS7 (P-Home, P-Setup, P-FirstSpend, P-NotifPrime) · WS8 (Spends, add, voice, balance, statements, bills) · WS6 (`/tracker`, `/entries`, `/bills`, `/statements`, jobs) · WS5 (parser) · WS1 (tracker maths, text parser). **Journeys:** J1 steps 16–22, J4, J8, J10, J12, J17, J19.

### 6.1 Goal and user stories

**Goal.** Answer one question every day: how much can I spend until my next salary while still saving (SH §10). Logging must take seconds (plan §5.2).

| #     | As a…            | I want…                                      | So that…                                      |
| ----- | ---------------- | -------------------------------------------- | --------------------------------------------- |
| C-US1 | user             | to see ₹ a day and what's left until salary  | I know what I can spend today (SH §10.3)      |
| C-US2 | user             | to add a spend in a few taps or one sentence | logging becomes a habit (plan §5.2; SH §11.3) |
| C-US3 | Hinglish speaker | to type "Aaj 240 ka lunch"                   | it's understood the way I talk (D10; plan §6) |
| C-US4 | user             | to see plan vs actual per bucket             | I know where I'm over (plan §2.3; D4)         |
| C-US5 | user             | reminders for rent, EMIs and bills           | I never miss a due date (SH §11.4)            |
| C-US6 | sparse logger    | to upload a statement                        | my tracker sets itself up (SH §11.5–11.7)     |
| C-US7 | user on a train  | to log without signal                        | nothing is lost (SH §18.3)                    |

### 6.2 P-Home

Top to bottom; a few glanceable modules (plan §5.2):

| #   | Element                 | Rule                                                                                                                                                                                                                                 | Source                       |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| 1   | Greeting                | "Good evening, {first name}" by time of day                                                                                                                                                                                          | SH §4.4                      |
| 2   | CoinPill                | Ledger balance, refreshed on every open; "+N pending" when unsynced → P-Rewards                                                                                                                                                      | SH §5; sync §10              |
| 3   | StreakChip              | Current streak in days ("6-day streak"); 0 → "Start a streak" → P-StreakSheet                                                                                                                                                        | plan §3 E                    |
| 4   | What changed (I06)      | One line, only when something changed since the last visit                                                                                                                                                                           | plan §4                      |
| 5   | Money card              | **Left until salary** (large), "₹{x} a day · {n} days to salary", "Updated {time} ago". Tap → P-Spends. Variants below                                                                                                               | SH §10.3, §10.7              |
| 6   | Add bar (VoiceInputBar) | "Type or say: 'Lunch 250'" + mic → P-VoiceText; **+** → P-AddSheet                                                                                                                                                                   | SH §11.3; plan §4 navigation |
| 7   | Money level card        | MoneyRings (sm), identity name, tagline, "Next: {next step}", and a "Next step" row with the obstacle → P-Level (direction-ac.md §3.2). No quiz: every ring empty + the persistent **Find your money level** card (conflict-log 106) | D2, D3; PR-BR §1             |
| 8   | Contextual card slot    | One card at a time by priority (journeys §4)                                                                                                                                                                                         | plan §4 anti-repetition      |
| 9   | Insight slot            | Today's micro-insight (§8.11)                                                                                                                                                                                                        | plan §4 stage 6              |

**Money card variants:** not set up → "Track your salary and save for a goal" + **Set up** (SH §5); outdated → I07 card (SH §10.6); balance ≤ ₹0 → "Update your balance" (SH §10.7); balance > ₹0 but nothing left after bills and set-asides → "₹0 a day · your bills and planned savings use what's left" (**Proposed**); day 1 of the tracker → "Salary · Next salary · Spent ₹0" (SH §10.3).

### 6.3 P-Setup (create and edit)

| Element                                    | Rule                                                                                                                                                                                                                                                                 | Source                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Monthly salary (in hand)                   | Shown **only** if salary is not known (quiz skipped or "Not sure"); ₹1,000–₹10,00,000; saved to `financial_profiles`                                                                                                                                                 | plan §2.3; SH §10.1        |
| Salary date                                | "1st of every month" with a Default tag; Change opens a day picker 1–31 (31 = last day of the month)                                                                                                                                                                 | SH §10.1                   |
| Money in your bank today                   | ₹0–₹50,00,000, one number. Helper: "The money you spend from: your salary account and cash. Leave out savings you've set aside." (**Proposed**: spending-money balance, §6.18 rule 2)                                                                                | SH §10.1 (adapted)         |
| Info card                                  | "On your salary date we add your salary to your balance, if you've logged a spend in the last 5 days. Otherwise we'll ask you to update your balance."                                                                                                               | SH §10.1                   |
| Set up from a bank statement (link)        | → P-StmtUpload (**Proposed**)                                                                                                                                                                                                                                        | SH §11.7                   |
| **Next: set a goal**                       | Saves (needs internet); +50 coins once → P-GoalEdit (suggested)                                                                                                                                                                                                      | SH §10.1, §13.3            |
| Edit mode (P-You → Salary and salary date) | Salary and salary date only; balance is edited in P-Balance. Salary change → ConfirmSheet "Your level updates now. Your plan changes from your next salary day." Salary-date change applies from the next cycle; the current cycle keeps its end date (**Proposed**) | SH §10.7 edge cases, §14.1 |

### 6.4 P-FirstSpend (guided first spend)

Overlay on the first Home visit after setup (plan §4 stage 5): coach mark on the add bar "Try it: Aaj 240 ka lunch"; tapping the example fills it for editing; save follows P-VoiceText rules; the message after saving celebrates the habit, not the spend: "Day 1 of your streak" (plan §5.7 rule 1; journeys AR6). **Skip** dismisses it for good. Works offline.

### 6.5 P-NotifPrime (reminders pre-prompt)

Text per consents §4.2 ("Want a 9pm nudge?"). **Turn on reminders** → records `reminders` (not in the contract yet; contract change requested) → OS permission dialog. **Not now** → offered once more after the first weekly check-in (**Proposed**), then never (journeys AR8). OS permission denied → P-Reminders shows "Notifications are off for PaisaRoll in your phone settings, so reminders can’t reach you." + **Open settings** (notifications.md G10).

### 6.6 P-Spends (Activity view)

| #   | Element             | Rule                                                                                                                                                                                                                                                                                                                          | Source                     |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | Header              | "Spends" + cycle chip "1–30 Nov" → P-CyclePicker; SegmentedControl **Activity · Insights**                                                                                                                                                                                                                                    | SH §10.3; §3.8 rule 4      |
| 2   | Balance card (dark) | Left until salary, "₹ a day · days to salary", "Updated X ago · Edit" → P-Balance. Stats: **Income · Spent · Lifestyle left** (lifestyle plan + Roll available − lifestyle spent; beyond that "₹X beyond your Roll") (**Proposed**, replacing SH "Budget left = 80% of salary − spent", CL 4). Skip path: Income · Spent only | SH §10.3; plan §2.3; D5    |
| 3   | Goal card           | Emergency fund or the goal nearest its date: GoalProgress, "₹6,000 of ₹15,000 · by Mar" → P-GoalDetail. No goal: "Set a goal" card                                                                                                                                                                                            | SH §10.3                   |
| 4   | Add bar             | As Home                                                                                                                                                                                                                                                                                                                       | SH §11.3                   |
| 5   | Upcoming bills      | Next 3 unpaid bills due before the next salary → P-Bills; empty: "Add rent, EMIs and bills to get reminders"                                                                                                                                                                                                                  | SH §11.4 (free, plan §2.3) |
| 6   | Recent              | Last 5 entries (**Proposed**; SH shows 2) with a "Waiting to sync" chip when pending; **See all** → P-EntryList; empty: copy-style §9.3 Spends ("No spends yet" · "Add what you spent today. Log for 7 days in a row to earn 20 coins." · **Add a spend**)                                                                    | SH §10.3                   |

### 6.7 P-AddSheet

Options, no PLUS tags (plan §2.3): **Add a spend** → P-Entry · **Say or type many at once** → P-VoiceText · **Add income** → P-Entry (income) · **Add an investment** → P-Entry (investment) (**Proposed**, categories §8) · **Add money to a goal** → goal picker → P-Deposit · **Update bank balance** → P-Balance · **Upload bank statement** → P-StmtUpload · **No spend today** (only while today has no entries; saves a marker; conflict-log 33). Offline: statement and balance rows show "Needs internet" (sync §1); the goal row works, and the deposit waits to sync (conflict-log 103).

### 6.8 P-Entry (spend, income, investment)

| Field                                | Rule                                                                                                                                                                                                                                   | Source                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Amount                               | Keypad first; required; ₹1–₹10,00,000                                                                                                                                                                                                  | SH §10.5; plan §5.2                        |
| What was it?                         | Optional, 40 characters; suggests a category from the keyword dictionary (e.g. "Swiggy" → Eating out)                                                                                                                                  | SH §10.5; categories §9                    |
| Category chips                       | The user's 5 most-used categories first, then **More** for all 11 (D4; conflict-log 61). Spend only                                                                                                                                    | SH §10.5; plan §5.2                        |
| Income source                        | Bonus, Freelance, Gift, Refund, Other; Refund asks "Which category was this for?" (**Proposed**)                                                                                                                                       | categories §8                              |
| Date                                 | Default today; any date in the current cycle; the previous cycle within 7 days of its close; never in the future                                                                                                                       | SH §10.5; sync §9; conflict-log 63         |
| **Save**                             | Saves to the outbox, updates balance and ₹ a day locally, returns with toast "Saved ₹250"; light haptic; ≤ 400 ms                                                                                                                      | SH §10.5; plan §5.2, §5.5                  |
| Delete (edit mode, or a row's swipe) | No question first: the entry goes at once, its effect is reversed, and a toast shows "Deleted ₹250 · Undo" for 5 seconds. Undo puts it back and nothing is sent; the delete goes to the outbox only when the toast closes without Undo | conflict-log 98 (Q33); SH §10.7 edge cases |
| Row swipe (P-Spends, P-EntryList)    | Swiping an entry to the left shows **Edit** and **Delete**; the swipe alone does neither. Screen readers get both as actions on the row, and the edit form has Delete. Closed cycles have no swipe                                     | conflict-log 98; interaction-pass.md SP1   |

A spend larger than the balance is allowed; the balance goes negative and the money card shows "Update your balance" (SH §10.7 edge cases).

### 6.9 P-VoiceText (type or say many at once)

| Element                              | Rule                                                                                                                                                                                                                                          | Source                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| "Type it like a message" field + mic | Mic uses the phone's speech recognition (`en-IN`); audio never leaves the phone; mic permission asked on first tap                                                                                                                            | SH §11.3; consents §2                   |
| Empty field                          | "Try one:" with three example chips; a tap fills the field, and nothing is saved. They go once the field has text                                                                                                                             | interaction-pass VO1 (CL 105)           |
| Parser                               | Rules only, no AI (D7). Splits on comma, "and", new line; each part = words + number; number = amount; words → category by dictionary; "aaj"/"today" and "kal"/"yesterday" set the date ("kal" means yesterday for a past spend)              | SH §11.3; plan §6 engine; categories §9 |
| Result list                          | "PaisaRoll understood": one row per item with amount, label, category chip (editable), remove ×; "Left until salary after this: ₹X"                                                                                                           | SH §11.3                                |
| Items without an amount              | A row after the others with an empty amount box ("Add an amount"), its category and ×; never ₹0. Can't save until filled or removed. These rows count towards the 10-item limit                                                               | **Proposed**; interaction-pass.md VO2   |
| **Save N spends**                    | Saves all; toast "Saved 2 spends"                                                                                                                                                                                                             | SH §11.3                                |
| First correction                     | Changing a parsed category for the first time shows the parser-improvement prompt once (consents §4.4)                                                                                                                                        | consents §3                             |
| Limits                               | Unlimited while Plus is off; at most 10 items per message (**Proposed**)                                                                                                                                                                      | plan §2.3                               |
| Errors                               | No amount found: the part is a row with an empty amount box and "Add an amount" under it (interaction-pass VO2; owner, 2026-12-23). Mic denied: typing still works + "Turn on the microphone in settings". Recogniser unavailable: mic hidden | copy-style §9.2                         |

### 6.10 P-Balance

"Money in your bank today", ₹0–₹50,00,000, same helper as P-Setup. **Save** resets the balance base and clears the outdated state (SH §10.6–§10.7). Needs internet (sync §1).

### 6.11 P-EntryList

All entries of the selected cycle grouped by day (newest first), with type chips (All · Spends · Income · Investments). There is no category or bucket picker in V1: a category or bucket filter comes only from the link that opened the list (insight tiles, buckets; conflict-log 107 C9). Tap → P-Entry (edit). Empty for a filter: "No spends here this cycle."

### 6.12 P-CyclePicker

List of cycles ("1–30 Nov") newest first. A past cycle opens Spends and Insights read-only (SH §10.3); its plan, map and money type are the ones it closed with (categories §5 rule 3).

### 6.13 P-StmtUpload

| Element                                 | Rule                                                                                                                                                                                                                                                                                                                     | Source                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| File card                               | **Choose PDF** opens the system document picker (no photo-library access); shows file name and size; **Change file**                                                                                                                                                                                                     | SH §11.5; R8                                      |
| PDF password (optional)                 | Hint "Usually your customer ID or date of birth"; never saved or logged                                                                                                                                                                                                                                                  | SH §11.5; parser `password`                       |
| Checklist                               | "Download from your bank app or net banking · Last 3–6 months, PDF only · We read it once, then delete the file"                                                                                                                                                                                                         | SH §11.5; consents §4.5                           |
| Statement tick (required, every upload) | Text per consents §4.5                                                                                                                                                                                                                                                                                                   | consents §4.5                                     |
| **Show my pattern**                     | Enabled with a file and the tick; uploads and parses (target ≤ 30 s, §3.4)                                                                                                                                                                                                                                               | SH §11.5                                          |
| Limits                                  | PDF only, ≤ 10 MB, 3–6 months (longer statements are trimmed to the latest 6). 5 parse attempts an IST day: every upload that reaches the parser counts, wrong-password and failed ones included, which also caps PDF password guessing at 5 a day. Uploads refused earlier (no tick, over 10 MB, not a PDF) don't count | parser Rules; SH §11.6, §18.2; owner (2026-12-12) |
| Errors                                  | Parser messages shown as is: password required, password incorrect, not a PDF, too large, too short ("Upload at least 3 months"), no transactions, unsupported layout, unreadable. When the statement couldn't be read, the message carries **Add your spends by hand** → P-Entry (§6.19)                                | parser Errors                                     |
| DIS-9                                   | Visible                                                                                                                                                                                                                                                                                                                  | copy-style §7                                     |

Banks with templates first: HDFC, SBI, ICICI, Axis, Kotak; others through the generic parser (plan §3 C; parser Banks).

### 6.14 P-StmtPattern

Average monthly spend; 6 monthly bars with the highest highlighted (partial months labelled); **Where it goes**: top 4 categories with ₹ and %; **Your usual spend**: monthly average per category (rounded up to ₹500), shown as a pattern, not a budget (Q6 **Proposed**); **We found**: salary + date, EMIs and bills, subscriptions (SH §11.7; parser fields). A `balance_mismatch` warning shows "Some rows didn't add up. Check what we found before using it." (**Proposed**). **Use this to set up my tracker** → P-StmtReview.

### 6.15 P-StmtReview ("Check what we found")

| Row                          | Default                                                                                                  | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Source                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Salary and salary day        | On if no salary is saved; off when it differs from the saved salary, with "Your saved salary is ₹50,000" | Turning it on with a different amount first asks with the salary-change ConfirmSheet ("Change your salary?", as P-Setup edit; **Keep my salary** leaves it off) and is then a salary change (§4.10 rule 8). **No tracker yet:** Apply sets the tracker up from the statement's salary day and today's balance, like P-Setup (+50 setup coins and the first plan; J10 "Your tracker is set up from your statement"). Salary and balance are then required | SH §11.6; Q6; owner (2026-12-12)                                                     |
| Each bill found              | On                                                                                                       | Created as a bill with `source = statement`; editable                                                                                                                                                                                                                                                                                                                                                                                                    | SH §11.4, §11.6                                                                      |
| Today's balance              | On, only if the statement ended within the last 7 days; otherwise a field "What's your balance today?"   |                                                                                                                                                                                                                                                                                                                                                                                                                                                          | SH §11.6; parser `closing_balance_paise`                                             |
| Also add this cycle's spends | **Off**                                                                                                  | When on, lists this cycle's debits with likely duplicates of existing entries unticked ("Looks like you already added this"). Only the ticked debits are added                                                                                                                                                                                                                                                                                           | Owner (2026-12-12); the duplicate rule is **Proposed**                               |
| **Apply**                    | —                                                                                                        | Applies ticked items; the plan is not changed; past transactions are **not** stored as entries; only the applied items and the pattern summary are kept ("Applied items only")                                                                                                                                                                                                                                                                           | Q6; site65 privacy ("only the summary is kept"); owner (2026-12-12), conflict-log 47 |

### 6.16 P-Bills

Unpaid bills first, sorted by due date: name, amount, "Due 5 Dec" / "Due in 2 days" / "Due today" / "Not marked paid yet" (no "overdue" alarm wording, R5), category icon. Actions: **Mark paid** (creates a spend in the bill's category, editable; credit-card bills follow categories §8 item 5), **Skip this month**, tap → P-BillEdit. Paid bills move to a "Paid this cycle" group (**Proposed**). **Decided (owner, 2026-12-11; PQ-29):** a bill shows its next due date and can be marked paid early (from N07). Paid shows until that date passes, then next month's appears. A missed date shows "Not marked paid yet" until the next one arrives. Empty: "Add rent, EMIs and bills, and we'll remind you before they're due." If the quiz's Loans & EMIs answer is above ₹0 and no EMI bill exists: "You told us you pay EMIs. Add them for reminders." (**Proposed**).

### 6.17 P-BillEdit

| Field          | Rule                                                                            | Source                               |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| Name           | Required, 2–30 characters (**Proposed**); hint "This name appears in reminders" | SH §11.4; notifications.md §4 rule 5 |
| Amount         | ₹1–₹10,00,000                                                                   | SH §11.4; SH §10.5 range             |
| Due day        | 1–31; 31 = last day of the month                                                | SH §11.4; SH §10.7                   |
| Repeat monthly | Switch, default on                                                              | SH §11.4                             |
| Category       | Default Bills; Rent and EMIs offered first                                      | SH §11.4; D4                         |
| Remind me      | Switch, default on (**Proposed**)                                               | notifications.md N07/N08             |
| Delete         | ConfirmSheet                                                                    | —                                    |

### 6.18 Core logic (SH §10.7 adapted)

1. **Cycle:** from salary day to the day before the next salary day. Salary day 29–31 in a short month = the last day (SH §10.7).
2. **Balance (spending money):** last balance the user entered + salary credits since + income since − spends since − goal deposits since + goal withdrawals since − investment entries since. A `card_bill_payment` doesn't change it (categories §8). "Since" compares `occurred_at_corrected` with the balance base time (sync §9). SH §10.1's "total of all accounts and cash" becomes spending money only, so money moved into goals leaves the balance (**Proposed**; §15).
3. **Salary credit (00:05 on salary day):** add the salary only if at least one spend (or a "No spend today" marker, conflict-log 33) was logged in the last 5 days; otherwise mark the balance outdated and don't add it (SH §10.7).
4. **Outdated:** salary day without the salary added, or the balance is 8+ days old with no entries. Cleared by saving a balance (SH §10.6).
5. **Planned set-asides (reserve):** remaining planned Emergency (plan line − emergency-fund deposits this cycle) + remaining planned Investing (plan line − investment entries − custom-goal deposits this cycle), each floored at ₹0. Config `tracker.reserve_planned_investing` (default on, **Proposed**). Skip path: the custom goals' monthly saving not yet deposited (SH §10.7 "goal set-aside"). A custom goal's monthly saving is fixed at the cycle start; this cycle's net deposits come off it (owner, 2026-12-14).
6. **Left until salary** = balance − unpaid bills due before the next salary day − reserve (SH §10.7).
7. **₹ a day** = left until salary ÷ days to salary, today included; never below ₹0 (SH §10.7).
8. **Plan vs actual and the Roll:** categories §6–§7 (plan §2.3, D5).
9. **Editing and deleting** an entry reverses or adjusts its effect everywhere (SH §10.7 edge cases).
10. **Streak:** a day counts with at least one entry or a "No spend today" marker created that IST day (SH §10.7; sync §9 streak credit; §9.5).
11. **Server authority:** the phone computes balance, ₹ a day and plan vs actual for instant display; the server's values win after sync. Coins and streaks are server-only (sync §2).

### 6.19 States, edge cases, events, acceptance, dependencies

**States and edge cases**

| Case                            | Behaviour                                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tracker not set up              | Home and Spends show the setup card; the add bar and P-AddSheet open P-Setup first with "Set up your money to start tracking" (**Proposed**: balance maths need a base) |
| Offline                         | Entries save to the outbox with "Waiting to sync"; balance and ₹ a day update locally; other actions disabled (sync §1)                                                 |
| Negative balance                | Allowed; "Update your balance" (SH §10.7)                                                                                                                               |
| Entry dated in a closed cycle   | Accepted within 7 days of the close, else "That month is closed. Change the date or delete this entry." (sync §9; conflict-log 63)                                      |
| Statement parse fails           | Parser message + "Add your spends by hand" link to P-Entry                                                                                                              |
| Two bills same day              | Both listed; one push per bill (notifications.md N07)                                                                                                                   |
| Salary day 31 in a 30-day month | Credit on the 30th (SH §10.7)                                                                                                                                           |
| 200% text                       | Balance card stacks stats vertically                                                                                                                                    |

**Analytics events:** `tracker_setup_started`, `tracker_setup_completed`, `first_spend_guided`, `entry_added`, `entry_edited`, `entry_deleted`, `no_spend_marked`, `voice_started`, `text_parsed`, `parse_saved`, `balance_updated`, `balance_outdated_shown`, `salary_credited`, `cycle_viewed`, `statement_suggestion_shown/_tapped/_dismissed`, `statement_upload_started`, `statement_uploaded`, `statement_parsed`, `statement_failed`, `statement_applied`, `bill_added`, `bill_marked_paid`, `bill_skipped`, `bill_deleted`, `sync_completed`, `sync_failed` (events.md §4.1, §4.4).

**Acceptance criteria**

1. **Given** balance ₹20,000 entered on the 10th, salary day the 1st (30-day month), an unpaid ₹5,000 bill due on the 20th and a remaining planned set-aside of ₹6,000, **then** left until salary is ₹9,000 and ₹ a day is ₹9,000 ÷ 21 = ₹429 (today counts).
2. **Given** a spend saved offline, **then** the toast shows within 400 ms, the row shows "Waiting to sync", and ₹ a day updates at once.
3. **Given** "Lunch 250, auto 80", **when** parsed, **then** two items appear: ₹250 Food and ₹80 Travel, and "Save 2 spends" saves both.
4. **Given** no spend in the 5 days before salary day, **then** at 00:05 the salary is not added, the balance is outdated, and Home shows the outdated card until a balance is saved.
5. **Given** an entry is deleted, **then** balance, ₹ a day, bucket totals and the Roll draw revert.
6. **Given** a statement with salary ₹52,000 when ₹50,000 is saved, **then** the salary row is off by default and turning it on shows the salary-change ConfirmSheet.
7. **Given** a statement upload, **then** the statement tick must be ticked every time, and after parsing the file is not stored anywhere (parser "Memory only").
8. **Given** a bill due on the 5th, **then** N07 is sent on the 3rd at 10:00 am and N08 on the 5th at 10:00 am unless marked paid.
9. **Given** the skip path, **then** P-Setup asks salary; **given** the quiz was done with a salary, **then** P-Setup doesn't ask it.
10. **Given** a credit-card bill marked paid with "Yes, I added them", **then** no spend is created and the balance doesn't change.

**Dependencies:** WS1 tracker maths and text parser; WS5 parser (statement-parser.md); WS6 entries batch sync, bills, statements apply, salary-credit and bill jobs; WS3 outbox; Q6, Q10 sign-off.

---

## 7. Area D: Goals

**Owner:** WS8 (screens) · WS6 (`/goals`, deposits, reward checks) · WS1 (goal maths, anti-fraud predicate). **Journeys:** J1 step 17, J16.

### 7.1 Goal and user stories

**Goal.** Give every rupee saved a name and a finish line, with the emergency fund as the goal that moves the user's level (plan §3 D; plan §4 stage 4).

| #     | As a…    | I want…                                       | So that…                                                  |
| ----- | -------- | --------------------------------------------- | --------------------------------------------------------- |
| D-US1 | new user | a first goal suggested from my next milestone | I start saving without having to think (plan §4 stage 4)  |
| D-US2 | user     | to track a phone, trip or wedding fund        | I see progress towards things I care about (SH §10.2)     |
| D-US3 | user     | to see how much to save each month and day    | the target feels doable (SH §10.2)                        |
| D-US4 | user     | to feel progress at 25/50/75/100%             | I keep going (plan §3 D; goal-gradient, plan §5.1 rule 7) |

### 7.2 P-Goals

| Element                   | Rule                                                                                                                                                                                                                                                                          | Source                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Emergency fund card (top) | If created: GoalProgress, saved of target, "₹7,500 a month · about 7 months". If not: "Start your emergency fund" with the suggested target → P-GoalEdit                                                                                                                      | plan §3 D                                |
| Custom goals              | GoalProgress, name, "₹6,000 of ₹15,000 · by Mar", "₹1,500 a month" → P-GoalDetail                                                                                                                                                                                             | SH §10.3                                 |
| **New goal**              | → P-GoalEdit. At 5 custom goals: disabled with "You can have 5 goals at a time. Finish or delete one to add another." (**Proposed** copy)                                                                                                                                     | SH §11.3 (free, plan §2.3)               |
| Achieved                  | Collapsed group of finished goals with the badge                                                                                                                                                                                                                              | SH §13.6                                 |
| Empty                     | "What are you saving for?" with the six custom tiles of §7.4; a tap opens P-GoalEdit with that tile chosen and no amount. No **New goal** button here: "Something else" does its job (owner, 2026-12-23); the picture stays. No prices, brands or suggested amounts on a tile | plan §5.2; interaction-pass GL2 (CL 105) |

### 7.3 P-GoalDetail

GoalProgress with 25/50/75/100% markers; saved, target, by date; "Save ₹X a month (about ₹Y a day)"; for a custom goal, **By when?**: a slider with − and + that previews the monthly amount for another month, 1 to 24 months ahead (range **Proposed**), saved only with **Use this date** (needs internet; [interaction-pass.md](../design/interaction-pass.md) GD1); deposits and withdrawals list; **Add money**, **Take money out** → P-Deposit; **Edit** → P-GoalEdit; **Delete** → ConfirmSheet (if goal coins were credited in the last 30 days: "Coins from this goal that you haven't spent will be taken back.", SH §13.4; conflict-log 34). Achieved state: badge, "You did it", **Start a new goal**.

### 7.4 P-GoalEdit (new, edit, suggested)

| Field                 | Rule                                                                                                                                                                                | Source                      |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Goal tiles            | New phone, Trip, Emergency fund, Bike, Wedding, Education, **Something else** (name field, 2–30 characters, **Proposed**); one selected                                             | SH §10.2                    |
| Target amount         | Required, ₹500–₹50,00,000                                                                                                                                                           | SH §10.2                    |
| By when               | 3 / 6 / 12 months (default 6); no date picker in V1 (conflict-log 106)                                                                                                              | SH §10.2                    |
| Save every month card | (target − saved) ÷ months left; "That's about ₹X a day" = monthly ÷ 30, rounded                                                                                                     | SH §10.2                    |
| **Start my goal**     | Saves (needs internet, sync §1); first goal +25 coins                                                                                                                               | SH §10.2, §13.3             |
| Later (link)          | Skips; Spends shows a "Set a goal" card                                                                                                                                             | SH §10.2                    |
| Suggested mode        | Emergency fund pre-filled with the next milestone target and the line "Reach ₹50,000 → The Strategist". Monthly = the plan's Emergency line; "by when" = the engine ETA (read-only) | plan §4 stage 4; PR-BRD §03 |

### 7.5 P-Deposit

Amount (₹1 upwards; deposits above the target are allowed and progress stops at 100%, **Proposed**), empty at first, with chips for this month's amount and the last deposit when adding money ([interaction-pass.md](../design/interaction-pass.md) GD2), date (today by default, current cycle; a deposit dated in the cycle that just closed, such as one saved offline before salary day, is still taken for 7 days, as entries are: CL 63, owner 2026-12-23), **Save**. "Take money out" mode: amount up to the saved amount; neutral copy, no warning tone (R5). Taking money out is online only; a deposit made offline waits in the outbox and shows "+₹500 · Waiting to sync" on the goal until it syncs (sync §1, §11; conflict-log 103). After save: toast, or the milestone sheet when a milestone is crossed, then P-LevelUp if an emergency-fund deposit raised the level.

### 7.6 Rules

1. **Emergency fund goal** is a system goal, created only when the user accepts it (suggested, never forced: plan §5.2). Its target is the next emergency-fund level from PR-ID §3 (1×, then 3×, then 6× monthly salary) and steps up automatically when reached (**Proposed**). Its opening saved amount is the quiz Step 4 answer; the opening amount is not a deposit and crosses no milestones for coins (**Proposed**).
2. **Limits:** emergency fund + up to 5 custom goals (SH §11.3; free while Plus is off, plan §2.3).
3. **Money movement:** deposits leave the spending balance; withdrawals return to it (§6.18 rule 2). Custom-goal deposits count against the plan's Investing reserve (§6.18 rule 5, **Proposed**).
4. **Milestones** 25/50/75/100%, first crossing only. Coins: 25 each at 25/50/75% when the target is ≥ ₹2,000 (SH §13.3; site65 "Goal coins need a goal of ₹2,000+", **Proposed** scope).
5. **Goal achieved** (+250 coins) only if all hold: goal ≥ 30 days old; target ≥ ₹2,000; ≥ 4 separate deposits; balance updated in the last 7 days. At most one achieved-goal reward a month (SH §13.3–§13.4). SH's "balance ≥ goal amount" check is dropped because goal money is no longer in the spending balance (**Proposed**; §15).
6. **Reversal:** goal deleted or target lowered within 30 days after a reward → the coins still unspent are reversed with a ledger `reverse` row; coins already spent aren't taken back, and the balance never goes below zero (SH §13.4, §13.7; conflict-log 34).
7. **Recalculation:** each emergency-fund deposit or withdrawal re-runs the assessment (§4.10 rule 7).
8. **Celebrations** for milestones are in-app (a sheet, no success haptic: conflict-log 66); N15 only when the milestone happens in the background (notifications.md G9, N15). A deposit queued offline that syncs within 5 minutes of being saved shows the same sheet in the app when it syncs, over whatever screen is open; no push (owner, 2026-12-23).
9. **North star:** a deposit to the emergency fund or a goal counts as "saved this month" (plan §3 KPIs).
10. **Goal tip** from insights can propose a new date; the user confirms in P-GoalEdit (SH §12.6).

### 7.7 States, events, acceptance, dependencies

**States:** loading skeleton; empty; offline (cached list; create, edit and take money out disabled with "Needs internet"; deposits wait to sync, conflict-log 103); limit reached; achieved; provisional (emergency-fund suggestion built on a provisional result shows the chip).

**Events:** `goal_suggestion_shown`, `goal_created`, `goal_deposit_added`, `goal_withdrawal_added`, `goal_milestone_reached`, `goal_edited`, `goal_deleted`, `goal_tip_tapped` (events.md §4.5).

**Acceptance criteria**

1. **Given** target ₹15,000, saved ₹6,000, 6 months left, **then** "Save ₹1,500 a month" and "about ₹50 a day" show.
2. **Given** 5 custom goals, **then** New goal is disabled with the limit message.
3. **Given** a goal of ₹1,500, **when** it crosses 50%, **then** the milestone sheet shows and no coins are credited.
4. **Given** a ₹20,000 goal that is 31 days old with 4 deposits and a balance updated 3 days ago, **when** it reaches 100%, **then** 250 coins are credited once and the Goal Achiever badge is awarded the first time.
5. **Given** that reward, **when** the target is lowered 10 days later, **then** 250 coins are reversed and coin history shows "Reversed: goal target lowered".
6. **Given** a 250-coin goal reward of which 200 coins were spent on streak freezes, **when** the goal is deleted 10 days later, **then** the 50 unspent coins are reversed and the balance is 0, never negative (conflict-log 34).
7. **Given** the plan §11 parity profile (The Grinder, milestone ₹50,000 → The Strategist), **when** an emergency-fund deposit takes the fund to ₹50,000, **then** the assessment re-runs and P-LevelUp shows The Strategist.
8. **Given** a deposit of ₹2,000, **then** the spending balance falls by ₹2,000 and left until salary updates.

**Dependencies:** WS1 goal maths and anti-fraud predicate; WS6 goals API and coin ledger; §6.18 balance rules; Q-list items on emergency-fund target steps and opening amounts.

---

## 8. Area F: Insights (plan vs actual, money type, grade, day map, monthly read)

**Owner:** WS8 (screens) · WS6 (`/insights/*`, cycle close) · WS1 (insight maths). **Journeys:** J6, J7.

### 8.1 Goal and user stories

**Goal.** Show where the money went in plain words and simple labelled charts, against the user's own plan and history, never against other people (plan §3 F; plan §5.1 rules 9–10).

| #     | As a… | I want…                            | So that…                                            |
| ----- | ----- | ---------------------------------- | --------------------------------------------------- |
| F-US1 | user  | to see each bucket against my plan | I know what to adjust (plan §2.3)                   |
| F-US2 | user  | to know my spending style          | I understand my habits (SH §12.7)                   |
| F-US3 | user  | a monthly read on salary day       | I close the month and start fresh (plan §4 stage 9) |
| F-US4 | user  | to see which days I spend most     | I can plan around them (SH §12.5)                   |

### 8.2 P-Insights (Spends → Insights view)

| #   | Element                   | Rule                                                                                                                           | Source                   |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| 1   | Header line               | "₹14,800 spent so far" and, from the second cycle, "8% less than last month" (or "more"), plain ink, no colour judgement       | SH §12.3                 |
| 2   | Plan vs actual            | The 5 buckets (categories §3) with labelled bars: actual vs planned and the status in words (categories §6). Tap → P-Bucket    | plan §2.3; D4            |
| 3   | Monthly Roll card         | Available, used, left, and excess beyond the Roll in words (categories §7)                                                     | D5                       |
| 4   | Money type card (dark)    | Type name + proof line + grade chip (from the 4th salary day) → P-MoneyType; locked: "Your money type unlocks after 10 spends" | SH §12.3, §12.7          |
| 5   | Insight tiles ×2          | Two highest-scoring insights from the pool (§8.11); tap → P-EntryList filtered                                                 | SH §12.3, §12.6          |
| 6   | Goal tip                  | "Cut 2 food orders a week and your phone comes 3 weeks early" → P-GoalEdit; shown only if it moves the date ≥ 2 weeks          | SH §12.6                 |
| 7   | Day by day                | → P-DayMap                                                                                                                     | SH §12.3                 |
| 8   | Your month                | "Your month so far" and past reads → P-MonthlyRead                                                                             | SH §12.9                 |
| 9   | Report card               | → P-Grade                                                                                                                      | SH §12.8                 |
| —   | No-plan state (skip path) | Buckets show actuals only + "Find your money level to see your plan"; Roll card hidden                                         | D2; categories §3 note 4 |
| —   | Too little data           | Fewer than 10 spends in the cycle: tiles replaced by "Add a few more spends to unlock your insights"                           | SH §12.6                 |

Shugyo's 50·30·20 "ideal" lines and Healthy/Okay/Low labels are replaced by plan-vs-actual per PaisaRoll bucket (CL 3–4; plan §2.3). No pie or donut charts (plan §5.7 rule 8).

### 8.3 P-Bucket

Week / Month / Year segment (free, plan §2.3); bucket card with total, planned and status in words; **What's inside**: each category with amount and, once enough cycles have closed, "18% more than usual · 14 spends" (vs own 3-cycle average, SH §12.6; how many closed cycles are needed is open question Q9 WS1-22); last 3 months bars. Tapping a bar here or in Year prints its full amount with **See entries**, which opens that cycle's entries (all buckets, because P-EntryList has no bucket filter yet; interaction-pass.md IN2). Tapping a category opens P-EntryList with that category's entries for this cycle; the button **Move a category to another bucket**, under the list, opens P-CategoryMap (conflict-log 98, Q34; replaces SH §12.4's "Tap any category to move it").

### 8.4 P-CategoryMap

Rules in categories §5: any category to any bucket; applies to the current cycle onward; closed cycles keep their map; "Reset to default"; confirmation in words when Lifestyle is involved. Needs internet to change (categories §5 rule 2).

### 8.5 P-DayMap

Calendar heatmap for the cycle (Sun–Sat columns): a day the user marked "No spend today" = no-spend day (conflict-log 33); a day with nothing logged = "Nothing logged", never a no-spend day (R2); below ₹300 light; ₹300–₹799 medium; ₹800+ dark (bands in config `insights.daymap_bands_inr = [300, 800]`); today outlined; future days dashed; a legend with words, not colour alone (SH §12.5; plan §5.2 charts). Facts: no-spend days vs last cycle, biggest weekday average, biggest day. Weekday average bars. Tap a day → that day's entries with edit (SH §12.5). Colours come from the PaisaRoll tokens, not SH's gold/orange (plan C7).

### 8.6 P-MoneyType (sheet)

How the type is decided, in words; the last 6 months' types; "So far this month" label mid-cycle (SH §12.3, §12.7).

**Money type rules** (SH §12.7; thresholds re-based on PaisaRoll buckets and kept in config, plan §2.3, CL 6):

1. Unlock: ≥ 10 spends and ≥ 15 days since the first spend (SH §12.7 step 1; **Proposed** reading of "15 days of data").
2. The 15 types and their qualify rules, strengths and proof lines are SH §12.7's, with these re-basings (**Proposed**, config `insights.money_type.*`): "Saved" = emergency-fund and goal deposits + investment entries in the cycle; Payday Splurger uses Lifestyle spend in the first 5 days after salary; Steady Planner = all 5 buckets within plan; Weekend/Night/Early/What/How rules unchanged.
3. Names: SH §12.7 names live in config. Proposed renames: Shopaholic → "Shopping Lover", Payday Splurger → "Payday Treater" (**Proposed**, `copy-style.md` §6: no labels that shame); until signed off, the SH names show with kind proof lines only.
4. Selection steps 2–7 exactly as SH §12.7 (good news first; no 3-month repeat unless strong; ties Saving > How > When > What; Balanced fallback; one "also" type).
5. Mid-cycle shows "So far this month"; locks on salary day; Insights and the monthly read match for a closed cycle (SH §12.7).

### 8.7 P-MoneyTypeReveal

Story card on first unlock (plan §4 stage 8): type name, art, proof line, "also" type; **Share** → P-Share (type name only); **See my insights** → P-Insights. Shown once (journeys AR8).

### 8.8 P-Grade (report card)

Each category graded against the user's own 3-cycle average: A = at or below the average or within +5%; B = +5% to +15%; C = +15% to +30%; D = over +30%. Overall grade weighted by spend share, mapped to A, A−, B+, B, B−, C+, C, D. "Fix one thing" = the worst-graded category with the largest spend (SH §12.8). The first grade comes on the 4th salary day, against a full 3-cycle average; until then the read says "Building your baseline" (conflict-log 32). Whether a short first cycle counts toward the baseline is PQ-45 (**Proposed**: no). The grade is about spending against the user's own history, never the identity score (R1).

### 8.9 P-MonthlyRead ("Your month")

Created at cycle close for the cycle that just ended; also "Your month so far" from Insights (SH §12.9). Five story cards with progress bars, swipe or tap (plan §3 F; plan §5.2):

| #   | Card                  | Content                                                                                                                                                                                                                                | Source                                     |
| --- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Headline              | Saving first: "You saved ₹2,500 for your phone" / emergency-fund progress. Nothing saved: the habit ("You logged on 18 days this month"), never shame                                                                                  | SH §12.9; plan §5.2 kind voice             |
| 2   | Your month in numbers | Spent, biggest day (opens that day’s entries), top category (opens that category for the month), no-spend days; plan check in words ("3 of 5 buckets within plan"); Roll carried forward ("₹1,500 of your Roll carries into December") | SH §12.9; D5                               |
| 3   | Report card           | Grade, vs last month, fix one thing; before the 4th salary day: "Building your baseline"                                                                                                                                               | SH §12.8–12.9; conflict-log 32             |
| 4   | Money type            | Type, proof, "also"                                                                                                                                                                                                                    | SH §12.9                                   |
| 5   | Next month            | Next milestone and ETA; level-up teaser when the level rose ("Something changed in your money level…" → P-LevelUp; conflict-log 105)                                                                                                   | plan §5.2 "ends on next month's milestone" |

Rules: a card appears only when it has enough data (plan §5.2); the selected Wrap theme styles the cards (§9.4); late entries accepted within 7 days add the note "Updated with late entries" (sync §9); Done → P-LevelUp if the level changed, then the I09 invite prompt the first time (plan §4 stages 9–10).

### 8.10 P-Share

ShareCard preview with the user's theme and PaisaRoll branding; content: identity, tagline and next milestone name only (plan §3 F; owner, 2026-12-07, conflict-log 67). From P-MoneyTypeReveal the card shows the money type name and its one-line description instead; **never** amounts, salary, balance or grade details (plan §3 F; SH §12.9 "no balance or salary"). Footer DIS-12. **Share on WhatsApp** / system share sheet. V1 shares the identity variant as text (the card is an on-screen preview, so its text scales normally); an image share needs a capture library and an ADR (**Proposed**). The next milestone name is the next level's name, e.g. "Next: The Strategist" (owner, conflict-log 107).

### 8.11 Insight pool (Home micro-insight and Insights tiles)

1. **Pool** (SH §12.6): days of work (category spend ÷ (salary ÷ 30), 1 decimal); goal share (amount ÷ goal target × 100); vs usual ((this cycle − 3-cycle average) ÷ 3-cycle average); merchant group; biggest day; category jump ≥ 15%; no-spend days; subscriptions; goal tip.
2. **Early pool** before 10 spends (**Proposed**, plan §4 stage 6 needs one a day from day 1): days to salary, streak progress, Roll left, next bill, goal progress, emergency-fund progress.
3. **Selection:** Home shows one a day; Insights shows the top two by score. Never the same insight on consecutive days (Home) or two cycles in a row (tiles) (SH §12.6; plan §4). Per-insight cooldown 7 days (**Proposed**, config `insights.cooldown_days`).
4. **Tone:** saving news first; no comparison with other people; no shaming words (R5; `copy-style.md` §6).

### 8.12 States, events, acceptance, dependencies

**States:** loading (skeleton bars); too little data; building baseline; no plan; offline (cached last values; money type, grade and monthly read need the server beyond the cache, sync §1); dark (charts have dark variants with labels).

**Events:** `insights_viewed`, `bucket_opened`, `category_remapped`, `daymap_opened`, `daymap_day_opened`, `insight_tile_tapped`, `goal_tip_tapped`, `money_type_unlocked`, `money_type_viewed`, `grade_viewed`, `monthly_read_generated`, `monthly_read_opened`, `monthly_read_card_viewed`, `monthly_read_completed`, `share_card_created` (events.md §4.7).

**Acceptance criteria**

1. **Given** 9 spends in the cycle, **then** insight tiles show "Add a few more spends to unlock your insights".
2. **Given** Lifestyle plan ₹5,000, Roll available ₹2,500 and Lifestyle spent ₹6,000, **then** the Lifestyle row reads "Roll covered ₹1,000" and the Roll card shows ₹1,500 left (categories §7 table).
3. **Given** a closed cycle, **then** its money type in Insights equals the one in its monthly read.
4. **Given** the 3rd salary day, **then** the report card shows "Building your baseline"; **given** the 4th salary day with 3 full cycles closed, **then** it shows a grade (conflict-log 32).
5. **Given** the share card, **then** it contains no rupee amount and no grade letter.
6. **Given** Fun moved to Daily needs, **then** the current cycle recalculates and a closed cycle's read is unchanged.
7. **Given** any chart, **then** it has a text title and a screen-reader description, and no information is carried by colour alone.

**Dependencies:** WS1 insight maths (money type, grade, day-map bands); WS6 cycle close and monthly summaries; art (3 Wrap backgrounds, plan §5.8); Q4 (theme names), money-type re-basing sign-off (CL 6).

---

## 9. Area E: Habits and rewards (streaks, freezes, coins, badges, themes, check-in, referrals)

**Owner:** WS8 (screens) · WS6 (`/streak`, `/coins`, `/badges`, `/themes`, `/referrals`, `/insights/weekly-checkin`, 01:00 and 02:00 jobs) · WS1 (streak, coin and referral predicates). **Journeys:** J4, J5, J9, J18.

### 9.1 Goal and user stories

**Goal.** Reward healthy habits (logging, saving, staying within plan), never transaction volume, inside a closed loop with no cash value (plan §5.1 rule 8; plan §3 rule 7).

| #     | As a…                              | I want…                                         | So that…                                          |
| ----- | ---------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| E-US1 | user                               | a streak for logging every day                  | I build the habit (SH §10.7)                      |
| E-US2 | user who misses a day now and then | to protect my streak with coins                 | one bad day doesn't wipe my progress (D6)         |
| E-US3 | user                               | coins for good habits and things to use them on | progress feels rewarding (SH §13)                 |
| E-US4 | user                               | a short weekly check-in                         | I see my week and one thing to try (plan C4)      |
| E-US5 | happy user                         | to invite friends                               | they get the same help and I earn coins (plan D8) |

### 9.2 P-Rewards

| Element        | Rule                                                                                                                                                | Source              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Balance card   | Coin balance from the ledger; "+N pending" while unsynced; next expiry "60 coins expire on 31 Dec"                                                  | SH §13.2; sync §10  |
| Streak card    | Current streak, freezes held (0–2), **Get a freeze** → P-FreezeSheet                                                                                | D6                  |
| Earn coins     | Up to 4 live tasks with progress chips ("In progress", "2 days left", "Earned 20"); **All ways to earn** → full list (§9.9 table)                   | SH §13.2            |
| Use coins      | Streak freeze (50) and Themes for your month → P-Themes. Affordable items show **Use**; others show how many more coins are needed, without urgency | SH §13.2; plan §5.2 |
| Badges         | Grid of 6; earned in full colour, locked in grey with "Locked" and how to earn → P-BadgeSheet                                                       | SH §13.6            |
| Invite friends | → P-Referral                                                                                                                                        | plan D8             |
| History        | → P-CoinHistory                                                                                                                                     | SH §13.2            |
| DIS-8          | Visible                                                                                                                                             | copy-style §7       |

Hidden while their features are off: Plus redemption (990), memberships, score refresh, and "Plus users earn 2×" (plan C5, C6).

### 9.3 P-CoinHistory

Ledger list, newest first: earned, spent, expired, reversed, each with reason in words, amount (+/−) and date (SH §13.2, §13.7). Pending items are labelled until the server confirms.

### 9.4 P-Themes (Wrap themes)

Classic (free, default) plus two paid themes, re-coloured to the PaisaRoll palette; prices 50 and 100 coins (SH §13.5–§13.6; final names Q4). Bought once, kept forever. Tap → preview of a monthly-read card → **Use** (owned) or **Buy** (ConfirmSheet "Use 50 coins for {theme}?"). Buying needs internet (sync §1).

### 9.5 Streaks and freezes (P-StreakSheet, P-FreezeSheet)

1. **Strict daily streak:** consecutive IST days with at least one entry or a "No spend today" marker (SH §10.7; §6.18 rule 10).
2. **Logged day** = the IST date of `occurred_at_corrected`; events arriving more than 48 h after saving count on the day received; backdating never repairs a streak (sync §9; D6).
3. **Freeze:** 50 coins; hold at most 2; applied automatically by the 01:00 job on a missed day; no repair after a break; never sold for money (D6).
4. A frozen day keeps the streak alive but doesn't add a day to it; held freezes don't expire (**Proposed**).
5. A late qualifying entry for the frozen day within 48 h returns the freeze (sync §10).
6. **Broken streak:** reset to 0; no push; Home shows the fresh-start card (I03); no offer to buy anything on that card (plan §5.2, §5.7 rule 12).
7. **P-StreakSheet** explains the rules in words and shows freezes held. **P-FreezeSheet** is a ConfirmSheet "Use 50 coins for a streak freeze? It covers one missed day." Errors: "You already have 2 freezes", "You need 50 coins. You have 30.", offline "Needs internet". No countdowns or "last chance" wording (plan §5.2 CCPA).

### 9.6 P-CheckIn (weekly check-in)

1. **When:** first on reaching a 7-day streak (plan §4 stage 7); then weekly, generated for Sunday 7 pm (Q3, **Proposed**). Available until the next one.
2. **Cards (up to 5, Proposed content; plan C4 names the feature but no source defines the cards):** (1) Your week: days logged and streak, with that week's seven-day strip, hidden in a week with nothing logged; (2) Spent this week and Lifestyle left this cycle, with the Lifestyle bar and its planned and spent amounts printed (interaction-pass CI1; `Checkin.weekDays`, `lifestylePlannedPaise`); (3) One win (a goal deposit, no-spend days, a bucket within plan); (4) One thing to try next week, from the next steps or insights, with one button to where the step is done, from the same table as P-Level's steps (interaction-pass CI2, LV1; investing gets none); (5) Coming up: bills due and days to salary. The first check-in adds the freeze intro (I04).
3. Cards show only with data (plan §5.2). **Done** on the last card: +10 coins, once a week (**Proposed**).
4. Full screen, tab bar hidden (plan §4 navigation).

### 9.7 Badges (P-BadgeSheet)

| Badge         | Earned when                                                                                 | Source                    |
| ------------- | ------------------------------------------------------------------------------------------- | ------------------------- |
| Goal Achiever | First goal reaches 100%; icon follows the goal                                              | SH §13.6; plan §3 E       |
| 7-Day Streak  | First 7-day logging streak                                                                  | SH §13.6                  |
| No-Spend Hero | 8 days marked "No spend today" in one cycle                                                 | SH §13.6; conflict-log 33 |
| ₹10K Saver    | ₹10,000 saved in total: net deposits into goals and the emergency fund (**Proposed** "net") | SH §13.6                  |
| A Grade       | An overall A report card                                                                    | SH §13.6                  |
| Squad Builder | 3 friends qualified through the user's invites                                              | plan §2.3                 |

Earned badges show on P-You and goal cards; on share cards except ₹10K Saver (§8.10). Sheet: art, name, how it was earned, date.

### 9.8 Referrals (P-Referral)

| Element                       | Rule                                                                                                                                                                                                                                                                                      | Source                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Code card                     | The user's code (8 characters, conflict-log 79; ADR 0200), **Copy**                                                                                                                                                                                                                       | plan §3 B                          |
| How it works                  | "Earn 100 coins when a friend finishes setting up PaisaRoll. Up to 5 a month."                                                                                                                                                                                                            | plan §2.3                          |
| **Share on WhatsApp** / Share | Message with the link `https://paisaroll.com/r/{CODE}` (W-02; the app's App Links already use `/r/`)                                                                                                                                                                                      | plan D17                           |
| Invite status                 | Counts by status: Joined, Finishing setup, Rewarded, Not eligible. Joined is the total who signed up with the code; Finishing setup is those without a tracker yet or held for review; Rewarded and Not eligible are outcomes. No friend names or numbers (**Proposed**). No ranking (R5) | plan §3 rule 5; owner (2026-12-14) |
| Empty                         | "No invites yet. Share your code with a friend whose salary disappears by the 20th." (copy from I09)                                                                                                                                                                                      | notifications.md I09               |

**Qualification** (plan §2.3; CL 15): the friend's phone and device are both new to PaisaRoll; the device passes Play Integrity / App Attest; the friend finishes tracker setup. Reward 100 coins to the inviter, at most 5 a calendar month. Squad Builder at 3. The friend gets no reward in V1 (**Proposed**). Android attribution uses the Play Install Referrer; iOS uses the typed code (§5.5).

**Decided (owner, 2026-12-14):**

- **Failures, split by certainty:** a phone or device seen before is Not eligible at once; a failed or missing attestation is held for support (A-07).
- **Monthly cap:** past the month's 5, a qualified friend pays nothing, now or later (engine-spec §17.12 RF-3), shows as Not eligible with `monthly_cap`, and still counts for Squad Builder.

### 9.9 Coin rules

**Ground rules** (SH §13.1; plan §3 rule 7; R7): no cash value; no cash-out, transfer, withdrawal or vouchers; can't be bought with money; spent only inside PaisaRoll; never linked to loans; expire 12 months after earning, oldest first (FIFO); the balance is always computed from the ledger (`earn`, `spend`, `expire`, `reverse`) (SH §13.7). Internally 10 coins = ₹1 for cost tracking only; the app never shows coins as rupees (SH §13.1).

**Earning** (SH §13.3 adapted)

| Action                                                    | Coins   | Limit                                    | Source                          |
| --------------------------------------------------------- | ------- | ---------------------------------------- | ------------------------------- |
| Finish tracker setup                                      | 50      | Once                                     | SH §13.3                        |
| Create first goal                                         | 25      | Once                                     | SH §13.3                        |
| Goal reaches 25%, 50%, 75%                                | 25 each | Per goal; target ≥ ₹2,000 (**Proposed**) | SH §13.3; site65                |
| Goal achieved                                             | 250     | 1 a month; §7.6 rule 5 checks            | SH §13.3–13.4                   |
| 7-day logging streak                                      | 20      | Each completed 7 days (weekly)           | SH §13.3                        |
| No-spend day ("No spend today" tap)                       | 5       | 8 a month                                | SH §13.3; conflict-log 33       |
| Lifestyle within plan at cycle end without using the Roll | 50      | Monthly                                  | plan §2.3; categories §7 rule 9 |
| Balance never outdated in the cycle                       | 20      | Monthly                                  | SH §13.3                        |
| Weekly check-in completed                                 | 10      | Weekly                                   | **Proposed**                    |
| Friend qualifies with your code                           | 100     | 5 a month                                | plan §2.3                       |

**Caps and checks:** daily cap 200 coins from habit rewards (streak, no-spend, monthly habit coins, check-in); one-time, goal and referral coins are outside the cap (**Proposed** split; SH §13.4 "daily cap 200 coins from habits"). One account per phone number and device (SH §13.4). Award keys are unique per user, reason and period so retries can't double-award (sync §10).

**Spending** (SH §13.5 adapted): streak freeze 50 (D6); Wrap themes 50 and 100 (SH §13.5; site65's "50–150" not used, §15). Redeem through a ConfirmSheet; debits the ledger (SH §13.5). Online only.

**Expiry:** nightly 02:00 job; N17 push 30 days before (SH §13.7; notifications.md N17).

### 9.10 States, events, acceptance, dependencies

**States:** loading; offline (cached balance and streak, buying disabled, pending chips); empty history; insufficient coins; max freezes held.

**Events:** `streak_extended`, `streak_frozen`, `streak_reset`, `no_spend_marked`, `freeze_offer_viewed`, `freeze_purchased`, `freeze_purchase_failed`, `coins_earned`, `coins_spent`, `coins_expired`, `coins_reversed`, `theme_bought`, `theme_applied`, `badge_earned`, `checkin_available`, `checkin_opened`, `checkin_card_viewed`, `checkin_completed`, `referral_prompt_shown`, `referral_screen_viewed`, `referral_link_shared`, `referral_install_attributed`, `referral_signed_up`, `referral_qualified`, `referral_rewarded`, `referral_rejected` (events.md §4.6).

**Acceptance criteria**

1. **Given** 1 freeze held and a missed day, **then** at 01:00 the freeze is used, the streak is unchanged, and N13 is sent at 9 am.
2. **Given** no freeze and a missed day, **then** the streak resets, no push is sent, and the next Home open shows I03.
3. **Given** 2 freezes held, **then** buying a third is blocked with "You already have 2 freezes".
4. **Given** an entry saved offline on Monday and synced on Thursday, **then** it does not credit Monday's streak day.
5. **Given** 190 habit coins earned today, **when** a 20-coin streak reward is due, **then** only 10 are credited (cap 200).
6. **Given** coins earned on 1 Jan 2027, **then** they expire on 1 Jan 2028 and N17 is sent on 2 Dec 2027.
7. **Given** a friend on a device already used with PaisaRoll, **then** no reward is credited and the status shows "Not eligible".
8. **Given** 5 rewarded referrals this month, **then** a 6th qualifying friend gives no coins this month and the status explains when new ones count.
9. **Given** any screen, **then** coins are never shown as rupees and no option buys coins with money.

**Dependencies:** WS6 jobs (coins 01:00, expiry 02:00, check-in), ledger and referral fraud checks; WS2 attestation; art (badges, themes); Q3, Q4.

---

## 10. Area G: You (profile, reminders, privacy, export, delete, help, legal)

**Owner:** WS8 (screens) · WS2 (`/me`, `/consents`, `/privacy/*`, `/devices`) · WS6 (notification prefs). **Journeys:** J13, J14, J15.

### 10.1 Goal and user stories

**Goal.** One calm place for the user's details, choices and rights, where withdrawing consent is as easy as giving it (plan §5.2 "Settings and consent"; DPDP §6).

| #     | As a…               | I want…                                        | So that…                              |
| ----- | ------------------- | ---------------------------------------------- | ------------------------------------- |
| G-US1 | user                | to change my salary, plan inputs and reminders | the app stays right for me (SH §14.1) |
| G-US2 | user                | to see and change what I agreed to             | I stay in control (consents §4.8)     |
| G-US3 | user                | to download or delete my data                  | I can use my rights (SH §14.2)        |
| G-US4 | user with a problem | to chat or call a person                       | I get help quickly (D12)              |

### 10.2 P-You

The rows sit in three groups, each with a small heading, and every row has an icon tile: **Your money** (Your level to Categories), **Habits** (Rewards, Invite friends, Reminders), **App** (Haptics to About & legal). The order below doesn't change (interaction-pass YO1; **Proposed** groups and icons).

Rows in order (SH §14.1 adapted): profile card (initial avatar, name, masked mobile "+91 ••••• ••210", email, **Edit**) → P-ProfileEdit · Your level → P-Level · Plan inputs → P-PlanInputs · Salary and salary date → P-Setup (edit) · My goals → P-Goals · Bills & EMIs → P-Bills · Categories → P-CategoryMap · Rewards → P-Rewards · Invite friends → P-Referral · Reminders → P-Reminders · Haptics (Switch, default on) · Appearance "Follows your phone" (information only, D8) · Privacy & consents → P-Privacy · Help → P-Help · Tools: EMI calculator → P-EMI · About & legal → P-Legal · **Log out** (ConfirmSheet, §5.7 rule 4) · footer: app version and support ID. No plan card while Plus is off (plan C5).

### 10.3 P-ProfileEdit and P-PhoneChange

Name (2–50 letters and spaces) and email (optional, format checked) (SH §4.3). Mobile number → P-PhoneChange: new number → OTP sent to the **new** number → saved; the number must not belong to another account ("This number is already linked to an account. Contact support.") (SH §14.1; plan §6 fresh OTP). Needs internet.

### 10.4 P-Reminders

| Element                                                                                        | Rule                                                                                                                                       | Source                                                                                          |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Reminders (master switch)                                                                      | On = the `reminders` consent; off = withdrawal with the consents §4.9 confirmation                                                         | consents §4.2, §4.9                                                                             |
| Daily log reminder                                                                             | Switch + time; default 9:00 pm; 8:00 am–9:45 pm in 15-minute steps (**Proposed**)                                                          | SH §14.1; notifications.md N12                                                                  |
| Weekly check-in · Salary day and monthly read · Goals, levels and insights · Coins and invites | Switches (preferences under the master switch); each notification's switch is listed in notifications.md §1.3                              | notifications.md §1.3                                                                           |
| Bill reminders                                                                                 | Switch; per-bill switch in P-BillEdit                                                                                                      | SH §11.4                                                                                        |
| Not switchable                                                                                 | Login codes, security and privacy messages (class T)                                                                                       | notifications.md §1.1                                                                           |
| Footnote                                                                                       | "At most 2 reminders a day, plus any bill reminders you set. Never between 10pm and 8am. Notifications never show your balance or salary." | consents §4.2; plan §4; notifications.md G4 (bill reminders, class T, don't count toward the 2) |
| OS permission off                                                                              | Banner + **Open settings**                                                                                                                 | notifications.md G10                                                                            |
| Offline                                                                                        | Changes need internet (consents §8)                                                                                                        | consents §8                                                                                     |

### 10.5 P-Privacy ("Privacy & consents")

Per consents §4.8:

1. **What you agreed to:** each purpose with version, date and status. Required (`terms_privacy`, `account_updates`): "Needed for your account"; withdrawing routes to P-Delete (consents §4.9). Optional: `marketing` (product news), and `reminders`, `analytics`, `parser_improvement` (none of these three is in the contract's consent types yet, contract change requested in §16.3): switches with the consents §4.9 confirmations.
2. **Statements you shared:** each upload with date, bank and status; **Delete data from this statement** removes the bills and spends it created (consents §4.9).
3. **Download my data** → P-Export. **Delete my account** → P-Delete.
4. **Who we share with:** the processor list (dpdp.md §7).
5. **Privacy contact / Grievance Officer:** name and email (consents §4.1).
6. **What's changed:** MINOR notice changes (consents §5).
7. **Nominate someone to act for you** (named in the consents §4.1 notice): handled through support in V1 (**Proposed**).
8. Hidden in V1: "Shared with lenders" and credit-score rows (consents §4.8; plan C6).
9. Consent changes are online only (consents §8).

### 10.6 P-Export

States: none → **Request my data** → OTP → "We'll have it ready within 72 hours" (SH §14.2) → ready (N04) → **Download** (in the app, consents §4.8) for 7 days (**Proposed**) → expired. One active request at a time (**Proposed**). The file includes the consent history (consents §6) and the inputs, identity and plan; it excludes the internal score and explains the assessment in words (R1; dpdp.md §12 L7, counsel to confirm).

### 10.7 P-Delete

What's deleted and what the law makes us keep (consent records for the life of the account + 3 years, **Proposed** per consents §6); coins are forfeited once the account is erased; unsynced entries warning (sync §12); OTP; final ConfirmSheet. Effects: the account is switched off at once and every session revoked; signing in with the same number within 30 days offers **Keep my account**, which cancels the deletion (`POST /privacy/delete/cancel`); everything is erased on day 30 (SH §14.2; plan §3 G; conflict-log 62); N05 SMS. The same number can open a new account only after erasure. The same flow on the web at W-01 (Play policy, plan §8). A blocked under-18 account starts here automatically (§4.10 rule 12).

### 10.8 P-Help and P-FAQ

| Element          | Rule                                                                                                                                      | Source         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Chat on WhatsApp | Opens WhatsApp Business with a pre-filled message that carries only the support ID ("Hi, my PaisaRoll support ID is {id}") (**Proposed**) | D12            |
| Call us          | 9 am – 9 pm; outside hours: "We’re available 9 am – 9 pm. You can still message us on WhatsApp."                                          | D12            |
| FAQ              | Admin-managed articles (A-09), searchable list, cached for offline                                                                        | D12; plan §3 I |
| Support ID       | Short random ID, not the phone number, shown here and on P-You (**Proposed**)                                                             | —              |

### 10.9 P-Legal

Terms of Use, Privacy Policy, Grievance redressal, Disclaimer (W-03, in-app browser; need internet); DIS-1; open-source licences; app version.

### 10.10 States, events, acceptance, dependencies

**Events:** `haptics_toggled`, `reminder_changed`, `phone_change_completed`, `consent_withdrawn`, `export_requested`, `export_ready`, `export_downloaded`, `deletion_requested`, `deletion_completed`, `help_opened`, `support_contact_tapped`, `faq_opened`, `logged_out` (events.md §4.8).

**Acceptance criteria**

1. **Given** analytics is on, **when** the user turns it off, **then** the consents §4.9 confirmation shows, PostHog stops at once, and a `withdraw` row is stored.
2. **Given** the user tries to withdraw `terms_privacy`, **then** the app explains it's required and offers P-Delete.
3. **Given** an export request, **then** it can't be made without a fresh OTP, N04 arrives when ready, and the file downloads in the app.
4. **Given** a deletion is confirmed, **then** all sessions end at once, N05 is sent and the app returns to P-Welcome with the deleted banner; **when** the same phone signs in within 30 days, **then** the app offers **Keep my account**, and keeping it cancels the deletion; after day 30 the same phone starts a new account (conflict-log 62).
5. **Given** P-Help at 10:30 pm, **then** Call shows the hours note and WhatsApp still works.
6. **Given** the reminder time picker, **then** times between 10:00 pm and 7:59 am can't be chosen.

**Dependencies:** WS2 privacy jobs and consent ledger; W-01 web page (website owner, D17); WhatsApp Business number and FAQ content (business, D12); legal sign-off on export contents and retention (consents §6; dpdp.md §12).

---

## 11. Area H: Tools (EMI calculator, P-EMI)

**Owner:** WS8 (screen) · WS1 (EMI maths). **Goal:** help users see what a loan really costs each month, without promoting loans (plan §3 H; CL 19).

| Element          | Home loan  | Personal loan              | Card loan        | Source |
| ---------------- | ---------- | -------------------------- | ---------------- | ------ |
| Default amount   | ₹30,00,000 | ₹20,000                    | ₹50,000          | SH §9  |
| Amount range     | ₹1L–₹1Cr   | ₹5,000–₹5,00,000           | ₹5,000–₹5,00,000 | SH §9  |
| Default tenure   | 240 months | 6 months                   | 12 months        | SH §9  |
| Tenure options   | 5–30 years | 3, 6, 9, 12, 18, 24 months | 3–24 months      | SH §9  |
| Default interest | 8.5%       | 24%                        | 15%              | SH §9  |
| Interest range   | 6–15%      | 12–36%                     | 12–42%           | SH §9  |

1. Loan type: SegmentedControl. Amount and interest: slider plus a typed amount box (plan §5.7 rule 5). Tenure: chips.
2. Live result card: **Monthly EMI** (large), Total interest, Total payable (SH §9).
3. Formula: EMI = P × r × (1 + r)^n ÷ ((1 + r)^n − 1), r = yearly rate ÷ 12 ÷ 100, n = months; r = 0 → EMI = P ÷ n; total payable = EMI × n; total interest = total payable − P; EMI rounded to the nearest rupee (SH §9).
4. If the tracker is set up: "This EMI is 11% of your salary." SH §9's second sentence about lenders' 40% preference is left out (**Proposed**: lending guidance is Phase 2, plan C6).
5. The loan buttons ("Check my loan offers", "See card offers", "Home loans coming soon") are hidden (plan §3 H; CL 19). In their place: **Add as an EMI reminder** → P-BillEdit with category EMIs and the EMI as the amount (**Proposed**).
6. DIS-11 under the result. Works fully offline (engine on device).
7. Events: `emi_calculated` (after the inputs settle for 1 s), `emi_reminder_created` (events.md §4.8).

**Acceptance:** **Given** ₹20,000, 24%, 6 months, **then** EMI ₹3,571, interest ₹1,426, total ₹21,426 (SH §9 check value). **Given** any loan type, **then** no button leads to a loan or card offer.

---

## 12. Area J: Platform

**Owner:** WS3 (app shell, theme, i18n, outbox, push registration, config client) · WS2 (config, devices, attestation, entitlements, partner interfaces) · WS6 (push dispatcher) · WS4 (infra). **Journeys:** J11, J12.

### 12.1 Bootstrap, system gate, root warning

1. **P-Splash:** native splash, then: load cached config → fetch `/config` (timeout 3 s, **Proposed**) → route: system gate, intro (first launch), welcome (no session), resume an unfinished quiz or setup, or Home.
2. **P-SystemGate:** app version below `min_supported_version` → "Update PaisaRoll to keep going" + store link (not dismissible); `maintenance_mode` on → "PaisaRoll is taking a short break. Your data is safe. Try again soon." + Retry. Copy is admin-editable (A-09).
3. **P-RootWarning** (Android only, from Play Integrity; not built yet, it needs device attestation: conflict-log 107, C12, C13 and E16): once per install on a rooted Android phone: "This phone's security settings have been changed, so your data may be less safe." **Continue** (warn only, SH §18.2; plan §8).

### 12.2 Remote config and flags

All thresholds, copy variants, identity names (D11) and feature flags live in `app_config`, edited in A-08, and are delivered by `/config` with a version (plan §6 "Flags / config"). Keys used by this PRD are listed in §14.2.

### 12.3 Plus (not built in the app)

1. P-Plus and P-PlusActive are not built in the app (api only: RevenueCat; conflict-log 107, E15). They are specified against RevenueCat (StoreKit 2 / Play Billing) with prices ₹99/month and ₹599/year, auto-renewing (plan C5, §2.3; SH §11.1–11.2 layout).
2. `plus_enabled = false`: no entry point, no PLUS tags, no locked previews, no "2× coins", no upsell anywhere (plan C5; §2.2). The entitlement check returns "all features available" for everyone (plan §2.3).
3. When switched on later, no paywall may appear before personalisation (plan §5.7 rule 11), and what becomes Plus-only must be decided then (out of V1 scope).
4. The RevenueCat webhook exists and is inert (plan §10 WS2).

### 12.4 Phase 2 hooks

Data model tables, consent types (consents §4.7), flags (off) and adapter interfaces only: `CreditBureauAdapter`, `LenderAdapter`, `CardOffersAdapter` (plan §6, C6). No partner calls, screens or copy in V1. Coins are never linked to loans (R7).

### 12.5 Push and messages

Expo Push (FCM v1 + APNs); token registered after the OS permission is granted; deep links per notification; quiet hours, caps and merge rules per `notifications.md`. SMS and WhatsApp only for class T messages covered by the `account_updates` consent (notifications.md G7).

### 12.6 Offline and sync

Per sync (whole document): encrypted SQLite outbox; entries (spends, income) work offline; server-authoritative derived values shown as pending; IST days; conflict rules; logout and forced-logout handling. The "No spend today" marker and the investment entry type must use the same outbox (**Proposed**; sync §1 lists expense and income only, logged for the orchestrator as a contract change).

### 12.7 Analytics

`events.md`: PII-free, banded amounts, PostHog EU only after the `analytics` consent; anonymous step counters before sign-up (consents §10 option A). Crash reports through Sentry with scrubbing and no user ID (consents §2, **Proposed**).

### 12.8 Theme, language, accessibility

Light and dark follow the phone (D8; tokens plan §5.3). English with Hinglish touches, every string externalised (D10). Accessibility per §3.3.

### 12.9 Store and release

App id `com.paisaroll.app` on both stores (D20). Android store launch first; iOS after Apple organisation approval and review (D9). Closed beta for early-access sign-ups (D16). Play data-safety form and the web deletion link (W-01) before submission (plan §8). OTA updates through EAS Update with fingerprint runtime versions (plan §6).

**Platform acceptance:** **Given** `min_supported_version` above the installed version, **then** P-SystemGate blocks the app with a store link. **Given** `plus_enabled = false`, **then** a UI scan finds no "Plus", "PLUS" or lock icon on any screen. **Given** a rooted Android phone (Play Integrity), **then** the warning shows once and the app continues.

---

## 13. Area I: Admin console (`admin.paisaroll.com`)

**Owner:** WS10 (`apps/admin`, `apps/api/src/admin`) · WS4 (IAP). **Sign-in:** Google sign-in with an allow-list through Identity-Aware Proxy (D18; Q12 open).

### 13.1 Goal, roles and global rules

**Goal.** Let a small team support users and run the product without ever seeing more personal data than the task needs (plan §3 I; DPDP purpose limitation).

| Capability                              | viewer | support                                          | admin   |
| --------------------------------------- | ------ | ------------------------------------------------ | ------- |
| Search users, masked detail             | ✓      | ✓                                                | ✓       |
| Reveal a masked field (reason required) | —      | ✓                                                | ✓       |
| Revoke sessions, unlock OTP             | —      | ✓                                                | ✓       |
| Privacy request queue: view / act       | view   | act                                              | act     |
| Coin adjustments                        | —      | ✓ (within a limit, **Proposed** ±500 per action) | ✓       |
| Referral review                         | view   | ✓                                                | ✓       |
| Config and flags                        | view   | —                                                | ✓       |
| Content (FAQ, copy, disclaimers)        | view   | edit drafts                                      | publish |
| Audit log                               | ✓      | ✓                                                | ✓       |
| Staff and roles                         | —      | —                                                | ✓       |

Role split per plan §3 I (viewer / support / admin); the exact matrix is **Proposed**.

Global rules: masked by default (phone "+91 ••••• ••210", name initials, email masked); every staff action and every reveal is written to `audit_log` with who, what, when and the reason; no screen ever shows the internal score (R1); staff can see consent state but can't grant consent for a user (consents §8); the admin API rejects requests without a valid IAP assertion (plan §11).

### 13.2 A-01 User search

Search by full mobile number (exact match through an HMAC lookup, no partial search, **Proposed**) or support ID. Results: masked phone, initials, created date, status. Empty: "No user with that number."

### 13.3 A-02 User detail and A-03 Reveal

Tabs: Profile (masked) · Sessions & devices · Consents (ledger, read-only) · Tracker summary (cycle, last sync, entry counts; no entry notes) · Coins ledger · Referrals · Privacy requests · Notifications log. **Reveal** on a masked field opens A-03: reason picker (support request, privacy request, fraud review, other + note) → value shown for 5 minutes (**Proposed**) → audit row.

### 13.4 A-04 Sessions and OTP

Revoke all sessions (user gets logged out; reason required); unlock an OTP lockout (reason required) (plan §3 I).

### 13.5 A-05 Privacy request queue

Export and deletion requests with timers against their limits (export 72 hours, deletion 30 days; SH §14.2), status, retry, and a note field. Support-recorded withdrawals use `actor = support` (consents §8).

### 13.6 A-06 Coin adjustment

Amount (+/−), reason code (goodwill, bug fix, fraud reversal, other), note, preview of the new ledger balance, confirm. Writes an `earn` or `reverse` ledger row tagged `admin` (SH §13.7; plan §3 I).

### 13.7 A-07 Referral review

Flagged referrals with signals (phone or device seen before, attestation result, setup finished, monthly count) → **Approve** (credits 100 coins if under the cap) or **Reject** with a reason (plan §2.3).

### 13.8 A-08 Config and flags

Typed key/value editor with defaults, allowed ranges, a diff confirm and change history. Changing a key used in money maths (e.g. engine rates) is blocked here; those come from the versioned benchmark data (**Proposed**; PR-BRD §02 "workbook as the versioned master").

### 13.9 A-09 Content

Versioned content: FAQ, insight copy, notification variants, reason and next-step templates, disclaimers, system-gate copy. Draft → preview → publish → roll back. Disclaimer versions record the legal sign-off date (`copy-style.md` §7 rule 3). Consent notice texts follow consents §5 (orchestrator after legal approval), not this editor.

### 13.10 A-10 Audit log

Filterable by staff member, user, action and date; read-only; exportable as CSV for compliance (**Proposed**).

### 13.11 A-11 Staff and roles

Allow-list entries (Google account email) with a role; changes audited (D18).

**Admin acceptance:** **Given** a support user, **when** they reveal a phone number, **then** a reason is required and an audit row is written. **Given** a viewer, **then** coin adjustment and reveal are unavailable. **Given** any admin response, **then** it contains no internal score. **Given** a request without an IAP assertion, **then** the admin API returns 401.

---

## 14. Cross-feature rules and config keys

### 14.1 Cross-feature rules

1. **One source of truth per answer** (`financial_profiles`): quiz, setup, plan inputs and statement apply read and write the same fields; a known answer is never asked again (plan §4; journeys AR1–AR2).
2. **Server authority:** coins, streaks, freezes, referrals, badges, money type, grade and the monthly read are computed on the server; the phone predicts and labels them "pending" (sync §2, §10). The server never accepts derived values from the phone (sync §14).
3. **IST days, UTC storage** for every date rule (sync §2).
4. **In-app first:** a moment that happens while the app is open is shown in the app and not pushed (notifications.md G9).
5. **One-time moments** (intro, analytics card, reminders pre-prompt and its single retry, parser prompt, money type reveal, first check-in, freeze intro, invite prompt) are shown once per account, with "seen" flags stored on the server so a new phone doesn't repeat them (**Proposed**; journeys AR8). The intro is per install (§4.2).
6. **Celebrate saving, never spending:** celebration sheets only for identity, level-ups, goal milestones, streak badges and check-ins; the success haptic only for the reveal and level-ups (plan §4 anti-repetition; plan §5.5, §5.7 rule 1; owner, 2026-12-07, conflict-log 66).
7. **Recalculation fan-out:** a new assessment updates P-Home's money level card, P-Level, P-Plan, the emergency-fund goal target and the next steps at once; plan lines change for the tracker from the next salary day when the trigger is a salary change (§4.10 rules 7–8).
8. **Deep links when logged out** go through P-Phone/P-OTP and then continue to the target (**Proposed**).
9. **Amount inputs** share one validation and formatting component (AmountInput) with per-field ranges (plan §5.2).
10. **No numbers about the user's standing** appear anywhere: no score, rank, percentile or comparison with other users (R1, R5).

### 14.2 Config keys (defaults; all in `app_config` unless noted)

| Key                                                                                                                                                      | Default                                                            | Source                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------- |
| `plus_enabled`                                                                                                                                           | false                                                              | plan C5                           |
| `min_supported_version`, `maintenance_mode`                                                                                                              | per release, false                                                 | §12.1                             |
| `quiz.draft_ttl_days`                                                                                                                                    | 30                                                                 | **Proposed**                      |
| `quiz.salary_min_inr`, `quiz.salary_max_inr`                                                                                                             | 1,000; 10,00,000                                                   | SH §10.1                          |
| `quiz.age_min`, `quiz.age_max`                                                                                                                           | 18; 100                                                            | plan §2.3; **Proposed** max       |
| `reveal.max_ms`                                                                                                                                          | 2000                                                               | plan §5.2                         |
| Engine rates (emergency 15%, lifestyle 10%, Roll 5% / 10%, Roll cap 1× salary, emergency target 6×)                                                      | benchmark data `data/benchmarks/v1/rules.json`, not admin-editable | PR-BRD §01, §03                   |
| `bridge.debt_share_bps`                                                                                                                                  | 3000 (above 30%)                                                   | Q9 WS1-6                          |
| `identity.names`                                                                                                                                         | PR-ID §2 names                                                     | D11                               |
| `otp.validity_min`, `otp.resend_after_s`, `otp.whatsapp_after_resends`                                                                                   | 5; 30; 2                                                           | SH §4.2                           |
| `otp.sends_per_10min`, `otp.sends_per_day`, `otp.max_wrong`, `otp.lock_min`                                                                              | 3; 5; 3; 15                                                        | SH §4.2                           |
| `session.access_min`, `session.refresh_days`                                                                                                             | 30; 30                                                             | SH §4.4; plan §6                  |
| `tracker.salary_credit_lookback_days`                                                                                                                    | 5                                                                  | SH §10.7                          |
| `tracker.outdated_after_days`                                                                                                                            | 8                                                                  | SH §10.6                          |
| `tracker.reserve_planned_investing`                                                                                                                      | true                                                               | **Proposed**                      |
| `entries.amount_max_inr`                                                                                                                                 | 10,00,000                                                          | SH §10.5                          |
| `entries.closed_cycle_grace_days`                                                                                                                        | 7                                                                  | sync §9 (**Proposed**)            |
| `voice.max_items_per_message`                                                                                                                            | 10                                                                 | **Proposed**                      |
| `statement.max_mb`, `statement.months_min`, `statement.months_max`, `statement.uploads_per_day`                                                          | 10; 3; 6; 5                                                        | SH §11.6, §18.2; parser           |
| `statement.suggestion_account_age_days`                                                                                                                  | tracker days 8–21                                                  | plan §4 stage 11; conflict-log 89 |
| `statement.suggestion_sparse_days`                                                                                                                       | fewer than 4 of the last 7 days logged                             | conflict-log 89                   |
| `statement.suggestion_cooldown_days`                                                                                                                     | 30                                                                 | plan §4 stage 11                  |
| `streak.late_sync_hours`                                                                                                                                 | 48                                                                 | sync §9                           |
| `freeze.price_coins`, `freeze.max_held`                                                                                                                  | 50; 2                                                              | D6                                |
| `coins.daily_habit_cap`                                                                                                                                  | 200                                                                | SH §13.4                          |
| `coins.expiry_months`, `coins.expiry_notice_days`                                                                                                        | 12; 30                                                             | SH §13.1, §13.7                   |
| `coins.earn.*`                                                                                                                                           | §9.9 table                                                         | SH §13.3; plan §2.3               |
| `goals.max_custom`                                                                                                                                       | 5                                                                  | SH §11.3; plan §2.3               |
| `goals.target_min_inr`, `goals.target_max_inr`                                                                                                           | 500; 50,00,000                                                     | SH §10.2                          |
| `goals.reward_min_target_inr`, `goals.reward_min_age_days`, `goals.reward_min_deposits`, `goals.reward_balance_fresh_days`, `goals.reversal_window_days` | 2,000; 30; 4; 7; 30                                                | SH §13.4                          |
| `referral.reward_coins`, `referral.monthly_cap`, `referral.squad_builder_at`                                                                             | 100; 5; 3                                                          | plan §2.3                         |
| `referral.code_length`                                                                                                                                   | 6                                                                  | **Proposed**                      |
| `insights.min_spends`                                                                                                                                    | 10                                                                 | SH §12.6                          |
| `insights.money_type.min_spends`, `insights.money_type.min_days`                                                                                         | 10; 15                                                             | SH §12.7                          |
| `insights.money_type.*` thresholds                                                                                                                       | SH §12.7 values, re-based (§8.6)                                   | plan §2.3; CL 6                   |
| `insights.grade.baseline_cycles`                                                                                                                         | 3 (first grade on the 4th salary day)                              | conflict-log 32                   |
| `insights.daymap_bands_inr`                                                                                                                              | [300, 800]                                                         | SH §12.5                          |
| `insights.goal_tip_min_weeks`, `insights.category_jump_pct`                                                                                              | 2; 15                                                              | SH §12.6                          |
| `insights.cooldown_days`                                                                                                                                 | 7                                                                  | **Proposed**                      |
| `checkin.schedule`                                                                                                                                       | Sunday 19:00 IST                                                   | Q3 (**Proposed**)                 |
| `checkin.coins`                                                                                                                                          | 10                                                                 | **Proposed**                      |
| `notifications.quiet_hours`                                                                                                                              | 22:00–08:00 IST                                                    | SH §15; plan §4                   |
| `notifications.daily_cap_class_n`                                                                                                                        | 2                                                                  | plan §4                           |
| `reminder.default_time`, `reminder.earliest`, `reminder.latest`                                                                                          | 21:00; 08:00; 21:45                                                | SH §14.1; **Proposed** range      |
| `export.ready_hours`, `export.download_days`                                                                                                             | 72; 7                                                              | SH §14.2; **Proposed**            |
| `deletion.erase_days`                                                                                                                                    | 30                                                                 | SH §14.2                          |
| `support.hours`                                                                                                                                          | 09:00–21:00 IST                                                    | D12                               |
| `admin.reveal_minutes`, `admin.support_coin_adjust_limit`                                                                                                | 5; 500                                                             | **Proposed**                      |

---

## 15. Conflicts resolved in this PRD

Rows 1–31 of `docs/business/conflict-log.md` apply as written. These further conflicts were found while writing the product docs. They are copied to `docs/business/conflict-log.md` as rows 35–59 (Pn is row 34 + n), which is where their sign-off is tracked (plan C2).

| #   | Topic                       | Sources                                                                    | Resolution here                                                                | Basis                                               | Status                              |
| --- | --------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- | ----------------------------------- |
| P1  | Layout fit                  | SH §5 "one page, no scroll"; SH §18.3 font scale 1.3×                      | Text scales to 200%; screens scroll                                            | plan §5.1 rule 11, §5.4                             | Rule                                |
| P2  | OTP input                   | SH §4.2 six OTP boxes                                                      | Single OTP field                                                               | plan §6 Auth (iOS 26 multi-box bugs)                | Rule                                |
| P3  | Consent ticks               | SH §4.2 ticks on the OTP screen; tick 2 "account and loan updates"         | Separate P-Consent after OTP; "account messages"; 18+ tick added               | consents §3, §4.1, §9; plan C6                      | Rule (legal sign-off)               |
| P4  | Wrong-OTP limit             | SH §4.2: 3 wrong → 15-minute lock; stack research suggests 5               | SH value kept                                                                  | plan C2 (business docs over research)               | Rule                                |
| P5  | Balance meaning             | SH §10.1 "total of all accounts and cash"                                  | Spending money only; goal deposits leave the balance                           | §6.18 rule 2                                        | **Proposed**                        |
| P6  | Goal reward check           | SH §13.4 "balance ≥ goal amount"                                           | Dropped (follows P5)                                                           | §7.6 rule 5                                         | **Proposed**                        |
| P7  | Reveal share button         | site "Send my plan on WhatsApp"; plan §3 F share card without amounts      | "Share on WhatsApp" with identity + milestone only                             | plan §3 F                                           | **Proposed** label                  |
| P8  | Theme prices                | site65 "50–150"; SH §13.5 Sunset 50, Royal Night 100                       | 50 and 100                                                                     | SH names specific themes; site65 gives a range only | **Proposed**                        |
| P9  | Voice entries               | site65 "5 voice entries a day" free                                        | Unlimited                                                                      | plan §2.3; CL 10                                    | Rule                                |
| P10 | Amounts in the monthly read | SH §12.9 cards show amounts; plan §3 F share card has none                 | In-app cards may show the user's own amounts; share cards never                | plan §3 F; SH §12.9                                 | Rule                                |
| P11 | Recent entries count        | SH §10.3 last 2                                                            | Last 5                                                                         | §6.6                                                | **Proposed**                        |
| P12 | Export delivery             | SH §14.2 email                                                             | In the app                                                                     | consents §4.8                                       | Rule                                |
| P13 | Statement transactions      | SH §11.6 "Save transactions with source = statement"                       | Keep only applied items and the pattern summary; optional current-cycle import | site65 privacy ("only the summary is kept"); Q6     | **Decided** (owner, 2026-12-12)     |
| P14 | Card bill "mark paid"       | SH §11.4 creates an expense; PR-BRD §05 count purchases once               | Ask whether card spends were logged; record payment or one spend               | categories §8                                       | **Proposed**                        |
| P15 | EMI calculator tip          | SH §9 "Lenders usually prefer total EMIs under 40%"                        | Sentence dropped; loan buttons hidden; "Add as an EMI reminder" added          | plan C6, §3 H                                       | **Proposed**                        |
| P16 | Money type names            | SH §12.7 "Shopaholic", "Payday Splurger"                                   | Renames proposed; SH names until sign-off                                      | copy-style §6; plan §3 rule 5                       | **Proposed**                        |
| P17 | Offline scope               | sync §1 entries only (expense, income)                                     | "No spend today" marker and investment entries use the same outbox             | §12.6                                               | Accepted; added in contracts pass 2 |
| P18 | Category remap offline      | earlier draft of categories §5 (offline remap) vs sync §1                  | Remap needs internet; cached map used for display                              | sync §1                                             | Rule                                |
| P19 | Monthly read last card      | SH §12.9 "next month's goal target"                                        | Next milestone (+ level-up teaser)                                             | plan §5.2 "ends on next month's milestone"          | Rule                                |
| P20 | Setup salary field          | SH §10.1 always asks salary                                                | Only when salary is unknown                                                    | plan §2.3                                           | Rule                                |
| P21 | Settings entry              | SH §5 gear icon on Home                                                    | You tab                                                                        | plan §4 navigation                                  | Rule                                |
| P22 | Plus-only views             | SH §12.4 Week/Year, §12.5 day map, §12.9 Wrap, §10.2 one goal, §11.4 bills | All free                                                                       | plan §2.3; CL 10                                    | Rule                                |
| P23 | Coin redemption tiles       | SH §13.2, §13.5 Plus month, memberships, score refresh                     | Hidden; freeze and themes only                                                 | plan C5, C6                                         | Rule                                |
| P24 | Splash promise              | SH §4.1 "Loans, cards and your money"                                      | PaisaRoll 3-card intro                                                         | plan §4 stage 0; C6                                 | Rule                                |
| P25 | Pre-sign-up analytics       | earlier events draft (install ID)                                          | Anonymous counters only                                                        | consents §10 option A                               | Rule (legal sign-off)               |

---

## 16. Open questions

Every item below is built as config or copy with the stated proposal, clearly labelled, until the business signs it off (plan §2.4). Items already in `docs/business/open-questions.md` are referenced by their Q number; the new ones (PQ-…) are tracked there as Q13.

### 16.1 Already open in `open-questions.md`

| Ref     | Question                                                                | Proposal used in this PRD                                                     |
| ------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Q1      | Insurance adequacy                                                      | Self-reported Yes counts; employer cover = Yes (§4.3)                         |
| Q2 / Q9 | Engine rules the docs leave open (WS1-2 … WS1-12)                       | As listed in Q9, applied in §4.10                                             |
| Q3      | Weekly check-in time                                                    | Sunday 7 pm IST (§9.6)                                                        |
| Q4      | Names for coins, the monthly read and the Wrap themes                   | "Coins", "Your month", three themes re-coloured (§9.4)                        |
| Q5      | Professional and legal validation of scoring, caps, allocation and copy | P-HowCalc wording, reasons, next steps and disclaimers held for review (§4.5) |
| Q6      | Statement averages vs the plan                                          | "Your usual spend"; pre-fill salary, day, bills; plan unchanged (§6.14–6.15)  |
| Q10     | Statement-parser limits                                                 | 10 MB, 3–6 months, 20 s parse (§6.13)                                         |
| Q12     | Admin sign-in organisation                                              | Google sign-in + IAP allow-list (§13)                                         |

### 16.2 New product questions (Proposed — needs business sign-off)

| ID    | Area | Question                                                                                                                                                                                      | Proposal                                                                                                                                                                                                                                                                                                                      | §                   |
| ----- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| PQ-1  | A    | How long is an unsaved quiz kept on the phone?                                                                                                                                                | 30 days                                                                                                                                                                                                                                                                                                                       | §4.3                |
| PQ-2  | A    | Upper age limit and "Prefer not to say" for age?                                                                                                                                              | Decided (owner, 2026-12-10, conflict-log 72): 18–100 in a number field; "Prefer not to say" = unknown, provisional                                                                                                                                                                                                            | §4.3                |
| PQ-3  | A    | City "Not sure"?                                                                                                                                                                              | No; "Other city" is the fallback (provisional)                                                                                                                                                                                                                                                                                | §4.3                |
| PQ-4  | A    | Salary and expense slider steps                                                                                                                                                               | **Decided** (owner, 2026-12-10, conflict-log 71): paisaroll.com's scales, listed in §4.3                                                                                                                                                                                                                                      | §4.3                |
| PQ-5  | A    | Quiz helper texts (home-loan EMI under Home & bills, premium counted once)                                                                                                                    | As in §4.3 tables                                                                                                                                                                                                                                                                                                             | §4.3                |
| PQ-6  | A    | Milestone with no affordable contribution                                                                                                                                                     | "Free up some money each month to start"                                                                                                                                                                                                                                                                                      | §4.4                |
| PQ-7  | A    | Salary change timing                                                                                                                                                                          | Identity now; plan and salary credit from the next salary day                                                                                                                                                                                                                                                                 | §4.10 r8            |
| PQ-8  | A    | Emergency balance after setup                                                                                                                                                                 | The emergency-fund goal's saved amount (opening = quiz answer)                                                                                                                                                                                                                                                                | §4.10 r9            |
| PQ-9  | A    | Do tracker investment entries change the investments answer?                                                                                                                                  | No; shown in plan vs actual only                                                                                                                                                                                                                                                                                              | §4.10 r10           |
| PQ-10 | A    | Existing account later edited to under 18                                                                                                                                                     | Block and start deletion; support route for typos                                                                                                                                                                                                                                                                             | §4.10 r12           |
| PQ-11 | A    | First (partial) cycle                                                                                                                                                                         | Plan applies in full, not prorated; Roll opening ₹0                                                                                                                                                                                                                                                                           | journeys J2, J7     |
| PQ-12 | A    | Re-install with new quiz answers on an existing account                                                                                                                                       | Ask before replacing saved answers                                                                                                                                                                                                                                                                                            | journeys J1         |
| PQ-13 | B    | OTP auto-verify at 6 digits                                                                                                                                                                   | Yes                                                                                                                                                                                                                                                                                                                           | §5.3                |
| PQ-14 | B    | Invite code format                                                                                                                                                                            | Decided (owner, 2026-12-10, conflict-log 79): 8 characters, no 0/O/1/I, case-insensitive (ADR 0200). The field is on P-Consent (conflict-log 107 C3)                                                                                                                                                                          | §5.4, §9.8          |
| PQ-15 | B    | Attestation failure at sign-up                                                                                                                                                                | Allowed; account can't trigger referral rewards                                                                                                                                                                                                                                                                               | §5.7                |
| PQ-16 | B    | ~~Hide OTP screens in the iOS app switcher?~~ Decided: yes (conflict-log 107, M9)                                                                                                             | Hide content in the app switcher                                                                                                                                                                                                                                                                                              | §3.7                |
| PQ-17 | C    | Balance definition                                                                                                                                                                            | Spending money only (salary account + cash); goal money excluded                                                                                                                                                                                                                                                              | §6.18 r2; P5        |
| PQ-18 | C    | Reserve planned Emergency and Investing in "Left until salary"                                                                                                                                | Yes (config `tracker.reserve_planned_investing`)                                                                                                                                                                                                                                                                              | §6.18 r5            |
| PQ-19 | C    | Do custom-goal deposits count against the Investing line?                                                                                                                                     | Yes                                                                                                                                                                                                                                                                                                                           | §6.18 r5; §7.6 r3   |
| PQ-20 | C    | "Lifestyle left" replaces Shugyo's "Budget left"                                                                                                                                              | Lifestyle plan + Roll available − Lifestyle spent                                                                                                                                                                                                                                                                             | §6.6                |
| PQ-21 | C    | "No spend today" marker                                                                                                                                                                       | **Decided** (conflict-log 33): explicit tap; counts for the streak, no-spend coins and the salary-credit lookback                                                                                                                                                                                                             | §6.7, §6.18 r3      |
| PQ-22 | C    | Investment entry type                                                                                                                                                                         | Yes, counts as actual Investing                                                                                                                                                                                                                                                                                               | §6.7; categories §8 |
| PQ-23 | C    | Refund handling                                                                                                                                                                               | Income subtype "refund" reduces that category's spend                                                                                                                                                                                                                                                                         | §6.8; categories §8 |
| PQ-24 | C    | Credit-card bill "mark paid"                                                                                                                                                                  | Ask; record payment (no balance change) or add one spend                                                                                                                                                                                                                                                                      | §6.16; P14          |
| PQ-25 | C    | Salary-date change timing                                                                                                                                                                     | From the next cycle                                                                                                                                                                                                                                                                                                           | §6.3                |
| PQ-26 | C    | Can users add spends before setup?                                                                                                                                                            | No; setup first                                                                                                                                                                                                                                                                                                               | §6.19               |
| PQ-27 | C    | Statement suggestion trigger                                                                                                                                                                  | **Decided** (owner, 2026-12-20; conflict-log 89): tracker days 8–21, fewer than 4 of the last 7 days logged, at most once per 30 days                                                                                                                                                                                         | journeys J10        |
| PQ-28 | C    | Statement data kept                                                                                                                                                                           | **Decided** (owner, 2026-12-12; conflict-log 47): applied items + pattern summary only; current-cycle import optional, off by default                                                                                                                                                                                         | §6.15; P13          |
| PQ-29 | C    | Bills: paid status reset; reminder switch per bill; quiz-EMI prompt                                                                                                                           | Paid status **Decided** (owner, 2026-12-11), replacing "reset at next due date": a bill shows its next due date and can be marked paid early (from N07); paid shows until that date passes, then next month's appears; a missed date shows "Not marked paid yet" until the next one arrives. Per-bill switch on; prompt shown | §6.16–6.17          |
| PQ-30 | C    | Voice/text items per message                                                                                                                                                                  | 10                                                                                                                                                                                                                                                                                                                            | §6.9                |
| PQ-31 | C    | Recent entries on Spends                                                                                                                                                                      | 5                                                                                                                                                                                                                                                                                                                             | §6.6                |
| PQ-32 | D    | Emergency-fund target steps                                                                                                                                                                   | 1× → 3× → 6× salary, stepping up automatically                                                                                                                                                                                                                                                                                | §7.6 r1             |
| PQ-33 | D    | Milestone coins rule                                                                                                                                                                          | 25 each at 25/50/75% only for targets ≥ ₹2,000                                                                                                                                                                                                                                                                                | §7.6 r4             |
| PQ-34 | D    | "Something else" goal tile and date picker                                                                                                                                                    | Tile: yes. Date picker: **Decided** (conflict-log 106): none in V1                                                                                                                                                                                                                                                            | §7.4                |
| PQ-35 | D    | Deposits above target                                                                                                                                                                         | Allowed; progress stops at 100%                                                                                                                                                                                                                                                                                               | §7.5                |
| PQ-36 | E    | Frozen day and freeze expiry                                                                                                                                                                  | Keeps but doesn't add to the streak; freezes don't expire                                                                                                                                                                                                                                                                     | §9.5                |
| PQ-37 | E    | Weekly check-in cards and reward                                                                                                                                                              | 5 cards as §9.6; +10 coins weekly                                                                                                                                                                                                                                                                                             | §9.6                |
| PQ-38 | E    | Which coins count toward the 200/day cap                                                                                                                                                      | Habit coins only                                                                                                                                                                                                                                                                                                              | §9.9                |
| PQ-39 | E    | ₹10K Saver measure                                                                                                                                                                            | Net deposits into goals and the emergency fund                                                                                                                                                                                                                                                                                | §9.7                |
| PQ-40 | E    | Referral: friend reward, privacy of names, monthly cap message                                                                                                                                | No friend reward; no names; neutral cap message                                                                                                                                                                                                                                                                               | §9.8; journeys J9   |
| PQ-41 | E    | Reminders pre-prompt retry                                                                                                                                                                    | Once after the first check-in                                                                                                                                                                                                                                                                                                 | §6.5                |
| PQ-42 | F    | Insights inside Spends (Activity · Insights)                                                                                                                                                  | Yes; no fifth tab                                                                                                                                                                                                                                                                                                             | §3.8 r4             |
| PQ-43 | F    | Money type unlock "15 days of data"                                                                                                                                                           | 15 days since the first spend                                                                                                                                                                                                                                                                                                 | §8.6 r1             |
| PQ-44 | F    | Money type re-basing on PaisaRoll buckets                                                                                                                                                     | As §8.6 r2                                                                                                                                                                                                                                                                                                                    | §8.6                |
| PQ-45 | F    | Does a short first cycle (joined mid-cycle) count toward the 3-cycle baseline?                                                                                                                | No, so the first grade may come one salary day later                                                                                                                                                                                                                                                                          | §8.8                |
| PQ-46 | F    | Early micro-insight pool and cooldown                                                                                                                                                         | Pool as §8.11 r2; 7-day cooldown                                                                                                                                                                                                                                                                                              | §8.11               |
| PQ-47 | F    | Share card content                                                                                                                                                                            | Identity, money type, badges (not ₹10K Saver), milestone name                                                                                                                                                                                                                                                                 | §8.10               |
| PQ-48 | F    | Home contextual card priority                                                                                                                                                                 | journeys §4 order                                                                                                                                                                                                                                                                                                             | journeys §4         |
| PQ-49 | G    | Reminder time range                                                                                                                                                                           | 8:00 am–9:45 pm, 15-minute steps                                                                                                                                                                                                                                                                                              | §10.4               |
| PQ-50 | G    | Export: download window, one request at a time                                                                                                                                                | 7 days; yes (score exclusion is legal question dpdp.md L7)                                                                                                                                                                                                                                                                    | §10.6               |
| PQ-51 | G    | Deletion: restore window; re-sign-up with the same number                                                                                                                                     | **Decided** (conflict-log 62): cancellable by signing in within 30 days; erased on day 30; a new account with the same number only after erasure (no referral eligibility, **Proposed**)                                                                                                                                      | §10.7               |
| PQ-52 | G    | Nominee right                                                                                                                                                                                 | Through support in V1                                                                                                                                                                                                                                                                                                         | §10.5               |
| PQ-53 | G    | WhatsApp pre-filled message and support ID                                                                                                                                                    | Support ID only; short random ID                                                                                                                                                                                                                                                                                              | §10.8               |
| PQ-54 | H    | EMI calculator: lender sentence and reminder button                                                                                                                                           | Drop the sentence; add "Add as an EMI reminder"                                                                                                                                                                                                                                                                               | §11                 |
| PQ-55 | I    | Admin role matrix, reveal duration, support coin limit, CSV audit export                                                                                                                      | §13.1 matrix; 5 minutes; ±500; yes                                                                                                                                                                                                                                                                                            | §13                 |
| PQ-56 | J    | One-time "seen" flags stored on the server                                                                                                                                                    | Yes                                                                                                                                                                                                                                                                                                                           | §14.1 r5            |
| PQ-57 | J    | Deep links when logged out                                                                                                                                                                    | Log in, then continue to the target                                                                                                                                                                                                                                                                                           | §14.1 r8            |
| PQ-58 | J    | Loading skeleton threshold; compact amounts; no decimals                                                                                                                                      | 300 ms; compact only on chart axes and share cards; whole rupees                                                                                                                                                                                                                                                              | §3.2, §3.5          |
| PQ-59 | J    | Statement parse end-to-end target                                                                                                                                                             | ≤ 30 s                                                                                                                                                                                                                                                                                                                        | §3.4                |
| PQ-60 | —    | Notification defaults already proposed in `notifications.md` (no amounts in push text, N03 quiet-hours exemption, ignored-reminder backoff)                                                   | As in notifications.md G2, G3, G11                                                                                                                                                                                                                                                                                            | notifications.md    |
| PQ-61 | —    | Category defaults proposed in `categories.md` (fixed set of 11 after conflict-log 61, premium in Home & bills, closed cycles keep their map, ambiguous-word defaults, per-user parser memory) | As in categories.md §2–§9                                                                                                                                                                                                                                                                                                     | categories.md       |
| PQ-62 | —    | Copy proposals in `copy-style.md` (Hinglish phrases, obstacle lines in second person, largest-remainder rounding, pseudo-locale)                                                              | As in copy-style.md §3.1, §5, §8, §10                                                                                                                                                                                                                                                                                         | copy-style.md       |
| PQ-63 | —    | Analytics retention and consent model                                                                                                                                                         | PostHog 12 months; consents §10 option A                                                                                                                                                                                                                                                                                      | events.md §3        |

### 16.3 Requests for other owners (not product decisions)

1. **Orchestrator (contract change):** allow the "No spend today" marker and investment entries in the entries outbox (§12.6; P17); the "I'm 18 or older" confirmation at sign-up (§5.4); the consent types `reminders`, `analytics` and `parser_improvement` (consents §12); the `eating_out` category (conflict-log 61).
2. **Orchestrator (done 2026-12-06):** P1–P25 are conflict-log rows 35–59; PQ-1…PQ-63 are tracked as open question Q13.
3. **Legal:** consent notice tick 2 split (consents §4.1), analytics option A, export contents, consent-record retention, referral fraud markers kept 12 months after deletion (dpdp.md §12 L8; journeys J9).
4. **Website owner (D17):** paths for W-01 deletion, W-02 invite (`/r/{code}`) and W-03 legal pages.
