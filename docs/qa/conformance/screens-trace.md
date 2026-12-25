# Screens traceability: every state in screens.md, the code and its test

Day six, 2026-12-27, traced against `ws9/batch-9` at 80506646. **Checked again on 2026-12-25 at 315dfc34** (the lanes date their files ahead of the calendar), after the first overnight merges, **and again at 87822230** at 08:00 IST, after all of them: the counts are the same.

Each row is one state from the States column of [screens.md](../../product/screens.md), sections 1 to 10, with the code that draws it and the test that proves it. The gaps come first: what the app does wrong by size, then what isn't built, then missing tests. Lane A fixes them; this document only finds them.

## Result

| 180 states | Count |
|---|---|
| Built, with a test on batch-9 | 109 |
| Built, but the only test found is lane A's, not merged yet | 31 |
| Gaps: batch-9 doesn't do what screens.md says | 30 |
| Waiting for the owner | 10 |

**Merging lane A's day-five work closes all 30 gaps.** On a trial merge of batch-9 with every finished branch (nothing pushed), all of these states pass. `ws3/screen-states` (e5c0db87) holds the fixes and the tests, and `docs/a11y-day5` (d206742b) includes it.

How it was checked: lane A's `screen-states.test.tsx` has one check per state, named in the column's own words. It was copied into an untouched batch-9 and run there, on both commits: 141 pass, 30 fail and 10 are to do. (One of the 141 only compares its list with the doc, so it isn't a state.) Nothing was run on a phone.

## What changed at 87822230

**Still the same 30 gaps**, state by state: 141 pass, 30 fail, 10 are to do. Lane A's fixes are now in `proposal/lane-a-held`, which merges cleanly; with it, 171 pass and none fail. The Android nightly met four of the gaps for itself.

**The three flows in the table below still have to change with it.** The stack doesn't edit them, so the next Android nightly after that merge fails on them. In `05-you.yaml`, the wait for `export-retry` is wrong as well: that button shows only when an export was asked for and couldn't be read.

`proposal/offline-wording` now makes the copy change in point 3, and points 2 and 4 are settled: conflict-log 108 is merged.

## What changed at 315dfc34

**No state changed.** Lane A's per-state checks give the same answer as on 80506646: 141 pass, the same 30 fail, 10 are to do. With `docs/lane-a-day-six` merged, 171 pass and none fail. The overnight merges didn't touch the app's screens; lane A's branches are still waiting.

Four things are new:

1. **Merging lane A's fixes will break three end-to-end flows that merged tonight.** Offline, they tap a button and expect an error. After the fix the button is disabled, as the owner decided (conflict-log 108 O1, F-D7), so no error comes. The flows must change in the same merge:

   | Flow | The tap | It expects |
   |---|---|---|
   | `e2e/flows/screen-states/04-insights.yaml` | `category-map-save` | `category-map-error` |
   | `e2e/flows/screen-states/05-you.yaml` | `profile-save` | `profile-error` |
   | `e2e/flows/screen-states/05-you.yaml` | `delete-otp-send-code` | `delete-otp-error` |
   | `e2e/flows/screen-states/08-offline-forms.yaml` | `goal-save` | "You're offline. Connect to the internet to save your goal." |
   | `e2e/flows/screen-states/08-offline-forms.yaml` | `bill-save` | "You're offline. Connect to the internet to save this bill." |

   These flows run on Android only, so an iOS nightly won't show it.
2. **Five of the gaps in group A are now an owner decision**, not only this doc's reading: P-GoalEdit, P-BillEdit, P-CategoryMap, P-ProfileEdit and P-Delete (conflict-log 108, on `docs/owner-decisions-o1-o5`, not merged yet).
3. **One line of copy changes everywhere.** Every offline line will read "You're offline. Showing what was saved." (108 O3). The app still says "what we had saved", and the new flows check those words, so app and flows change together. No branch does this yet.
4. **Lane A's branch no longer merges cleanly.** `docs/lane-a-day-six` conflicts with batch-9 in `docs/engineering/testing.md`, `docs/product/screens.md` and `docs/qa/README.md`: a few rows to keep from both sides. `proposal/lane-a-day-six-paging` also conflicts on two import lines in `apps/api/src/modules/goals/service.ts`.

**P-OTP has a gap its row doesn't list.** The doc's States column has no WhatsApp state, but the fallback it depends on doesn't work: the app offers WhatsApp after 3 sends, and the api allows 3 in 10 minutes, so the tap is refused. See the [PRD trace](prd-trace.md), B-US2.

## Gaps, by size

### A. 16 states: the screen says it needs internet only after the press

The doc says the action is disabled, with its reason, while the phone is offline. On batch-9 the button can be pressed, and the screen says so only when the request fails.

P-OTP (O), P-Consent (O), P-Name (O), P-Setup (salary edit), P-StmtReview (O), P-BillEdit (new), P-BillEdit (edit), P-GoalEdit (new), P-GoalEdit (edit), P-GoalEdit (suggested), P-Deposit (taking money out is blocked), P-CategoryMap (O), P-ProfileEdit (O), P-PhoneChange (O), P-Export (O), P-Delete (O).

### B. 6 states: the connection drops while the screen is open

Opened offline with a saved copy, these screens do what the doc says, and batch-9 tests that for five of them (not P-Privacy). If the connection drops while they are open, they don't notice until a request fails.

P-AddSheet (O), P-Entry (O), P-GoalDetail (O), P-FreezeSheet (O), P-Reminders (O), P-Privacy (O).

### C. 4 states: saved content isn't shown offline

P-Plan (O), P-Home (O), P-EntryList (the cycle before (offline-sync §1)), P-CoinHistory (O). For Home, it is the level card that goes; the rest stays.

### D. 4 states: a failed load isn't reported

The screen stays on its loading skeleton or shows nothing, with no message.

P-StmtReview (its reads fail), P-BillEdit (the bill did not load), P-GoalEdit (the goal did not load), P-Deposit (the goal did not load).

### E. 3 screens aren't built

P-RootWarning needs device attestation (conflict-log 107, C12). P-Plus and P-PlusActive are off in V1 (conflict-log 107, E15). screens.md already says so for all three.

### F. 31 states are built with no test of their own on batch-9

They pass lane A's check, so this gap also closes when that branch merges. No other test was found for them by name; a wider test may still pass through one.

P-OTP (expired, locked); P-Quiz4 (Er); P-Quiz5 (Er); P-Reveal (L); P-Level (P); P-Home (L, outdated balance, negative balance); P-FirstSpend (O); P-Spends (E); P-VoiceText (O); P-EntryList (this cycle); P-CyclePicker (E); P-StmtUpload (L, rate limited); P-GoalEdit (limit reached); P-Insights (L, O, building-baseline state); P-Bucket (E); P-DayMap (E, O); P-PhoneChange (the same number); P-Export (L, expired); P-Delete (Er); P-Help (O); P-FAQ (O); P-Legal (O); P-Licences (O).

### G. The legend's own promises are only partly checked

- **Er, "input kept".** Lane A's checks look for the message, and most don't check that what was typed is still there. The tests that do include P-Reveal, P-GoalEdit, P-BillEdit, P-Balance, P-Setup and P-Deposit.
- **Er, "retry".** On batch-9 P-Bucket and P-CategoryMap say that they couldn't load, with no Try again. Lane A reports the same after its fixes.
- **D, dark theme.** The doc lists it once for every screen, so it has no rows here. The contrast tests cover it, not this trace.

## Where the doc may be wrong

- **Error and offline states the doc leaves out.** P-Level, P-MoneyType, P-Grade, P-CyclePicker, P-Insights and P-DayMap read from the server and have an error message on batch-9 (`errors-announced.test.tsx`, "a screen that did not load"), but their rows list no Er. Recommendation: add it to those rows.
- **P-KeepAccount.** `docs/m21-keep-account-proposed` adds this row to screens.md. Lane A's `screens-tested` sweep and its list check fail once both are merged, until the screen has its checks. Whoever merges the second one needs to know.

## Waiting for the owner

These have no check because the doc asks for something that can't happen, or that isn't decided. Lane A has asked about each (A1 to A5 in its day-five status); its recommendations stand.

| Screen | State | Why |
|---|---|---|
| P-Splash | L | the native splash can’t be seen in Jest: a device check (qa checklist §3) |
| P-Splash | Er: no cache | the doc says retry; the app opens (system-gate.test.tsx "first launch offline") |
| P-OTP | L (verifying) | nothing shows while a code is checked, and the docs give no words or component for it |
| P-Quiz3 | Er | every answer is a choice, so nothing can be entered wrong |
| P-HowCalc | P | PRD §4.5 has nothing that changes on a provisional result; DIS-5 is on P-Reveal under it |
| P-VoiceText | L (listening, parsing) | listening isn’t built (the mic is hidden until Q15), and parsing is instant |
| P-VoiceText | Er: the mic | not built: the mic is hidden until Q15 |
| P-StmtPattern | L | the pattern arrives with the upload’s answer, so there is nothing to load |
| P-Help | L (FAQ list) | the questions are part of the app, so nothing loads |
| P-FAQ | L | the questions are part of the app, so nothing loads |

## Not traced here

- **Admin console (A-01 to A-11):** traced state by state in [admin.md](admin.md), section 1.
- **Web pages (W-01 to W-03):** they belong to the website, and this repo has no code for them. The app and api only link to them.

## Every state

**Test on batch-9** is a test already merged, by its name; `%s` stands for the screen or route it is run with. Several prove part of the state only: a skeleton test shows that one appears and goes, not what it looks like. **Lane A's check** is that state's result on batch-9's code. Gap letters are the sections above.


### Section 1: Shell and system (WS3)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Splash | L | [launch.ts](../../../apps/mobile/src/features/home/launch.ts) | none | to do | Question |
|  | Er: uses the cached config |  | [config.test.tsx](../../../apps/mobile/src/core/config/config.test.tsx): keeps the last good config when the fetch fails | passes | Built and tested |
|  | Er: no cache |  | [system-gate.test.tsx](../../../apps/mobile/src/core/shell/system-gate.test.tsx): lets the app open with no config yet (first launch offline) | to do | Question |
| P-SystemGate | Er | [SystemGate.tsx](../../../apps/mobile/src/core/shell/SystemGate.tsx) | [system-gate.test.tsx](../../../apps/mobile/src/core/shell/system-gate.test.tsx): paused: reassures and retries | passes | Built and tested |
| P-RootWarning | all | none | none | none | **Not built** |

### Section 2: Intro and account

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Intro | none listed | [IntroScreen.tsx](../../../apps/mobile/src/features/intro/IntroScreen.tsx) | not needed | not needed | Nothing to trace |
| P-Welcome | Banner variants: logged out on another phone | [WelcomeScreen.tsx](../../../apps/mobile/src/features/intro/WelcomeScreen.tsx) | [welcome-banners.test.tsx](../../../apps/mobile/src/features/intro/welcome-banners.test.tsx): after another phone signs in, says so | passes | Built and tested |
|  | account deleted |  | [welcome-banners.test.tsx](../../../apps/mobile/src/features/intro/welcome-banners.test.tsx): focuses the deleted banner | passes | Built and tested |
|  | session expired |  | [welcome-banners.test.tsx](../../../apps/mobile/src/features/intro/welcome-banners.test.tsx): after the session ends for any other server reason, says you have been logged out | passes | Built and tested |
| P-Phone | Er: invalid number | [phone.tsx](../../../apps/mobile/src/app/%28auth%29/phone.tsx) | [sign-in.test.tsx](../../../apps/mobile/src/core/auth/sign-in.test.tsx): an invalid number shows how to fix it and sends nothing | passes | Built and tested |
|  | Er: rate limited |  | [error-shown.test.tsx](../../../apps/mobile/src/core/auth/error-shown.test.tsx): P-Phone: a refused send | passes | Built and tested |
|  | O (blocked: needs internet) |  | [phone-copy.test.tsx](../../../apps/mobile/src/core/auth/phone-copy.test.tsx): offline: says it needs internet under the number and the button waits (PRD §5.2) | passes | Built and tested |
| P-OTP | L (verifying) | [otp.tsx](../../../apps/mobile/src/app/%28auth%29/otp.tsx) | none | to do | Question |
|  | Er: wrong |  | [sign-in.test.tsx](../../../apps/mobile/src/core/auth/sign-in.test.tsx): a wrong code shows the server's kind message | passes | Built and tested |
|  | Er: expired |  | none | passes | Built; test not merged |
|  | Er: locked |  | none | passes | Built; test not merged |
|  | O |  | none | fails | **Gap A** |
| P-Consent | Er | [consents.tsx](../../../apps/mobile/src/app/%28auth%29/consents.tsx) | [error-shown.test.tsx](../../../apps/mobile/src/core/auth/error-shown.test.tsx): P-Consent: the account could not be made | passes | Built and tested |
|  | O |  | none | fails | **Gap A** |
| P-Name | Er (validation) | [profile.tsx](../../../apps/mobile/src/app/%28auth%29/profile.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Name: the name | passes | Built and tested |
|  | O |  | none | fails | **Gap A** |

### Section 3: Assessment (WS7)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Quiz1 | Er (validation) | [QuizScreen.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Quiz1: the age | passes | Built and tested |
|  | P (not sure chosen) |  | [QuizScreen.test.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.test.tsx): "Not sure" counts as an answer and is stored as unknown, never ₹0 | passes | Built and tested |
| P-Quiz2 | Er | [QuizScreen.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Quiz2: an amount | passes | Built and tested |
| P-Quiz3 | Er | [QuizScreen.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.tsx) | none | to do | Question |
| P-Quiz4 | Er | [QuizScreen.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.tsx) | none | passes | Built; test not merged |
| P-Quiz5 | Er | [QuizScreen.tsx](../../../apps/mobile/src/features/quiz/QuizScreen.tsx) | none | passes | Built; test not merged |
| P-Reveal | L (staged checks ≤ 2 s) | [RevealScreen.tsx](../../../apps/mobile/src/features/reveal/RevealScreen.tsx) | none | passes | Built; test not merged |
|  | P |  | [reveal.test.tsx](../../../apps/mobile/src/features/reveal/reveal.test.tsx): "Not sure" emergency fund: provisional chip, DIS-5 and a confirm step (PRD §4.13 AC3) | passes | Built and tested |
|  | Er (engine failure → retry) |  | [engine-error.test.tsx](../../../apps/mobile/src/features/reveal/engine-error.test.tsx): shows the PRD engine-error copy with Try again, and keeps the answers | passes | Built and tested |
| P-HowCalc | P | [HowCalcSheet.tsx](../../../apps/mobile/src/features/reveal/ui/HowCalcSheet.tsx), [HowCalcFromSaved.tsx](../../../apps/mobile/src/features/bridge/HowCalcFromSaved.tsx) | none | to do | Question |
| P-Plan | L | [PlanScreen.tsx](../../../apps/mobile/src/features/bridge/PlanScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | P |  | [plan.test.tsx](../../../apps/mobile/src/features/bridge/plan.test.tsx): a provisional plan: the chip opens P-PlanInputs at the unknown answer (J3 step 5) | passes | Built and tested |
|  | E (no quiz → "Find your money level") |  | [plan.test.tsx](../../../apps/mobile/src/features/bridge/plan.test.tsx): skip path: Find your money level to see your plan | passes | Built and tested |
|  | O (cached) |  | none | fails | **Gap C** |
| P-PlanInputs | L | [PlanInputsScreen.tsx](../../../apps/mobile/src/features/bridge/PlanInputsScreen.tsx), [PlanStepScreen.tsx](../../../apps/mobile/src/features/bridge/PlanStepScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | Er |  | [error-shown.test.tsx](../../../apps/mobile/src/features/bridge/error-shown.test.tsx): loading the saved answers fails | passes | Built and tested |
|  | O (blocked: saving needs internet) |  | [plan-inputs.test.tsx](../../../apps/mobile/src/features/bridge/plan-inputs.test.tsx): offline: Save is disabled with "Needs internet" up front (PRD §3.2; conflict-log 107 L2) | passes | Built and tested |
| P-Level | L | [LevelScreen.tsx](../../../apps/mobile/src/features/bridge/LevelScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | P |  | none | passes | Built; test not merged |
|  | E (no quiz state) |  | [level.test.tsx](../../../apps/mobile/src/features/bridge/level.test.tsx): skip path: the no-quiz bridge, its obstacle and Find my money level | passes | Built and tested |
| P-LevelUp | none listed | [LevelUpScreen.tsx](../../../apps/mobile/src/features/bridge/LevelUpScreen.tsx) | not needed | not needed | Nothing to trace |

### Section 4: Home and onboarding hand-off (WS7)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Home | L (skeleton) | [HomeScreen.tsx](../../../apps/mobile/src/features/home/HomeScreen.tsx) | none | passes | Built; test not merged |
|  | E (tracker not set up → setup card) |  | [home.test.tsx](../../../apps/mobile/src/features/home/home.test.tsx): skip path, not set up: Set up and Find your money level cards, no insight | passes | Built and tested |
|  | O |  | [batch-9-screens-a11y.test.tsx](../../../apps/mobile/src/features/batch-9-screens-a11y.test.tsx): %s opened offline | fails | **Gap C** |
|  | P (level card chip) |  | [level-card.test.tsx](../../../apps/mobile/src/features/home/level-card.test.tsx): shows the Provisional chip with the identity, and DIS-5 under the card | passes | Built and tested |
|  | outdated balance |  | none | passes | Built; test not merged |
|  | negative balance |  | none | passes | Built; test not merged |
|  | no quiz (empty rings + "Find your money level") |  | [home.test.tsx](../../../apps/mobile/src/features/home/home.test.tsx): skip path: the no-quiz bridge with the "no clear monthly plan" obstacle, no identity | passes | Built and tested |
| P-Setup | Er: set up | [SetupScreen.tsx](../../../apps/mobile/src/features/home/SetupScreen.tsx), [SalaryEditScreen.tsx](../../../apps/mobile/src/features/home/SalaryEditScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Setup: the balance | passes | Built and tested |
|  | Er: salary edit |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Setup, edit: the salary | passes | Built and tested |
|  | O: set up |  | [online-only.test.tsx](../../../apps/mobile/src/features/spends/online-only.test.tsx): %s offline: the action is disabled with "Needs internet" | passes | Built and tested |
|  | O: salary edit |  | none | fails | **Gap A** |
| P-FirstSpend | O (works offline) | [HomeScreen.tsx](../../../apps/mobile/src/features/home/HomeScreen.tsx) | none | passes | Built; test not merged |
| P-NotifPrime | none listed | [RemindersSheet.tsx](../../../apps/mobile/src/features/home/ui/RemindersSheet.tsx) | not needed | not needed | Nothing to trace |
| P-AnalyticsCard | O (needs internet; retried next open) | [AnalyticsSheet.tsx](../../../apps/mobile/src/features/home/ui/AnalyticsSheet.tsx) | [home.test.tsx](../../../apps/mobile/src/features/home/home.test.tsx): offline on Allow: says so, and the card stays due for the next open | passes | Built and tested |

### Section 5: Spends (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Spends | L | [SpendsScreen.tsx](../../../apps/mobile/src/features/spends/SpendsScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (no spends yet) |  | none | passes | Built; test not merged |
|  | O |  | [spends.test.tsx](../../../apps/mobile/src/features/spends/spends.test.tsx): offline with a saved copy: shows it with the offline note; online-only rows say Needs internet | passes | Built and tested |
|  | outdated |  | [spends.test.tsx](../../../apps/mobile/src/features/spends/spends.test.tsx): shows the outdated card (I07) instead of ₹ a day | passes | Built and tested |
|  | day-1 variant |  | [spends.test.tsx](../../../apps/mobile/src/features/spends/spends.test.tsx): day 1 of the tracker: Salary · Next salary · Spent (PRD §6.2 money card variants) | passes | Built and tested |
|  | not set up (→ P-Setup) |  | [new-screens-a11y.test.tsx](../../../apps/mobile/src/features/new-screens-a11y.test.tsx): the Set up card | passes | Built and tested |
| P-AddSheet | O (statement and balance rows disabled with "Needs internet"; spend, income, goal deposit and "No spend today" work offline, conflict-log 103) | [add.tsx](../../../apps/mobile/src/app/add.tsx), [AddSheet.tsx](../../../apps/mobile/src/features/spends/ui/AddSheet.tsx) | [spends.test.tsx](../../../apps/mobile/src/features/spends/spends.test.tsx): offline with a saved copy: shows it with the offline note; online-only rows say Needs internet | fails | **Gap B** |
| P-Entry | Er (validation) | [EntryScreen.tsx](../../../apps/mobile/src/features/spends/EntryScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Entry: the amount | passes | Built and tested |
|  | O (saves to outbox, "Waiting to sync") |  | [spends.test.tsx](../../../apps/mobile/src/features/spends/spends.test.tsx): saves offline: toast, light haptic, "Waiting to sync", and ₹ a day updates at once | fails | **Gap B** |
| P-VoiceText | L (listening, parsing) | [VoiceTextScreen.tsx](../../../apps/mobile/src/features/voice/VoiceTextScreen.tsx) | none | to do | Question |
|  | Er: couldn’t read |  | [voice.test.tsx](../../../apps/mobile/src/features/voice/voice.test.tsx): nothing understood says how to write it | passes | Built and tested |
|  | Er: the mic |  | [voice.test.tsx](../../../apps/mobile/src/features/voice/voice.test.tsx): has no microphone yet (Q15) | to do | Question |
|  | O (works offline) |  | none | passes | Built; test not merged |
| P-Balance | Er | [BalanceScreen.tsx](../../../apps/mobile/src/features/spends/BalanceScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-Balance: the amount | passes | Built and tested |
|  | O (blocked: balance updates need internet, offline-sync §1) |  | [online-only.test.tsx](../../../apps/mobile/src/features/spends/online-only.test.tsx): %s offline: the action is disabled with "Needs internet" | passes | Built and tested |
| P-EntryList | L | [EntryListScreen.tsx](../../../apps/mobile/src/features/spends/EntryListScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (no entries for the filter) |  | [batch-9-screens-a11y.test.tsx](../../../apps/mobile/src/features/batch-9-screens-a11y.test.tsx): nothing under a filter: said, without moving focus (4.1.3) | passes | Built and tested |
|  | O: this cycle |  | none | passes | Built; test not merged |
|  | O: the cycle before (offline-sync §1) |  | [lists.test.tsx](../../../apps/mobile/src/features/spends/lists.test.tsx): a closed cycle offline says it needs internet, with Try again | fails | **Gap C** |
| P-CyclePicker | L | [CyclesScreen.tsx](../../../apps/mobile/src/features/spends/CyclesScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (first cycle) |  | none | passes | Built; test not merged |
| P-StmtUpload | L (reading, ≤ 30 s target) | [StmtUploadScreen.tsx](../../../apps/mobile/src/features/statements/StmtUploadScreen.tsx) | none | passes | Built; test not merged |
|  | Er: wrong password |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): no by-hand link for a wrong password, which is also a 422: retyping fixes it | passes | Built and tested |
|  | Er: too short |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): shows the parser’s message as given, and keeps the user on the upload screen | passes | Built and tested |
|  | Er: unreadable |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): a statement we couldn’t read offers "Add your spends by hand" (PRD §6.19) | passes | Built and tested |
|  | Er: rate limited |  | none | passes | Built; test not merged |
|  | Er: not PDF |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): refuses a file that isn’t a PDF or is over 10 MB before uploading | passes | Built and tested |
|  | Er: too large |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): no by-hand link for a file refused before reading (413) | passes | Built and tested |
|  | O (blocked) |  | [online-only.test.tsx](../../../apps/mobile/src/features/spends/online-only.test.tsx): %s offline: the action is disabled with "Needs internet" | passes | Built and tested |
| P-StmtPattern | L | [StmtPatternScreen.tsx](../../../apps/mobile/src/features/statements/StmtPatternScreen.tsx) | none | to do | Question |
|  | Er |  | [statements.test.tsx](../../../apps/mobile/src/features/statements/statements.test.tsx): asks for a new upload when the findings are no longer on the phone | passes | Built and tested |
| P-StmtReview | Er: its reads fail | [StmtReviewScreen.tsx](../../../apps/mobile/src/features/statements/StmtReviewScreen.tsx) | none | fails | **Gap D** |
|  | Er: Apply fails |  | [error-shown.test.tsx](../../../apps/mobile/src/features/statements/error-shown.test.tsx): P-StmtReview: Apply fails | passes | Built and tested |
|  | O (blocked) |  | none | fails | **Gap A** |
| P-Bills | L | [BillsScreen.tsx](../../../apps/mobile/src/features/bills/BillsScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (no bills) |  | [bills.test.tsx](../../../apps/mobile/src/features/bills/bills.test.tsx): empty: says what will appear, with one action | passes | Built and tested |
|  | quiz EMIs line (quiz EMIs above ₹0 and no EMI bill; above the list or the empty state) |  | [bills.test.tsx](../../../apps/mobile/src/features/bills/bills.test.tsx): the quiz says EMIs and no EMI bill exists: suggests adding them (PRD §6.16, Proposed) | passes | Built and tested |
|  | O |  | [bills.test.tsx](../../../apps/mobile/src/features/bills/bills.test.tsx): offline: the saved list, with changes disabled and Needs internet | passes | Built and tested |
| P-BillEdit | Er: the bill did not load | [BillEditScreen.tsx](../../../apps/mobile/src/features/bills/BillEditScreen.tsx) | none | fails | **Gap D** |
|  | Er: the save failed |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): a save or an action that failed | passes | Built and tested |
|  | O: new |  | none | fails | **Gap A** |
|  | O: edit |  | none | fails | **Gap A** |

### Section 6: Goals (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Goals | L | [GoalsScreen.tsx](../../../apps/mobile/src/features/goals/GoalsScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (no goals) |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): empty: says what will appear, with New goal (copy-style §9.3) | passes | Built and tested |
|  | O |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): offline: shows the saved list; New goal says Needs internet | passes | Built and tested |
|  | P (emergency-fund suggestion chip) |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): the start card shows the Provisional chip on any provisional result, with no target line too (D4) | passes | Built and tested |
|  | limit reached |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): AC2: at 5 custom goals, New goal is disabled with the limit message | passes | Built and tested |
|  | achieved group (Goal Achiever caption) |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): each finished goal in the Achieved group shows the Goal Achiever badge (PRD §7.2) | passes | Built and tested |
| P-GoalDetail | L | [GoalDetailScreen.tsx](../../../apps/mobile/src/features/goals/GoalDetailScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O |  | [deposit-queue.test.tsx](../../../apps/mobile/src/features/goals/deposit-queue.test.tsx): offline: Add money works; taking money out still needs internet | fails | **Gap B** |
|  | achieved |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): achieved: the badge, "You did it" and Start a new goal | passes | Built and tested |
| P-GoalEdit | Er: the goal did not load | [GoalEditScreen.tsx](../../../apps/mobile/src/features/goals/GoalEditScreen.tsx) | none | fails | **Gap D** |
|  | Er: the save failed |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): a save or an action that failed | passes | Built and tested |
|  | O: new |  | none | fails | **Gap A** |
|  | O: edit |  | none | fails | **Gap A** |
|  | O: suggested |  | none | fails | **Gap A** |
|  | P (suggested emergency fund chip) |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): a suggestion built on a provisional result shows the Provisional chip (PRD §7.7) | passes | Built and tested |
|  | limit reached |  | none | passes | Built; test not merged |
| P-Deposit | Er: the goal did not load | [DepositScreen.tsx](../../../apps/mobile/src/features/goals/DepositScreen.tsx) | none | fails | **Gap D** |
|  | Er: the save failed |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): take money out offline: keeps the amount, says it needs internet, and retries with the same key | passes | Built and tested |
|  | O: a deposit waits |  | [goals.test.tsx](../../../apps/mobile/src/features/goals/goals.test.tsx): add money offline: saved on the phone with the key it was sent with (conflict-log 103) | passes | Built and tested |
|  | O: taking money out is blocked |  | none | fails | **Gap A** |

