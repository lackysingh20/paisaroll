# Accessibility audit plan (gate G3)

> **Status:** draft 1, 2026-12-15 · Owner: WS9 · **A plan, not results.** Nothing here has been run. Results go in `accessibility-audit.md` (planned) with the recordings; the owner signs G3 off.
> **Standard:** WCAG 2.2 AA in both themes, TalkBack and VoiceOver, text to 200%, Reduce Motion, haptics off, portrait and landscape ([accessibility.md](../design/accessibility.md) §1, §14–§15; [WS-9 brief](../plans/workstreams/WS-9.md) M3 item 10; master plan §5.6, §5.8).
> **Scope:** the 71 app screens in [screens.md](../product/screens.md) §1–§10. The admin console (A-…) and web pages (W-…) are out of scope (accessibility §1).
> **"On main"** is read from `apps/mobile` on `main` at `ad8896c`: **Built** (a real screen), **Partly**, **Placeholder** (route exists, placeholder content) or **Not built**.

## 1. Before the audit starts

- [ ] The release-candidate build is installed from a store track or an EAS preview build, not a dev client ([release checklist](release-checklist.md) Stage A).
- [ ] The portrait lock is gone: `app.json` still sets `"orientation": "portrait"`; landscape support was decided in conflict log 65 (WS3).
- [ ] The consent screen rework is in (release checklist E-4), so P-Consent is audited in its final form.
- [ ] Every screen in §5 is built, or the owner has agreed in writing to audit it later.
- [ ] Test numbers and synthetic data only. Recordings show no real phone number, name or amount (the repo is public). Where recordings are stored is open question Q22.
- [ ] Device models chosen and in hand (§2; Q22).
- [ ] Maestro flows for the §6 flows run green, so the screen-reader passes start from a known state.

Observation for the Maestro flows: routes on `main` differ from screens.md (`/(auth)/consents` for `/(auth)/consent`, `/(auth)/profile` for `/(auth)/name`, one `/quiz` route for `/quiz/1`–`/quiz/5`). Flows should find elements by accessibility label (accessibility §14.2), not by route.

## 2. Devices

