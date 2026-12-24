# Accessibility audit plan (gate G3)

> **Status:** draft 2, 2026-12-23 (draft 1, 2026-12-15) · Owner: WS9 · **A plan, not results.** Nothing here has been run. Results go in [accessibility-audit.md](accessibility-audit.md) with the recordings; the owner signs G3 off.
> **Standard:** WCAG 2.2 AA in both themes, TalkBack and VoiceOver, text to 200%, Reduce Motion, haptics off, portrait and landscape ([accessibility.md](../design/accessibility.md) §1, §14–§15; [WS-9 brief](../plans/workstreams/WS-9.md) M3 item 10; master plan §5.6, §5.8).
> **Scope:** the 71 app screens in [screens.md](../product/screens.md) §1–§10. The admin console (A-…) and web pages (W-…) are out of scope (accessibility §1).
> **"On batch 8"** is read from `apps/mobile/src` on `ws9/batch-8` at `d94efee` (on `main` since): **Built** (a real screen), **Partly**, **Placeholder** (route exists, placeholder content) or **Not built**. Paths are under `apps/mobile/src/`. Count: 62 built, 6 partly, 0 placeholder, 3 not built.
> **Look:** the bridge scene, planks and storybook art are retired; checks name MoneyRings, CoinGlyph and badge tiles instead ([direction-ac.md](../design/direction-ac.md) §2–§4; conflict log 104).

## 1. Before the audit starts

- [ ] The release-candidate build is installed from a store track or an EAS preview build, not a dev client ([release checklist](release-checklist.md) Stage A).
- [x] The portrait lock is gone: `apps/mobile/app.json` sets `"orientation": "default"` on `ws9/batch-8` (conflict log 65).
- [x] The consent screen rework is in on `ws9/batch-8` (release checklist E-4): itemised notice, the 18+ tick and the notice version from the config (`app/(auth)/consents.tsx`). P-Consent can be audited in its final form.
- [ ] `ws9/batch-8` is on `main` (it is), and the code-level fixes in [accessibility-audit.md](accessibility-audit.md) are merged.
- [ ] Every screen in §5 is built, or the owner has agreed in writing to audit it later. Today: P-RootWarning is not built; P-Plus and P-PlusActive wait for the flag (§5.10); P-Splash, P-VoiceText, P-MonthlyRead, P-Share, P-Themes and P-Privacy are partly built (§5 says what is missing).
- [ ] Test numbers and synthetic data only. Recordings show no real phone number, name or amount (the repo is public). Where recordings are stored is open question Q23.
- [ ] Device models chosen and in hand (§2; Q23).
- [ ] Maestro flows for the §6 flows run green, so the screen-reader passes start from a known state.

Observation for the Maestro flows: routes differ from screens.md (`/(auth)/consents` for `/(auth)/consent`, `/(auth)/profile` for `/(auth)/name`, one `/quiz` route for `/quiz/1`–`/quiz/5`). Flows should find elements by accessibility label (accessibility §14.2), not by route.

## 2. Devices

From accessibility §14.1. WS9 proposes the models (accessibility §14.1, **Proposed**: the low-end device is the one in the performance budget); the owner supplies the devices (Q23).

| Slot | Device | Used for | Model |
|---|---|---|---|
| D1 | Low-end Android on Android 8 (the minimum) | Pass F; TalkBack performance | To choose |
| D2 | Mid-range Android on Android 14 or later | Passes A, B, C, D, E (Android) | To choose |
| D3 | iPhone on iOS 26 | Passes A, B, C, D, E (iOS) | To choose |
| D4 | Smallest-screen iPhone that runs the app | Pass B at narrow width | To choose |

## 3. Passes

Set-up and checks are in accessibility §14.3; this table only says where each runs.