### Section 7: Insights, check-in and the monthly read (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Insights | L | [InsightsView.tsx](../../../apps/mobile/src/features/insights/InsightsView.tsx) | none | passes | Built; test not merged |
|  | E (too little data) |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): too little data: tiles say so and the money type is locked (AC1) | passes | Built and tested |
|  | O (cached) |  | none | passes | Built; test not merged |
|  | no-plan state (skip path) |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): skip path: actuals only, the find-your-level prompt and no Roll card | passes | Built and tested |
|  | building-baseline state |  | none | passes | Built; test not merged |
| P-Bucket | L | [BucketScreen.tsx](../../../apps/mobile/src/features/insights/BucketScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E |  | none | passes | Built; test not merged |
|  | O |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): year offline: says so | passes | Built and tested |
| P-CategoryMap | O (blocked: mapping is a profile setting, online-only) | [CategoryMapScreen.tsx](../../../apps/mobile/src/features/insights/CategoryMapScreen.tsx) | none | fails | **Gap A** |
| P-DayMap | L | [DayMapScreen.tsx](../../../apps/mobile/src/features/insights/DayMapScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E |  | none | passes | Built; test not merged |
|  | O |  | none | passes | Built; test not merged |
| P-MoneyType | L | [MoneyTypeScreen.tsx](../../../apps/mobile/src/features/insights/MoneyTypeScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | locked (not enough data) |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): locked: unlocks after 10 spends | passes | Built and tested |
|  | "so far this month" |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): how it is decided, so far this month and the last 6 months | passes | Built and tested |
| P-MoneyTypeReveal | none listed | [MoneyTypeRevealScreen.tsx](../../../apps/mobile/src/features/insights/MoneyTypeRevealScreen.tsx) | not needed | not needed | Nothing to trace |
| P-Grade | L | [GradeScreen.tsx](../../../apps/mobile/src/features/insights/GradeScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | building baseline (before the 4th salary day, conflict-log 32) |  | [insights.test.tsx](../../../apps/mobile/src/features/insights/insights.test.tsx): building your baseline before the 4th salary day (AC4) | passes | Built and tested |
| P-MonthlyRead | L | [MonthlyReadScreen.tsx](../../../apps/mobile/src/features/insights/MonthlyReadScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | short read (too little data) |  | [monthly-read.test.tsx](../../../apps/mobile/src/features/insights/monthly-read.test.tsx): a short closed read asks for a few more spends, without blame | passes | Built and tested |
|  | O (cached once loaded) |  | [monthly-read.test.tsx](../../../apps/mobile/src/features/insights/monthly-read.test.tsx): offline after it loaded once: the saved copy, and says it is saved | passes | Built and tested |
| P-Share | none listed | [ShareScreen.tsx](../../../apps/mobile/src/features/insights/ShareScreen.tsx), [IdentityShareScreen.tsx](../../../apps/mobile/src/features/reveal/IdentityShareScreen.tsx) | not needed | not needed | Nothing to trace |
| P-CheckIn | L | [CheckInScreen.tsx](../../../apps/mobile/src/features/checkin/CheckInScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O (cached once generated) |  | [checkin.test.tsx](../../../apps/mobile/src/features/checkin/checkin.test.tsx): offline: stays, says it needs internet, and Done works again after | passes | Built and tested |

### Section 8: Rewards and referrals (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Rewards | L | [RewardsScreen.tsx](../../../apps/mobile/src/features/rewards/RewardsScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O (cached; buying disabled) |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): Needs internet, as the phone goes offline | passes | Built and tested |
|  | pending values |  | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): held referral coins from the server, never added to the balance | passes | Built and tested |
| P-CoinHistory | L | [CoinHistoryScreen.tsx](../../../apps/mobile/src/features/rewards/CoinHistoryScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E |  | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): empty: explains what will show here | passes | Built and tested |
|  | O |  | none | fails | **Gap C** |
| P-Themes | L | [ThemesScreen.tsx](../../../apps/mobile/src/features/rewards/ThemesScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O (buying disabled) |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): Needs internet, as the phone goes offline | passes | Built and tested |
| P-FreezeSheet | Er: insufficient coins | [FreezeSheet.tsx](../../../apps/mobile/src/features/rewards/FreezeSheet.tsx) | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): not enough coins: says how many are needed and how many the user has | passes | Built and tested |
|  | Er: max held |  | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): 2 freezes held: blocked with the reason, before any call | passes | Built and tested |
|  | O (disabled) |  | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): offline: buying needs internet | fails | **Gap B** |
| P-StreakSheet | none listed | [StreakSheet.tsx](../../../apps/mobile/src/features/rewards/StreakSheet.tsx) | not needed | not needed | Nothing to trace |
| P-BadgeSheet | earned / locked: locked | [BadgeSheet.tsx](../../../apps/mobile/src/features/rewards/BadgeSheet.tsx) | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): locked: says Locked and how to earn it | passes | Built and tested |
|  | earned / locked: earned |  | [rewards.test.tsx](../../../apps/mobile/src/features/rewards/rewards.test.tsx): earned: name, how it was earned and the date | passes | Built and tested |
| P-Referral | L | [ReferralScreen.tsx](../../../apps/mobile/src/features/you/ReferralScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | E (no invites yet) |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): with no invites, shows the empty words; at the monthly cap, says when new ones count | passes | Built and tested |
|  | O (sharing works; status cached) |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): offline with no saved copy offers Try again | passes | Built and tested |

