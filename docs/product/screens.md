# Screen inventory (V1)

> Status: V1 product spec. The master list of every V1 screen, sheet and full-screen flow. Behaviour, elements and acceptance criteria for each screen are in `prd-v1.md` (section given in the "PRD" column). Components are the ones in `docs/design/components.md` §0.4. Shugyo IDs (`S-…`) refer to the Shugyo BRD §3.3 and the Shugyo App Journeys (SJ, page number).
>
> **Routes** are the Expo Router paths in `apps/mobile/src/app` (screen-view names: `apps/mobile/src/core/telemetry/screens.ts`). Where a built path differs from the logical one, the Route cell gives the built path. `(tabs)` is the native tab group (Home · Spends · Goals · You, plan §4 navigation). "Modal" = full-screen modal; "sheet" = form sheet / BottomSheet. Deep links use the `paisaroll://` scheme with the same paths, except the few routes no link opens (`security.md` §7) (**Proposed**: the scheme and the universal-link paths are agreed with the website owner, plan D17).
>
> **Counts:** 72 app screens · 11 admin screens · 3 web pages = **86**.

## Legend

| Code | State (plan §4 navigation: every screen lists its states) |
|---|---|
| E | Empty: explains what will appear + one action (plan §5.2 "Home") |
| L | Loading: skeleton on first load; never a blank screen (plan §5.2) |
| Er | Error: inline message + retry, input kept (copy-style §9.2) |
| O | Offline: cached content + offline banner (on the four tabs: "You're offline. Showing what was saved.", conflict-log 107, C1); actions that need the server are disabled with a reason (SH §18.3). What works offline follows `docs/engineering/offline-sync.md` §1: entries (spends, income), quiz and reveal, and cached reads |
| P | Provisional: result built with "Not sure" answers, shows the provisional chip + DIS-5 (plan §3 rule 2) |
| D | Dark theme: follows the phone (plan D8). **Every screen supports D**; it's listed once here and not repeated |
| — | Not applicable |