| Pass | Devices | Theme | Summary |
|---|---|---|---|
| A. Screen readers | D2 (TalkBack), D3 (VoiceOver) | Light | Every element reachable and named; order per §6; announcements per §3.3; amounts per §4; no scores |
| B. Large text + dark | D2 at 200% font, D3 and D4 at accessibility sizes | Dark | No clipping, truncation or overlap; layout switches per §7; targets intact |
| C. Motion and haptics off | D2, D3 | Either | Reduce Motion / Remove animations on; haptics toggle off; motion-haptics §8.2 and §12 |
| D. Keyboard and switch | D2 (Switch Access), D3 (Full Keyboard Access) | Either | Every action reachable; focus visible; no traps |
| E. Automated | D2 (Accessibility Scanner), D3 (Inspector audit); CI contrast tests | Both, plus greyscale | Zero unexplained findings |
| F. Low-end performance | D1 with TalkBack | Light | Focus moves without lag; reveal and level-up timings hold |

Landscape: every screen is opened once in landscape on D2 and D3 (accessibility §15, last item).

## 4. Checks on every screen

Run these on each screen in §5 during the passes marked.

| # | Check | Pass | Source |
|---|---|---|---|
| C1 | Focus lands on the screen's heading when it opens; sheets take focus and return it on close | A, D | §3.4, §15 |
| C2 | Every control has a name, role and state; nothing unlabelled | A, E | §3.1–§3.2 |
| C3 | Every amount reads in words; compact amounts read in full; dates and times expanded | A | §4 |
| C4 | No numeric score, rank, level number, or count of arcs or rings in any text, label or hint | A | §15; product rule 1; direction-ac.md §2 rule 4 |
| C5 | At 200% nothing clips, truncates or overlaps; amounts never cut off; the screen scrolls | B | §7 |
| C6 | Every target at least 48 × 48 | B, E | §8 |
| C7 | Contrast holds in both themes; greyscale keeps every state distinguishable | B, E | §9, §10 |
| C8 | Reduce Motion: fades only, no loops; nothing lost with haptics off | C | §11, §12 |
| C9 | Status messages (save, sync, coins, errors, loading, listening) announced without moving focus | A | §3.3 |
| C10 | Each state in screens.md (E, L, Er, O, P) checked: the empty, error and offline text is read and the retry or reason is reachable | A, B | screens.md legend |
| C11 | Destructive actions: focus never lands on the destructive button first | A, D | §15 |
| C12 | Landscape works | — | §15; conflict log 65 |

## 5. Per-screen checklist

Columns A–E are the passes in §3; Lt and Dk are the light and dark screenshot reviews; Ls is landscape. Tick a box only with a recording or screenshot in the results.