### Section 9: You, help, legal, tools (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-You | L | [YouScreen.tsx](../../../apps/mobile/src/features/you/YouScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O |  | [batch-9-screens-a11y.test.tsx](../../../apps/mobile/src/features/batch-9-screens-a11y.test.tsx): %s opened offline | passes | Built and tested |
| P-ProfileEdit | Er: the profile did not load | [ProfileEditScreen.tsx](../../../apps/mobile/src/features/you/ProfileEditScreen.tsx) | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): a screen that did not load | passes | Built and tested |
|  | Er: a bad email |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): P-ProfileEdit: the email | passes | Built and tested |
|  | O (blocked) |  | none | fails | **Gap A** |
| P-PhoneChange | Er: number in use | [PhoneChangeScreen.tsx](../../../apps/mobile/src/features/you/PhoneChangeScreen.tsx) | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): a number on another account is refused in the PRD’s words | passes | Built and tested |
|  | Er: the same number |  | none | passes | Built; test not merged |
|  | O (blocked) |  | none | fails | **Gap A** |
| P-Reminders | O (blocked: reminder consent changes are online-only, consents.md §8) | [RemindersScreen.tsx](../../../apps/mobile/src/features/you/RemindersScreen.tsx) | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): a switch change offline says it needs internet and stays as it was | fails | **Gap B** |
|  | OS permission off banner |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): with notifications off in phone settings, shows the banner with Open settings | passes | Built and tested |
| P-Privacy | L | [PrivacyScreen.tsx](../../../apps/mobile/src/features/you/PrivacyScreen.tsx) | [motion.test.tsx](../../../apps/mobile/src/features/motion.test.tsx): %s: what replaces the skeleton fades in over short | passes | Built and tested |
|  | O (consent changes blocked: online-only, consents.md §8) |  | none | fails | **Gap B** |
| P-Export | L | [ExportScreen.tsx](../../../apps/mobile/src/features/you/ExportScreen.tsx) | none | passes | Built; test not merged |
|  | Er |  | [errors-announced.test.tsx](../../../apps/mobile/src/features/errors-announced.test.tsx): a save or an action that failed | passes | Built and tested |
|  | O (blocked) |  | none | fails | **Gap A** |
|  | requested / ready / expired: requested |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): needs a fresh code sent to the account’s own number, then says when it’ll be ready | passes | Built and tested |
|  | requested / ready / expired: ready |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): a ready export downloads in the app | passes | Built and tested |
|  | requested / ready / expired: expired |  | none | passes | Built; test not merged |
| P-Delete | Er | [DeleteScreen.tsx](../../../apps/mobile/src/features/you/DeleteScreen.tsx) | none | passes | Built; test not merged |
|  | O (blocked) |  | none | fails | **Gap A** |
|  | unsynced-entries warning |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): warns about unsynced entries, needs a code and a final confirm, then signs out | passes | Built and tested |
| P-Help | L (FAQ list) | [HelpScreen.tsx](../../../apps/mobile/src/features/you/HelpScreen.tsx) | none | to do | Question |
|  | O (FAQ cached; contact links still work) |  | none | passes | Built; test not merged |
| P-FAQ | L | [FaqScreen.tsx](../../../apps/mobile/src/features/you/FaqScreen.tsx) | none | to do | Question |
|  | Er |  | [you.test.tsx](../../../apps/mobile/src/features/you/you.test.tsx): an unknown article says so | passes | Built and tested |
|  | O (cached) |  | none | passes | Built; test not merged |
| P-Legal | O (pages need internet) | [LegalScreen.tsx](../../../apps/mobile/src/features/you/LegalScreen.tsx) | none | passes | Built; test not merged |
| P-Licences | O | [LicencesScreen.tsx](../../../apps/mobile/src/features/you/LicencesScreen.tsx) | none | passes | Built; test not merged |
| P-EMI | none listed | [EmiScreen.tsx](../../../apps/mobile/src/features/emi/EmiScreen.tsx) | not needed | not needed | Nothing to trace |

### Section 10: Plus (not built in the app; api only: RevenueCat, conflict-log 107, E15; hidden while `plus_enabled = false`, plan C5) (WS8)

| Screen | State | Code | Test on batch-9 | Lane A's check | Result |
|---|---|---|---|---|---|
| P-Plus | all | none | none | none | **Not built** |
| P-PlusActive | all | none | none | none | **Not built** |