From accessibility §14.1. WS9 proposes the models (accessibility §14.1, **Proposed**: the low-end device is the one in the performance budget); the owner supplies the devices (Q22).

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
| C4 | No numeric score, rank, level number or plank count in any text, label or hint | A | §15; product rule 1 |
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

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Splash | Partly (redirect only) | Loading announced; config-fetch error readable with retry | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-SystemGate | Not built | Not dismissible: message read on open, store link and retry labelled, focus stays in the modal | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-RootWarning | Not built | Sheet takes focus; Continue reachable; plain wording | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.2 Intro and account

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Intro | Built | Card position announced; cards never auto-advance (§16 item 4, Proposed); stills with Reduce Motion; all three exits reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Welcome | Built | Banner variant read (logged out elsewhere, deleted, expired session) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Phone | Built | Field label includes the +91 prefix; error tied to the field and announced; offline reason read; DIS-10 readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-OTP | Built | One field; autofill on Android and iOS; paste works; resend timer not announced every second; screen capture blocked but TalkBack and VoiceOver still read it (§13) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Consent | Built (rework pending) | Order per §6; Terms and Privacy as separate rows; each tick names its purpose and state; Continue's disabled state explained; capture blocked but readable. Re-run after the WS3 rework | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Name | Built | Name, optional email and invite code labelled; "optional" read; invalid-code error announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.3 Assessment

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Quiz1 | Built | "Step 1 of 5" in the heading, StepProgress hidden; each amount set by typing or tapping the track, no drag needed; "Not sure" labelled; "Do it later" reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz2 | Built | Order per §6; live spent/left line announced politely without moving focus | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz3 | Built | Chip groups labelled; selected state shown by more than colour; DIS-4 readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz4 | Built | "Nothing yet" labelled; target line read in words | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Quiz5 | Built | "Nothing yet"; the result button named "See my money identity" | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Reveal | Built | Order per §6; staged checks announced and skippable; fades only with Reduce Motion; one `celebrate`; provisional chip and DIS-5 read when shown; Ladder is one element (§5); plan rows in words; DIS-1 visible | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-HowCalc | Built (sheet) | Sheet takes and returns focus; disclaimers read; no weights, thresholds or scores | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Plan | Not built | PlanBar rows per §5; label above the bar at large text; P, E and O states | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-PlanInputs | Not built | Quiz checks; recalculation summary sheet announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Level | Not built | BridgeScene one element in words, never a plank count; Ladder vertical at large text | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-LevelUp | Not built | Heading first; fades only with Reduce Motion; one `celebrate`; no level number | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.4 Home and onboarding hand-off

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Home | Placeholder | Order per §6; coin pill and streak chip labels per §5; add bar field, mic and add labelled; denied mic leaves typing working | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Setup | Not built | Salary and salary-date fields labelled; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FirstSpend | Not built | Coach mark read first and dismissible; works offline; save toast announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-NotifPrime | Not built | Sheet focus; both choices equally easy; no false urgency | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-AnalyticsCard | Not built | Allow and Not now equally weighted and labelled | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.5 Spends

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Spends | Placeholder | Segment state read; rows read "… rupees spent" if the §4 proposal is accepted; offline banner read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-AddSheet | Not built | Every option named; "No spend today" result announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Entry | Not built | Order per §6; amount focused with keypad; category selection not by colour alone; date expanded | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-VoiceText | Not built | Listening and parsing announced; denied mic keeps the typed path; each parsed item editable and labelled | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Balance | Not built | Amount in words; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-EntryList | Not built | Filter chip states; day headings; dates expanded | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CyclePicker | Not built | Cycles read as "1 to 30 November" | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtUpload | Not built | Password field named as the file's password, show/hide labelled, hint read (§13); reading progress and errors announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtPattern | Not built | BarChart title, summary and bars as a list (§5) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StmtReview | Not built | Each switch names its item; amounts editable; result toast announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Bills | Not built | Due dates expanded; "Mark paid" names the bill | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-BillEdit | Not built | Delete through ConfirmSheet, focus not on Delete first; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.6 Goals

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Goals | Placeholder | GoalProgress value text (§5); limit-reached message read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-GoalDetail | Not built | Milestones in words; deposits list read; Delete confirm focus | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-GoalEdit | Not built | Fields labelled; "Later" reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Deposit | Not built | Add or take-out mode announced; milestone sheet read; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.7 Insights, check-in and the monthly read

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Insights | Not built | Segment state; every tile named; cycle chip read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Bucket | Not built | Week/Month/Year state; BarChart text alternative | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CategoryMap | Not built | Bucket picker state; reset confirm; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-DayMap | Not built | Order per §6; List view is the default at large text; cells have a 48 hit area; patterns, not colour alone; day labels per §5 | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MoneyType | Not built | Locked state explained in words | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MoneyTypeReveal | Not built | Story card never auto-advances; stills with Reduce Motion | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Grade | Not built | Grade letter and its meaning in words; never the identity score; baseline state read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-MonthlyRead | Placeholder | Order per §6; cards never auto-advance; Next, Back and Close reachable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Share | Not built | Share card has a text alternative; no score on the card; the only place with `maxFontSizeMultiplier` (§7) | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CheckIn | Placeholder | At most 5 cards, never auto-advancing; coins toast announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.8 Rewards and referrals

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-Rewards | Not built | Coin and streak labels per §5; locked badges say "Locked"; buying disabled offline with a reason | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-CoinHistory | Not built | Earned, spent, expired and reversed read in words, not only by sign or colour | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Themes | Not built | Preview has a text alternative; buy through ConfirmSheet | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FreezeSheet | Not built | Cost read in coins; not-enough-coins message read; no false urgency | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-StreakSheet | Not built | Plain explanation reachable in order | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-BadgeSheet | Not built | Earned and locked labels per §5 | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Referral | Not built | Invite code readable character by character; copy confirmation announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.9 You, help, legal, tools

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
|---|---|---|---|---|---|---|---|---|---|---|
| P-You | Placeholder | Haptics switch state read; log-out confirm focus not on the destructive button | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-ProfileEdit | Not built | Fields labelled; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-PhoneChange | Not built | P-OTP checks; number-in-use error announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Reminders | Not built | Time picker usable with a screen reader and a keyboard; OS-permission-off banner read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Privacy | Not built | Each consent switch names its purpose and state; offline reason read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Export | Not built | P-OTP checks; requested, ready and expired states announced | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Delete | Not built | P-OTP checks; unsynced-entries warning read before confirm; focus not on the final button first; deleted banner on P-Welcome | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Help | Not built | WhatsApp and call links say they leave the app | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-FAQ | Not built | Article headings exposed as headings | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-Legal | Not built | Each link names its page; DIS-1 readable; the opened page is readable | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |
| P-EMI | Not built | Every amount settable by typing; tenure chips' state read; result card in words; disclaimer read | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] | [ ] |

### 5.10 Plus (hidden while `plus_enabled` is off)

Audited before the flag turns on (**Proposed**); not needed for the V1 G3 sign-off while the flag is off.

| ID | On main | Screen-specific checks | A | B | C | D | E | Lt | Dk | Ls |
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

Also from motion-haptics §12: reveal checklist within 2000 ms on device, level-up build within 1000 ms, exactly one `celebrate` each, Reduce Motion switched on mid-animation jumps to the end state, Rive pauses off-screen.

## 7. Recording results

- Each defect records the fields in accessibility §14.4 (criterion, screen ID, component, device and OS, assistive technology and settings, theme, steps, expected and actual, recording), with the severity there (Blocker, Major, Minor; **Proposed**).
- A Blocker or Major gets a GitHub issue for the owning workstream, and a failing test where the check can be automated.
- Results, defect list and links to recordings go in `accessibility-audit.md`; the recordings' storage place waits on Q22.

## 8. Sign-off

G3 passes when every item in accessibility §15 is ticked with evidence, no Blocker or Major is open, and the owner signs `accessibility-audit.md`. G3 is needed before the closed beta ([release checklist](release-checklist.md) §5; testing §5).

## 9. Open items that change checks

| Item | Effect on this plan | Owner |
|---|---|---|
| Amount words: "and", and "minus" vs "spent"/"received" (accessibility §16 item 2) | C3 wording on every list | WS1 and copy owners |
| Toast timing (§16 item 3, Proposed) | C9 timing check | Owner |
| Story cards never auto-advance (§16 item 4, Proposed) | P-Intro, P-MoneyTypeReveal, P-MonthlyRead, P-CheckIn | Owner |
| Portrait lock removal (conflict log 65) | Ls column on every screen | WS3 |
| Devices and recording storage (Q22) | §1, §2, §7 | Owner |