### 5.1 Shell and system

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Splash | Partly · `app/(tabs)/index.tsx` (the redirect works; no loading or retry view) | Loading announced; config-fetch error readable with retry | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-SystemGate | Built · `core/shell/SystemGate.tsx` (rendered over every route, no route of its own) | Not dismissible: message read on open, store link and retry labelled, focus stays in the modal | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-RootWarning | Not built | Sheet takes focus; Continue reachable; plain wording | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.2 Intro and account

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Intro | Built · `features/intro/IntroScreen.tsx` | Card position announced; cards never auto-advance (§16 item 4, Proposed); stills with Reduce Motion; all three exits reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Welcome | Built · `features/intro/WelcomeScreen.tsx` | Banner variant read (logged out elsewhere, deleted, expired session) and focused first (conflict log 85) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Phone | Built · `app/(auth)/phone.tsx` | Field label includes the +91 prefix; error tied to the field and announced; offline reason read; DIS-10 readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-OTP | Built · `app/(auth)/otp.tsx` | One field; autofill on Android and iOS; paste works; resend timer not announced every second; screen capture blocked but TalkBack and VoiceOver still read it (§13) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Consent | Built · `app/(auth)/consents.tsx` | Order per §6; Terms and Privacy as separate rows; each tick names its purpose and state; Continue's disabled state explained; capture blocked but readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Name | Built · `app/(auth)/profile.tsx` | Name, optional email and invite code labelled; "optional" read; invalid-code error announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.3 Assessment

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Quiz1 | Built · `features/quiz/steps.tsx` | "Step 1 of 5" in the heading, StepProgress hidden; each amount set by typing or tapping the track, no drag needed; "Not sure" labelled; "Do it later" reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz2 | Built · `features/quiz/steps.tsx` | Order per §6; live spent/left line announced politely without moving focus | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz3 | Built · `features/quiz/steps.tsx` | Chip groups labelled; selected state shown by more than colour; DIS-4 readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz4 | Built · `features/quiz/steps.tsx` | "Nothing yet" labelled; target line read in words | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz5 | Built · `features/quiz/steps.tsx` | "Nothing yet"; the result button named "See my money identity" | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Reveal | Built · `features/reveal/RevealScreen.tsx` (Share waits for the identity card) | Order per §6; staged checks announced and skippable; fades only with Reduce Motion; one `celebrate`; provisional chip and DIS-5 read when shown; each Ladder row says its name and "You're here" in words, never by its ring glyph alone or a level number (direction-ac.md §3.5); plan rows in words; DIS-1 visible | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-HowCalc | Built · `features/reveal/ui/HowCalcSheet.tsx` | Sheet takes and returns focus; disclaimers read; no weights, thresholds or scores | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Plan | Built · `features/bridge/PlanScreen.tsx` | PlanBar rows per §5; label above the bar at large text; P, E and O states | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-PlanInputs | Built · `features/bridge/PlanInputsScreen.tsx`, `features/bridge/PlanStepScreen.tsx` | Quiz checks; recalculation summary sheet announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Level | Built · `features/bridge/LevelScreen.tsx` | MoneyRings (`lg`) is one image element with the words-only label, never an arc or ring count (direction-ac.md §2 rule 4, §3.3); the obstacle and "Next: …" are text (§2 rule 5); each Ladder row says its name and "You're here", never by ring fill alone, and opens to name and tagline only (§3.5) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-LevelUp | Built · `features/bridge/LevelUpScreen.tsx` | Heading "NEW MONEY LEVEL" and the identity name first, then MoneyRings; Reduce Motion shows the final frame with the tick, a fade only (direction-ac.md §3.4); one `celebrate`, on the tick; "See what's next" not reachable while invisible; no level number or arc count | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.4 Home and onboarding hand-off

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Home | Built · `features/home/HomeScreen.tsx` | Order per §6; coin pill (CoinGlyph hidden, direction-ac.md §3.6) and streak chip labels per §5; level card is one button whose label is the MoneyRings words-only label (direction-ac.md §3.2), with every ring empty and "Find your money level" when there is no quiz (conflict log 106); "Next step" row names where it goes; add bar field, mic and add labelled; denied mic leaves typing working | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Setup | Built · `features/home/SetupScreen.tsx`, `features/home/SalaryEditScreen.tsx` | Salary and salary-date fields labelled; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FirstSpend | Built · `features/home/HomeScreen.tsx` (a card on Home, not an overlay) | Coach mark read first and dismissible; works offline; save toast announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-NotifPrime | Built · `features/home/ui/RemindersSheet.tsx` | Sheet focus; both choices equally easy; no false urgency | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-AnalyticsCard | Built · `features/home/ui/AnalyticsSheet.tsx` | Allow and Not now equally weighted and labelled | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.5 Spends

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Spends | Built · `features/spends/SpendsScreen.tsx` | Segment state read; rows read "… rupees spent" if the §4 proposal is accepted; offline banner read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-AddSheet | Built · `features/spends/ui/AddSheet.tsx` | Every option named; "No spend today" result announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Entry | Built · `features/spends/EntryScreen.tsx` | Order per §6; amount focused with keypad; category selection not by colour alone; date expanded; the Undo toast after a delete stays while a screen reader is on (conflict log 102) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-VoiceText | Partly · `features/voice/VoiceTextScreen.tsx` (typing only; the mic waits on Q15) | Parsing and "couldn't read" announced; each parsed item editable and labelled. When the mic is built: listening announced; denied mic keeps the typed path | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Balance | Built · `features/spends/BalanceScreen.tsx` | Amount in words; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-EntryList | Built · `features/spends/EntryListScreen.tsx` | Filter chip states; day headings; dates expanded | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CyclePicker | Built · `features/spends/CyclesScreen.tsx` | Cycles read as "1 to 30 November" | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtUpload | Built · `features/statements/StmtUploadScreen.tsx` | Password field named as the file's password, show/hide labelled, hint read (§13); reading progress and errors announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtPattern | Built · `features/statements/StmtPatternScreen.tsx` | BarChart title, summary and bars as a list (§5) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtReview | Built · `features/statements/StmtReviewScreen.tsx` | Each switch names its item; amounts editable; result toast announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Bills | Built · `features/bills/BillsScreen.tsx` | Due dates expanded; "Mark paid" names the bill | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-BillEdit | Built · `features/bills/BillEditScreen.tsx` | Delete through ConfirmSheet, focus not on Delete first; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.6 Goals

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Goals | Built · `features/goals/GoalsScreen.tsx` | GoalProgress value text (§5); limit-reached message read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-GoalDetail | Built · `features/goals/GoalDetailScreen.tsx` | Milestones in words; deposits list read; Delete confirm focus | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-GoalEdit | Built · `features/goals/GoalEditScreen.tsx` | Fields labelled; "Later" reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Deposit | Built · `features/goals/DepositScreen.tsx` | Add or take-out mode announced; adding works offline and says it is waiting (conflict log 103); taking out says it needs internet; milestone sheet read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.7 Insights, check-in and the monthly read

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Insights | Built · `features/insights/InsightsView.tsx` | Segment state; every tile named; cycle chip read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Bucket | Built · `features/insights/BucketScreen.tsx` | Week/Month/Year state; BarChart text alternative | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CategoryMap | Built · `features/insights/CategoryMapScreen.tsx` | Bucket picker state; reset confirm; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-DayMap | Built · `features/insights/DayMapScreen.tsx` | Order per §6; List view is the default at large text; cells have a 48 hit area; patterns, not colour alone; day labels per §5 | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MoneyType | Built · `features/insights/MoneyTypeScreen.tsx` | Locked state explained in words | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MoneyTypeReveal | Built · `features/insights/MoneyTypeRevealScreen.tsx` | Story card never auto-advances; stills with Reduce Motion | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Grade | Built · `features/insights/GradeScreen.tsx` | Grade letter and its meaning in words; never the identity score; baseline state read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MonthlyRead | Partly · `features/insights/MonthlyReadScreen.tsx` (no Wrap art and no Share yet) | Order per §6; cards never auto-advance; Next, Back and Close reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Share | Partly · `features/insights/ShareScreen.tsx` (money-type card only; the identity card is not built) | Share card has a text alternative; no score on the card; the only place with `maxFontSizeMultiplier` (§7) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CheckIn | Built · `features/checkin/CheckInScreen.tsx` | At most 5 cards, never auto-advancing; coins toast announced; CoinGlyph is decorative, the words carry the coins (direction-ac.md §3.6) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.8 Rewards and referrals

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Rewards | Built · `features/rewards/RewardsScreen.tsx` | Coin and streak labels per §5; CoinGlyph hidden and "no cash value" read (direction-ac.md §3.6); badge tiles (`BadgeArt`) each one button named "… badge, earned …" or "… badge, locked. …", with "Locked" in words, not the grey tile alone (direction-ac.md §2 rule 7, §3.7); buying disabled offline with a reason | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CoinHistory | Built · `features/rewards/CoinHistoryScreen.tsx` | Earned, spent, expired and reversed read in words, not only by sign or colour | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Themes | Partly · `features/rewards/ThemesScreen.tsx` (no preview of the monthly-read card) | Preview has a text alternative; buy through ConfirmSheet | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FreezeSheet | Built · `features/rewards/FreezeSheet.tsx` | Cost read in coins; not-enough-coins message read; no false urgency | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StreakSheet | Built · `features/rewards/StreakSheet.tsx` | Plain explanation reachable in order | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-BadgeSheet | Built · `features/rewards/BadgeSheet.tsx` | Badge tile is decorative; the name is the heading; earned and locked labels per §5, "Locked" in words (direction-ac.md §3.7) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Referral | Built · `features/you/ReferralScreen.tsx`, `features/you/InviteSheet.tsx` | Invite code readable character by character; copy confirmation announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.9 You, help, legal, tools

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-You | Built · `features/you/YouScreen.tsx` | Haptics switch state read; log-out confirm focus not on the destructive button | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-ProfileEdit | Built · `features/you/ProfileEditScreen.tsx` | Fields labelled; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-PhoneChange | Built · `features/you/PhoneChangeScreen.tsx` | P-OTP checks; number-in-use error announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Reminders | Built · `features/you/RemindersScreen.tsx` | Time picker usable with a screen reader and a keyboard; OS-permission-off banner read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Privacy | Partly · `features/you/PrivacyScreen.tsx` (no "What's changed" yet) | Each consent switch names its purpose and state; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Export | Built · `features/you/ExportScreen.tsx` | P-OTP checks; requested, ready and expired states announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Delete | Built · `features/you/DeleteScreen.tsx` | P-OTP checks; unsynced-entries warning read before confirm; focus not on the final button first; deleted banner on P-Welcome | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Help | Built · `features/you/HelpScreen.tsx` | WhatsApp and call links say they leave the app | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FAQ | Built · `features/you/FaqScreen.tsx` | Article headings exposed as headings | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Legal | Built · `features/you/LegalScreen.tsx`, `features/you/LicencesScreen.tsx` | Each link names its page; DIS-1 readable; the opened page is readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-EMI | Built · `features/emi/EmiScreen.tsx` | Every amount settable by typing; tenure chips' state read; result card in words; disclaimer read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.10 Plus (hidden while `plus_enabled` is off)