Owners (plan §10): **WS3** mobile foundation and auth · **WS7** onboarding → Home · **WS8** Spends, Goals, Insights, Rewards, You · **WS10** admin · **WS2/WS6** backend (web pages' APIs).

Tab bar: hidden on every full-screen flow (intro, auth, quiz, reveal, level-up, setup, monthly read, check-in) (plan §4 navigation).

## 1. Shell and system (WS3)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Splash | Splash and bootstrap | launch gate in `/(tabs)` index (`features/home/launch.ts`) | S-Splash (logo only) | App launch | P-SystemGate · P-Intro (first launch) · P-Welcome (no session) · P-Home (session) · resumes an unfinished quiz/setup | L, Er (config fetch failed → use cached config; no cache → retry) | Native splash, Skeleton | §12.1 |
| P-SystemGate | Update needed / service paused | none: `SystemGateBoundary` in the root layout stands in for every route (not dismissible) | — | Bootstrap when app version < `min_supported_version` or `maintenance_mode` is on (remote config) | Store page · retry | Er | EmptyState, Button | §12.1 |
| P-RootWarning | Rooted phone warning (Android only) | `/root-warning` (sheet) | — | Bootstrap on an Android phone that Play Integrity reports as rooted, once per install (plan §8: warn only). **Not built yet**: it needs device attestation (conflict-log 107, C12, C13 and E16) | Continue | — | BottomSheet, Button | §12.1 |

## 2. Intro and account

| ID | Name | Route | Owner | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|---|
| P-Intro | First-open story (3 cards) | `/(onboarding)/intro` | WS7 | S-Splash (replaced) | First launch only (plan §4 stage 0) | P-Quiz1 ("Find my money level") · P-Phone via skip ("Do it later") · P-Phone login ("I already have an account") | — | StoryCard, Button | §4.2 |
| P-Welcome | Welcome back | `/(onboarding)/welcome` | WS7 | S-Splash | Launch with no session after the intro was seen; after logout, device switch or deletion | P-Quiz1 · P-Phone (log in) · P-Phone (skip path) | Banner variants: logged out on another phone, account deleted, session expired | Button, Card | §4.2 |
| P-Phone | Enter your mobile number | `/(auth)/phone` | WS3 | S-Login | P-Reveal "Save my plan" · P-Intro/P-Welcome · skip path | P-OTP | Er (invalid number, rate limited), O (blocked: needs internet) | Header, TextField (Phone), Button, Disclaimer (DIS-10) | §5.2 |
| P-OTP | Enter the code | `/(auth)/otp` | WS3 | S-Login | P-Phone | P-Consent (new user or new notice version) · P-Home / P-Setup (returning) · back to P-Phone ("Change number") | L (verifying), Er (wrong, expired, locked), O | OTPField (single field), Button, resend timer | §5.3 |
| P-Consent | Before we save your plan | `/(auth)/consents` | WS3 | S-Login (ticks) | P-OTP for new users; any login after a notice version change | P-Name · P-Welcome (back = cancel, nothing stored) | Er, O | Notice text (consents.md §4.1), Checkbox ×3, Button, TextField (invite code, collapsed) | §5.4 |
| P-Name | What should we call you? | `/(auth)/profile` | WS3 | S-Profile | P-Consent | P-Setup | Er (validation), O | TextField (name, email), Button | §5.5 |
| P-KeepAccount | Keep my account? (**PROPOSED**, conflict-log 107 M21; held by the owner as N17: title, body, toast and route name wait for them) | `/(auth)/keep-account` (**PROPOSED**) | WS3 | — | P-OTP, when `GET /me` has `deletionScheduledFor` (sign-in with the same number within 30 days of a deletion; conflict-log 62) | "Keep my account" → `POST /privacy/delete/cancel` → P-Home with a toast · "Continue deleting" → signed out again, deletion stays scheduled → P-Welcome (deleted banner) (retention.md §7.5) | L, Er, O (blocked: needs internet) | Card, Button | §10.7 AC4 |

## 3. Assessment (WS7)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Quiz1 | Let's get to know you (age, city, salary, other income) | `/quiz` (full-screen flow; step 1; `?step=1` opens it) | — (site quiz step 1) | P-Intro · P-Welcome · Home "Find your money level" · P-Level/P-Plan "Change my numbers" (as retake) | P-Quiz2 · "Do it later" → P-Phone (skip path) or back to Home (signed in) · under-18 block | Er (validation), P (not sure chosen) | Header, StepProgress, TextField (age), Chip (city), AmountInput (Quiz), Button | §4.3 |
| P-Quiz2 | Where does your money go? | `/quiz` (step 2) | — (site step 2) | P-Quiz1 | P-Quiz3 · back | Er | AmountInput ×5 (Quiz), live spent/left bar, Button | §4.3 |
| P-Quiz3 | Insurance | `/quiz` (step 3) | — (site step 3) | P-Quiz2 | P-Quiz4 · back | Er | Chip groups ×3, AmountInput (premium, optional), Disclaimer (DIS-4) | §4.3 |
| P-Quiz4 | Emergency fund | `/quiz` (step 4) | — (site step 4) | P-Quiz3 | P-Quiz5 · back | Er | AmountInput (Quiz) + "Nothing yet", target line | §4.3 |
| P-Quiz5 | Investments | `/quiz` (step 5) | — (site step 5) | P-Quiz4 | P-Reveal ("See my money identity") · back | Er | AmountInput (Quiz) + "Nothing yet", Button | §4.3 |
| P-Reveal | Your money identity (staged checks → result) | `/reveal` (modal) | — (site result) | P-Quiz5 | P-Phone ("Save my plan") · P-Share · P-Quiz1 ("Change my numbers") · P-Quiz1 cleared ("Start again") · P-Home ("Done", signed in) · P-HowCalc | L (staged checks ≤ 2 s), P, Er (engine failure → retry) | RevealChecklist, Ladder, PlanBar, Card (dark "What you might be missing"), ListRow (next steps), Button, Disclaimer (DIS-1, DIS-5) | §4.4 |
| P-HowCalc | How we calculated this | sheet (no route): inside P-Reveal, and on the saved assessment from P-Plan and P-Level | — | P-Reveal · P-Plan · P-Level ("How we calculated this") | Back | P | BottomSheet, Disclaimer (DIS-2, DIS-3, DIS-6/7) | §4.5 |
| P-Plan | Your monthly plan | `/plan` | — | P-Level ("See your plan") · after a P-PlanInputs save. You has no "Your plan" row in V1 (conflict-log 107, E14) | P-PlanInputs · P-HowCalc · P-Quiz1 (no quiz) · P-Setup | L, P, E (no quiz → "Find your money level"), O (cached) | PlanBar, Card (Roll), Button, Disclaimer | §4.6 |
| P-PlanInputs | Plan inputs (edit quiz answers) | `/plan/inputs` → `/plan/inputs/[step]` | — | P-You · P-Plan · P-Level · bucket "Update your plan" · provisional chip | Save → recalculation summary sheet → P-Plan or P-LevelUp | L, Er, O (blocked: saving needs internet) | ListRow, quiz step components (pre-filled), BottomSheet (summary) | §4.7 |
| P-Level | Your level (money rings + ladder) | `/level` | — | Home level card · P-You | P-Plan · P-PlanInputs · P-GoalEdit (EF suggestion) · P-Quiz1 (no quiz) | L, P, E (no quiz state) | MoneyRings (lg), Ladder, Card, Button, Disclaimer | §4.8 |
| P-LevelUp | Level-up moment | `/level-up` (modal) | — | After P-MonthlyRead · after P-PlanInputs save · after an EF deposit · N20 push | P-Level · P-Referral prompt (once, I09) · Home | — (Reduce Motion: fade) | MoneyRings (lg; new arcs fill, tick), Button | §4.9 |

## 4. Home and onboarding hand-off (WS7)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Home | Home | `/(tabs)` index (`/`); `paisaroll://home` → `/home` dismisses to it | S-Home | Tab · app open · most pushes | P-Spends (money card) · P-AddSheet / P-VoiceText (add bar) · P-Level (level card) · P-Rewards (coin pill) · P-StreakSheet (streak chip) · contextual cards | L (skeleton), E (tracker not set up → setup card), O, P (level card chip), outdated balance, negative balance, no quiz (empty rings + "Find your money level") | Header (greeting), CoinPill, StreakChip, Card (money), VoiceInputBar, MoneyRings (sm), InsightTile, Card (contextual), Toast | §6.2 |
| P-Setup | Set up your money (create / edit) | `/setup` (create, modal) · `/you/salary` (edit) | S-ExpSetup | After P-Name · Home setup card · P-You "Salary and salary date" | P-GoalEdit (suggested) or P-Home · back (edit) | Er, O (blocked) | AmountInput (Keypad), day picker (BottomSheet), Card (info), Button | §6.3 |
| P-FirstSpend | Guided first spend | Overlay on `/(tabs)/home` | S-ExpFirst | First Home visit after setup (plan §4 stage 5) | P-NotifPrime after save · dismiss | O (works offline) | VoiceInputBar with coach mark, Toast | §6.4 |
| P-NotifPrime | Want a 9 pm nudge? (reminders pre-prompt) | sheet on P-Home (`RemindersSheet`, no route) | — | After the first spend saves (plan §4 stage 5) · once after the day-7 check-in if declined · P-Reminders when OS permission is off | OS permission dialog · Not now | — | BottomSheet, Button (text: consents.md §4.2) | §6.5 |
| P-AnalyticsCard | Help us improve PaisaRoll? | sheet on P-Home (`AnalyticsSheet`, no route) | — | Once, after tracker setup (consents.md §3, §4.3) | Allow / Not now → continue | O (needs internet; retried next open) | BottomSheet, Button | §5.6 |

## 5. Spends (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Spends | Spends · Activity view | `/(tabs)/spends` | S-Expenses / S-Expenses-Free (SJ p.11–13) | Tab · Home money card | P-Insights (segment) · P-CyclePicker · P-Balance · P-AddSheet · P-VoiceText · P-Bills · P-Entry (edit) · P-EntryList | L, E (no spends yet), O, outdated, day-1 variant, not set up (→ P-Setup) | Header, SegmentedControl (Activity · Insights), Card (balance), VoiceInputBar, ListRow (bills, entries), EmptyState, Toast | §6.6 |
| P-AddSheet | What do you want to add? | `/add` (sheet) | S-AddSheet / S-AddSheet-Plus (SJ p.12, 14) | "+" on Home/Spends · N12 push | P-Entry (spend / income / investment) · P-VoiceText · P-Balance · P-StmtUpload · goal deposit (P-Deposit) · "No spend today" | O (statement and balance rows disabled with "Needs internet"; spend, income, goal deposit and "No spend today" work offline, conflict-log 103) | BottomSheet, ListRow | §6.7 |
| P-Entry | Add / edit an entry (spend, income, investment; a card bill payment is recorded from P-Bills "Mark paid", categories §8.5) | `/entry/new?type=` · `/entry/[id]` (sheet) | S-AddExpense-Free (SJ p.12) | P-AddSheet · entry rows · P-DayMap day · P-Bills "Mark paid" | Save → back with Toast · Delete (ConfirmSheet) | Er (validation), O (saves to outbox, "Waiting to sync") | AmountInput (Keypad), TextField ("What was it?"), Chip (category), date picker, Button | §6.8 |
| P-VoiceText | Type it like a message / voice | `/voice` (modal) | S-AddExpense (Plus) | Add bar text or mic · P-AddSheet "Say or type many at once" | Save N spends → back · edit an item → inline | L (listening, parsing), Er (couldn't read, mic denied, recogniser unavailable), O (works offline) | VoiceInputBar, ListRow (parsed items with Chip), Button | §6.9 |
| P-Balance | Update bank balance | `/balance` (sheet) | Balance edit sheet (SH §10.3) | Balance card "Edit" · outdated card · N10 · P-AddSheet | Save → back | Er, O (blocked: balance updates need internet, offline-sync §1) | AmountInput (Keypad), Button | §6.10 |
| P-EntryList | All entries | `/entries?cycle=&category=&bucket=&day=` (each optional; `bucket` keeps that bucket's spends by the user's category map, from P-Bucket's See entries) | S-Expenses "See all" | P-Spends "See all" · insight tiles (filtered) · P-Bucket category | P-Entry (edit) | L, E (no entries for the filter), O | Header, Chip (filters), ListRow (grouped by day) | §6.11 |
| P-CyclePicker | Salary cycles | `/cycles` (sheet) | Cycle chip (SH §10.3) | Cycle chip on Spends/Insights | Selects a past cycle (read-only views) | L, E (first cycle) | BottomSheet, ListRow | §6.12 |
| P-StmtUpload | Upload bank statement | `/statement/upload` | S-StmtUpload (SJ p.14) | P-AddSheet · I05 suggestion card · P-Setup ("Set up from a statement") | P-StmtPattern · P-Entry ("Add your spends by hand", when the statement can't be read) · back | L (reading, ≤ 30 s target), Er (wrong password, too short, not PDF, too large, unreadable, rate limited), O (blocked) | Card (file), TextField (password), Checkbox (statement consent), Button, Disclaimer (DIS-9) | §6.13 |
| P-StmtPattern | Your spending pattern | `/statement/[id]/pattern` | S-StmtPattern (SJ p.14) | P-StmtUpload | P-StmtReview ("Use this to set up my tracker") · close | L, Er | BarChart (6 months), ListRow (where it goes, we found), Button | §6.14 |
| P-StmtReview | Check what we found | `/statement/[id]/review` | — (adds the correction step, plan §8 risks) | P-StmtPattern | Apply → P-Spends with Toast · back | Er, O (blocked) | ListRow + Switch per item, AmountInput, Button, ConfirmSheet (salary change) | §6.15 |
| P-Bills | Bills & EMIs | `/bills` | Upcoming bills (SJ p.13) | P-Spends section · P-You · N07/N08 | P-BillEdit · Mark paid → P-Entry/auto entry | L, E (no bills), quiz EMIs line (quiz EMIs above ₹0 and no EMI bill; above the list or the empty state), O | ListRow, Button, EmptyState | §6.16 |
| P-BillEdit | Add / edit bill or EMI | `/bills/new` · `/bills/[id]` (sheet) | Bill (SH §11.4) | P-Bills · P-EMI "Add as an EMI reminder" · P-StmtReview | Save · Delete (ConfirmSheet) | Er, O (blocked: bills need internet, offline-sync §1) | TextField, AmountInput (Keypad), day picker, Chip (category), Switch (repeat), Button | §6.17 |

## 6. Goals (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Goals | Goals | `/(tabs)/goals` | S-Goal list (SJ p.11) | Tab · N15 | P-GoalDetail · P-GoalEdit (new, suggested EF) · P-Deposit | L, E (no goals), O, P (emergency-fund suggestion chip), limit reached, achieved group (Goal Achiever caption) | Header, Card (EF), GoalProgress, ListRow, Button, EmptyState | §7.2 |
| P-GoalDetail | Goal detail | `/goals/[id]` | S-Goal (edit / add money) | P-Goals · goal milestone toast | P-Deposit (add / take out) · P-GoalEdit · Delete (ConfirmSheet) | L, O, achieved | GoalProgress (25/50/75/100 markers), ListRow (deposits), Button | §7.3 |
| P-GoalEdit | New goal / edit goal / suggested first goal | `/goals/new?suggested=` · `/goals/new?tile=` · `/goals/[id]/edit` | S-Goal (SJ p.11) | After P-Setup (suggested) · P-Goals · P-Level · goal tip | Start my goal → P-Home (onboarding) or P-GoalDetail · "Later" | Er, O (blocked: goals need internet to create), P (suggested emergency fund chip), limit reached | Chip (tile variant), AmountInput (Keypad), SegmentedControl (3/6/12 months; no date picker in V1, conflict-log 106), Card ("Save every month"), Button | §7.4 |
| P-Deposit | Add money / take money out | `/goals/[id]/deposit?mode=` (sheet) | S-Goal "add money" | P-GoalDetail · EF card · P-AddSheet | Save → back with Toast or milestone sheet → maybe P-LevelUp (EF) | Er, O (a deposit waits to sync, conflict-log 103; taking money out is blocked: it needs internet, offline-sync §1) | AmountInput (Keypad), date, Button | §7.5 |

## 7. Insights, check-in and the monthly read (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Insights | Spends · Insights view | `/(tabs)/spends?view=insights` | S-Analytics-Free + S-Analytics (SJ p.15–16) | Segment on Spends · Home insight card | P-Bucket · P-MoneyType · P-Grade · P-DayMap · P-MonthlyRead · P-EntryList (tiles) · P-Plan | L, E (too little data), O (cached), no-plan state (skip path), building-baseline state | SegmentedControl, PlanBar/BarChart, Card (Roll), InsightTile, Card (money type, grade), Button | §8.2 |
| P-Bucket | Bucket detail | `/insights/bucket/[bucket]` | S-Bucket (SJ p.15–16) | P-Insights · P-Plan | P-CategoryMap (remap) · P-EntryList | L, E, O | SegmentedControl (Week/Month/Year), BarChart (last 3 months), ListRow | §8.3 |
| P-CategoryMap | Categories and buckets | `/categories` (or sheet for one category) | "Wrong bucket?" (SH §12.4) | P-Bucket · P-You "Categories" | Save · reset | O (blocked: mapping is a profile setting, online-only) | ListRow, Chip (bucket picker), ConfirmSheet | §8.4 |
| P-DayMap | Day by day | `/insights/daymap` | S-DayMap (SJ p.16) | P-Insights | Day → P-EntryList (that day) | L, E, O | Heatmap, BarChart (weekday averages), ListRow (facts) | §8.5 |
| P-MoneyType | Your money type | `/insights/money-type` (sheet) | S-Analytics money type sheet | P-Insights card | Back | L, locked (not enough data), "so far this month" | BottomSheet, ListRow (last 6 months) | §8.6 |
| P-MoneyTypeReveal | Meet your money type | `/insights/money-type/reveal` (modal) | — | The first Insights visit after the unlock (plan §4 stage 8; conflict-log 107, C4) · N16 | P-Share · P-Insights | — | StoryCard, ShareCard, Button | §8.7 |
| P-Grade | Report card | `/insights/grade` | S-Analytics grade · Wrap report card | P-Insights | P-EntryList (fix one thing) | L, building baseline (before the 4th salary day, conflict-log 32) | Card, ListRow (category grades) | §8.8 |
| P-MonthlyRead | Your month (monthly read) | `/monthly-read?cycle=` (full-screen flow; `/monthly-read/[cycleId]` redirects, N11) | S-Wrap (SJ p.16) | N09/N11 merged push · Home card · P-Insights | P-Share (not built yet) · P-LevelUp (if level changed) · Done → Home | L, short read (too little data), O (cached once loaded) | StoryCard (5), ShareCard, Button | §8.9 |
| P-Share | Share preview | `/share/[kind]` (sheet; `identity`, `money-type`) | Wrap share (SH §12.9) | P-Reveal · P-MoneyTypeReveal · P-MonthlyRead (not built yet) · P-LevelUp (not built yet; owner, conflict-log 107) | System share sheet (text) · close | — | ShareCard, Button | §8.10 |
| P-CheckIn | Weekly check-in | `/check-in` (full-screen flow; `/check-in/[weekId]` redirects to the current check-in, N14) | — | N14 · Home card · day-7 streak | Done → coins Toast → Home · P-FreezeSheet (day 7) | L, O (cached once generated) | StoryCard (≤ 5), Button | §9.6 |

## 8. Rewards and referrals (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Rewards | Rewards (coins, streak, badges) | `/rewards` | S-Coins (SJ p.4) | Home CoinPill · P-You · N17/N19 | P-CoinHistory · P-Themes · P-FreezeSheet · P-StreakSheet · P-BadgeSheet · P-Referral | L, O (cached; buying disabled), pending values | Card (balance, streak), ListRow (earn tasks, use coins), Badge, Disclaimer (DIS-8) | §9.2 |
| P-CoinHistory | Coin history | `/rewards/history` | S-Coins history | P-Rewards | — | L, E, O | ListRow (earned, spent, expired, reversed) | §9.3 |
| P-Themes | Themes for your month | `/rewards/themes` | S-Themes (SJ p.4) | P-Rewards | Preview → buy (ConfirmSheet) / use | L, O (buying disabled) | Card (theme preview), Button, ConfirmSheet | §9.4 |
| P-FreezeSheet | Get a streak freeze | `/rewards/freeze` (sheet) | — (plan D6) | P-Rewards · day-7 check-in card · I04 Home card | Use 50 coins · Not now | Er (insufficient coins, max held), O (disabled) | ConfirmSheet | §9.5 |
| P-StreakSheet | How streaks work | `/rewards/streak` (sheet) | — | Home StreakChip · P-Rewards · N13 | Get a freeze · close | — | BottomSheet | §9.5 |
| P-BadgeSheet | Badge detail | `/rewards/badge/[code]` (sheet) | Badges (SH §13.6) | Badge tap anywhere · I02 | Close | earned / locked | BottomSheet, Badge | §9.7 |
| P-Referral | Invite friends | `/invite` | — (Earn "Invite" task, SJ p.4) | P-Rewards · P-You · I09 after a peak moment · N18 | WhatsApp / system share · copy code | L, E (no invites yet), O (sharing works; status cached) | Card (code), Button, ListRow (invite status) | §9.8 |

## 9. You, help, legal, tools (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-You | You | `/(tabs)/you` | S-Settings (SJ p.3) | Tab | All rows below · P-Level · P-PlanInputs · P-Setup (edit) · P-Bills · P-CategoryMap · P-Rewards · P-Referral · log out (ConfirmSheet) | L, O | Card (profile), ListRow, Switch (haptics) | §10.2 |
| P-ProfileEdit | Edit profile | `/you/profile` (sheet) | Profile sheet (SH §14.1) | P-You | Save · P-PhoneChange | Er, O (blocked) | TextField, Button | §10.3 |
| P-PhoneChange | Change mobile number | `/you/phone` | SH §14.1 (new OTP) | P-ProfileEdit | OTP to the new number → done | Er (number in use, OTP errors), O (blocked) | TextField (Phone), OTPField, Button | §10.3 |
| P-Reminders | Reminders | `/you/reminders` | Reminders toggle (SH §14.1) | P-You · notification settings deep link | P-NotifPrime / OS settings | O (blocked: reminder consent changes are online-only, consents.md §8), OS permission off banner | Switch, time picker, ListRow | §10.4 |
| P-Privacy | Privacy & consents | `/you/privacy` | S-Privacy (SJ p.3) | P-You | P-Export · P-Delete · consent toggles · statement data delete · legal links | L, O (consent changes blocked: online-only, consents.md §8) | ListRow, Switch, ConfirmSheet | §10.5 |
| P-Export | Download my data | `/you/privacy/export` | "Download my data" (SH §14.2) | P-Privacy · N04 | OTP → request created · download when ready | L, Er, O (blocked), requested / ready / expired | Card, OTPField, Button | §10.6 |
| P-Delete | Delete my account | `/you/privacy/delete` | "Delete my account" (SH §14.2) | P-Privacy · "withdraw required consent" | OTP → final confirm → P-Welcome (deleted banner) | Er, O (blocked), unsynced-entries warning | Card, OTPField, ConfirmSheet | §10.7 |
| P-Help | Help | `/you/help` | Help and support (SH §14.1) | P-You · N03 · error screens | WhatsApp · phone call · P-FAQ | L (FAQ list), O (FAQ cached; contact links still work) | ListRow, Button | §10.8 |
| P-FAQ | FAQ article | `/you/help/[faqId]` | FAQ | P-Help | Back · contact | L, Er, O (cached) | Text, Button | §10.8 |
| P-Legal | About & legal | `/you/legal` | — | P-You · consent links | In-app browser: Terms, Privacy Policy, Grievance, Disclaimer | O (pages need internet) | ListRow, Disclaimer (DIS-1) | §10.9 |
| P-Licences | Licences | `/you/licences` | — | P-Legal | Back | O | ListRow | §10.9 |
| P-EMI | EMI calculator | `/tools/emi` | S-EMI (SJ p.5) | P-You "Tools" · P-BillEdit (category EMIs) | P-BillEdit ("Add as an EMI reminder") | — (fully on device) | SegmentedControl (loan type), AmountInput (slider + box), Chip (tenure), Card (result), Disclaimer (DIS-11) | §11 |

## 10. Plus (not built in the app; api only: RevenueCat, conflict-log 107, E15; hidden while `plus_enabled = false`, plan C5) (WS8)

| ID | Name | Route | Shugyo | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|---|
| P-Plus | PaisaRoll Plus | `/plus` (modal) | S-Plus (SJ p.13) | None in V1 (flag off). Later: P-You plan card | Store purchase (RevenueCat) · Skip | L, Er (purchase failed), O | Card, Button | §12.3 |
| P-PlusActive | Plus is on | `/plus/active` | S-PlusPaid (SJ p.13) | After purchase (later) | P-Spends | — | Card, Button | §12.3 |

## 11. Admin console (WS10, `admin.paisaroll.com`, IAP sign-in, plan §3 area I)

| ID | Name | Route | Entry points | Exits | States | Key components | PRD |
|---|---|---|---|---|---|---|---|
| A-01 | User search | `/users` | Sign-in landing | A-02 | E (no match), Er | Search by full phone (HMAC lookup), masked results table | §13.2 |
| A-02 | User detail (masked) | `/users/:id` | A-01 | A-03 · A-04 · A-06 · A-07 | L, Er | Tabs: profile, sessions & devices, consents, tracker summary, coins ledger, referrals, privacy requests, notifications log | §13.3 |
| A-03 | Reveal data (reason required) | dialog on A-02 | "Reveal" on a masked field | Back to A-02 (revealed for 5 min) | Er | Reason picker + note (required), audit write | §13.3 |
| A-04 | Sessions and OTP | dialog on A-02 | A-02 | — | Er | Revoke sessions, unlock OTP lockout (both with reason) | §13.4 |
| A-05 | Privacy request queue | `/privacy-requests` | Nav | Request detail | E, L, Er | Export/delete requests, SLA timers (72 h / 30 days), status, retry | §13.5 |
| A-06 | Coin adjustment | dialog on A-02 | A-02 coins tab | — | Er | Amount (+/−), reason code, note, confirm with ledger preview | §13.6 |
| A-07 | Referral review | `/referrals/review` | Nav · A-02 | Approve / reject | E, L | Flagged referrals with signals, decision + reason | §13.7 |
| A-08 | Flags and config | `/config` | Nav (admin) | Diff confirm | L, Er | Key/value editor with types, defaults, change history | §13.8 |
| A-09 | Content | `/content` | Nav | Preview · publish · roll back | L, Er | FAQ, insight copy, notification variants, reason/next-step templates, disclaimers; versioned | §13.9 |
| A-10 | Audit log | `/audit` | Nav · A-02 | — | E, L | Filterable log of staff and system actions | §13.10 |
| A-11 | Staff and roles | `/staff` | Nav (admin only) | — | L, Er | Allow-list entries with role viewer / support / admin | §13.11 |

## 12. Web pages on paisaroll.com (plan D17)

| ID | Name | Path (Proposed; final paths agreed with the website owner, plan D17) | Owner | Purpose | PRD |
|---|---|---|---|---|---|
| W-01 | Delete your account | `/delete-account` | WS2 API + website owner | Google Play requires deletion via a web link as well as in-app (plan §3 G, §8 store rules): phone → OTP → confirm | §10.7 |
| W-02 | Invite landing | `/r/{code}` | WS2 + website owner | Referral link: shows the invite code, sends Android to Play with the install referrer, iOS to the App Store | §9.8 |
| W-03 | Legal pages | `/terms`, `/privacy`, `/grievance`, `/disclaimer` | Business (D17) | Opened from P-Consent and P-Legal | §10.9 |