Audited before the flag turns on (**Proposed**); not needed for the V1 G3 sign-off while the flag is off.

| ID | On batch 8 | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Plus | Not built | Price and terms read in full; Skip equally reachable; no false urgency | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-PlusActive | Not built | Confirmation announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

## 6. Flows

Every flow runs end to end in each pass (accessibility §14.3). Pass F runs on D1 only.

| Flow | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| Intro → quiz → reveal | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Skip path | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Sign-in: phone, OTP, consent, name | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Setup | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| First spend | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Add spend, income and "No spend today" | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Voice and text entry | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Statement upload → review | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Bills | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Goals and deposits | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Insights and day map | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Check-in | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Monthly read → level-up → share | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Rewards: freeze and theme purchase | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Invite | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| You: reminders, haptics, privacy, export, delete, help | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| EMI calculator | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| Offline add and sync | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

Also from motion-haptics §12: reveal checklist within 2000 ms on device, level-up build within 1000 ms, exactly one `celebrate` each, Reduce Motion switched on mid-animation jumps to the end state. The level-up build is now the new arcs filling (direction-ac.md §3.4). No scene uses Rive (direction-ac.md §2 rule 8), so there is nothing to pause off-screen.

## 7. Recording results

- Each defect records the fields in accessibility §14.4 (criterion, screen ID, component, device and OS, assistive technology and settings, theme, steps, expected and actual, recording), with the severity there (Blocker, Major, Minor; **Proposed**).
- A Blocker or Major gets a GitHub issue for the owning workstream, and a failing test where the check can be automated.
- Results, defect list and links to recordings go in `accessibility-audit.md`; the recordings' storage place waits on Q23.

## 8. Sign-off

G3 passes when every item in accessibility §15 is ticked with evidence, no Blocker or Major is open, and the owner signs `accessibility-audit.md`. G3 is needed before the closed beta ([release checklist](release-checklist.md) §5; testing §5).

## 9. Open items that change checks

| Item | Effect on this plan | Owner |
|---|---|---|
| Amount words: "and", and "minus" vs "spent"/"received" (accessibility §16 item 2) | C3 wording on every list | WS1 and copy owners |
| Toast timing (§16 item 3, Proposed) | C9 timing check | Owner |
| Story cards never auto-advance (§16 item 4, Proposed) | P-Intro, P-MoneyTypeReveal, P-MonthlyRead, P-CheckIn | Owner |
| Devices and recording storage (Q23) | §1, §2, §7 | Owner |
