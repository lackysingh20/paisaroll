# WS-7 status: Mobile onboarding → Home

_Branch `ws7/mobile-onboarding` · worktree `../paisaroll-ws7` · updated 2026-12-11_

## Milestone

**M1 Intro, quiz and reveal (offline): DONE, with concerns.** Code, tests, and device checks on an Android emulator and an iOS simulator, in light and dark. Not pushed; no PR yet (needs the owner's approval).
**M2 Save, setup and Home: in progress** (branch `ws7/save-setup-home`, 2026-12-16). Steps 6 (save the plan), 7 (P-Setup) and the first part of 8 (P-Home) are built and tested; see below. WS3's steps 13–14 are on `main`.

Not covered in M1, and planned for M3 step 13: landscape, 200% text, Reduce Motion, and TalkBack/VoiceOver passes on a device. RNTL tests already check the accessibility labels and the amounts read in words.

## Done (with evidence)

| #   | Deliverable                                                                                                                                                                                                                                                                                                                                                                                         | Where                                                                                                        | Evidence                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | **P-Intro** (3 cards, swipe or Next, Skip, shown once per install) and **P-Welcome** (Find my money level · Do it later · I already have an account). A signed-out launch goes to the intro the first time, then to Welcome, or back into an unfinished quiz at its step                                                                                                                            | `features/intro/`, `features/home/launch.ts`, `app/(flows)/intro.tsx`, `welcome.tsx`, `app/(tabs)/index.tsx` | `intro.test.tsx` (14), `app-shell.test.tsx` signed-out rows (4)                                                           |
| 2   | **Quiz P-Quiz1–5**: slider plus editable ₹ box with the numeric keypad; the track can be tapped (WCAG 2.5.7); no pre-filled amounts; "Not sure" stored as unknown, never ₹0; Next disabled with its reason shown; Back keeps answers; the draft resumes after the app is killed; under 18 blocks and clears the draft; Do it later starts the skip path                                             | `features/quiz/`                                                                                             | `QuizScreen.test.tsx` (8), `answers.test.ts` (17), `draft-store.test.ts` (5), `scales.test.ts` (4), `Slider.test.tsx` (4) |
| 3   | **Age** (orchestrator 2026-12-10 decision 2): a number box plus "Prefer not to say". 18–100 accepted; under 18 blocks; over 60 allowed and flagged as an unsupported reference; "Prefer not to say" is unknown and makes the result provisional (CL 72)                                                                                                                                             | `features/quiz/model/answers.ts`, `config.ts`                                                                | `answers.test.ts`                                                                                                         |
| 4   | **P-Reveal**: staged real checks (at most 2 s, tap to skip, no fake progress bar); identity and ladder; the personal reason; plan bars with values printed; "What you might be missing"; 3 next steps with one highlighted; milestone and ETA; one success haptic on a fresh result only (CL 66); disclaimers; the provisional chip. **P-HowCalc** bottom sheet. Start again behind a confirm sheet | `features/reveal/`                                                                                           | `reveal.test.tsx` (15), `copy.test.ts` (12)                                                                               |
| 5   | **Parity** (brief step 4): the plan §11 example gives The Grinder, ₹23,500 / ₹7,500 / ₹5,000 / ₹2,500 / ₹11,500, "about 7 months"                                                                                                                                                                                                                                                                   | engine `assess()` on the device                                                                              | `reveal.test.tsx` PARITY row; the same numbers on the Android and iOS screens below                                       |
| 6   | **No numeric score anywhere**: no screen text, label or hint has a score, rank, level number or "12/20"                                                                                                                                                                                                                                                                                             | `reveal.test.tsx`                                                                                            | Mutation checks (below)                                                                                                   |
| 7   | **Pre-sign-up step counters** (decision 5): `POST /metrics/funnel` with `{step, day}` only, fire and forget, no ID of any kind; nothing goes to PostHog                                                                                                                                                                                                                                             | `features/quiz/model/funnel.ts`                                                                              | `funnel.test.ts` (3)                                                                                                      |
| 8   | **Components** built in my feature folders, tokens only, no feature imports, so WS3 can promote them (decision 4): AmountInput, Slider, StepProgress, Disclaimer, Heading (`quiz/ui/`); BottomSheet, ConfirmSheet, ProvisionalChip (`reveal/ui/`). AmountInput takes its strings as props and imports nothing from the quiz                                                                         | see paths                                                                                                    | Covered by the screen tests above                                                                                         |
| 9   | **Slider scales** from the site's `levelquiz.js` SC table, in one config table (decision 1)                                                                                                                                                                                                                                                                                                         | `features/quiz/model/scales.ts`                                                                              | `scales.test.ts`; steps below                                                                                             |
| 10  | **App-shell test rows updated** for the real onboarding screens (owner-approved edit to WS3's file; record below)                                                                                                                                                                                                                                                                                   | `core/shell/app-shell.test.tsx`                                                                              | 14 pass                                                                                                                   |

### Slider steps (from paisaroll.com `levelquiz.js`, lines 50–58)

| Field                                                               | Range and step                                                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Salary                                                              | ₹5,000–1,00,000 in ₹1,000 · ₹1–2 lakh in ₹2,500 · ₹2–5 lakh in ₹10,000 · ₹5–10 lakh in ₹25,000 |
| Spends (home & bills, daily needs, family, loans & EMIs, lifestyle) | ₹0–50,000 in ₹500 · ₹50,000–1 lakh in ₹1,000 · ₹1–3 lakh in ₹5,000                             |
| Additional income                                                   | ₹0–50,000 in ₹500 · ₹50,000–2 lakh in ₹2,500                                                   |
| Insurance premium                                                   | ₹0–10,000 in ₹100 · ₹10,000–30,000 in ₹500                                                     |
| Emergency fund                                                      | ₹0–1 lakh in ₹1,000 · ₹1–10 lakh in ₹10,000 · ₹10–50 lakh in ₹50,000                           |
| Investments                                                         | ₹0–25,000 in ₹250 · ₹25,000–1 lakh in ₹1,000 · ₹1–3 lakh in ₹5,000                             |

The site's age slider (18–60 in steps of 1) isn't used; age is a number box (CL 72). The slider offers only these values. The typed box accepts any whole rupee up to ₹10,00,000 a month, or ₹10 crore for the emergency fund (both PROPOSED).

### Mutation checks (each planted bug made tests fail, then was removed)

Always showing the intro (2 fail) · `markIntroSeen` doing nothing (3 fail) · under 18 not clearing the draft · resuming on every focus · the haptic firing on a reopened result · unknown saved as ₹0 · a broken Skip · "12/20" in the reveal · the word "score" in the reveal · the slider bug found on the device.

### Commands run after the last change (2026-12-11)

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --force
@paisaroll/mobile:test: Test Suites: 24 passed, 24 total
@paisaroll/mobile:test: Tests:       149 passed, 149 total
 Tasks:    3 successful, 3 total
  (0 console.error; console.warn only for expo's devtools socket and the (flows) anchor, see Requests)
$ npx jest --json src/features src/core/shell   →  96 passed, 96 total, 10 suites
$ npx prettier --check apps/mobile/src/features apps/mobile/src/app apps/mobile/src/core/shell/app-shell.test.tsx
All matched files use Prettier code style!
$ git log main..HEAD --format=%B | grep -ciE 'claude|co-authored|generated'   →  0
```

Under heavy load (emulator and Metro running), Jest's default worker count made some suites hit the 5 s timeout; `--maxWorkers=2` fixed it. With the devices stopped, the plain command above passes.

### Screenshots: Android emulator (API 36, Pixel 7)

| Light                                                                                        | Dark                                                                                        |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Intro](../../../apps/mobile/screenshots/ws7-m1/android-light-intro1.png)                   | ![Intro](../../../apps/mobile/screenshots/ws7-m1/android-dark-intro1.png)                   |
| ![Quiz 1](../../../apps/mobile/screenshots/ws7-m1/android-light-quiz1-filled.png)            | ![Welcome](../../../apps/mobile/screenshots/ws7-m1/android-dark-welcome.png)                |
| ![Quiz 2](../../../apps/mobile/screenshots/ws7-m1/android-light-quiz2-filled.png)            | ![Reveal top](../../../apps/mobile/screenshots/ws7-m1/android-dark-reveal-top.png)          |
| ![Quiz 3](../../../apps/mobile/screenshots/ws7-m1/android-light-quiz3-filled.png)            | ![Reveal middle](../../../apps/mobile/screenshots/ws7-m1/android-dark-reveal-mid.png)       |
| ![Quiz 4](../../../apps/mobile/screenshots/ws7-m1/android-light-quiz4-filled.png)            | ![How we calculated this](../../../apps/mobile/screenshots/ws7-m1/android-dark-howcalc.png) |
| ![Quiz 5](../../../apps/mobile/screenshots/ws7-m1/android-light-quiz5-filled.png)            | ![Start again](../../../apps/mobile/screenshots/ws7-m1/android-dark-start-again.png)        |
| ![Intro last card](../../../apps/mobile/screenshots/ws7-m1/android-light-intro3.png)         |                                                                                             |
| ![Reveal checks](../../../apps/mobile/screenshots/ws7-m1/android-light-reveal-checks.png)    |                                                                                             |
| ![Reveal top](../../../apps/mobile/screenshots/ws7-m1/android-light-reveal-top.png)          |                                                                                             |
| ![Reveal middle](../../../apps/mobile/screenshots/ws7-m1/android-light-reveal-mid.png)       |                                                                                             |
| ![Reveal bottom](../../../apps/mobile/screenshots/ws7-m1/android-light-reveal-bottom.png)    |                                                                                             |
| ![How we calculated this](../../../apps/mobile/screenshots/ws7-m1/android-light-howcalc.png) |                                                                                             |
| ![Start again](../../../apps/mobile/screenshots/ws7-m1/android-light-start-again.png)        |                                                                                             |

### Screenshots: iOS simulator (iPhone 18 Pro)

| Light                                                                                  | Dark                                                                                                      |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Quiz 2 summary](../../../apps/mobile/screenshots/ws7-m1/ios-light-quiz2-summary.png) | ![Reveal top](../../../apps/mobile/screenshots/ws7-m1/ios-dark-reveal-top.png)                            |
| ![Quiz 3](../../../apps/mobile/screenshots/ws7-m1/ios-light-quiz3.png)                 | ![Reveal bottom](../../../apps/mobile/screenshots/ws7-m1/ios-dark-reveal-bottom.png)                      |
| ![Reveal top](../../../apps/mobile/screenshots/ws7-m1/ios-light-reveal-top.png)        | ![How we calculated this](../../../apps/mobile/screenshots/ws7-m1/ios-dark-howcalc.png)                   |
|                                                                                        | ![Start again](../../../apps/mobile/screenshots/ws7-m1/ios-dark-start-again.png)                          |
|                                                                                        | ![Quiz 1 after Start again](../../../apps/mobile/screenshots/ws7-m1/ios-dark-quiz1-after-start-again.png) |
|                                                                                        | ![Intro last card](../../../apps/mobile/screenshots/ws7-m1/ios-dark-intro3.png)                           |

The iOS run went through the whole parity flow by hand: the intro, all 5 steps, the step 2 summary ("₹28,500 of ₹50,000 spent · ₹21,500 left"), the reveal, HowCalc, Start again, and Close back to the intro. The app follows a live switch between light and dark.

Found and fixed on the device: the HowCalc scrim was light in dark mode (it now uses `bg` in dark and `ink` in light).

## M2 part 1: save the plan, P-Setup, P-Home (2026-12-16)

| #   | Deliverable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Where                                                                                          | Evidence                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 6   | **Save my plan:** on the first Home visit after sign-in, the finished quiz draft goes to `PUT /profile/financial` (`source: quiz`) once and the draft is cleared. A number that already has answers gets the ConfirmSheet "Use these new answers for your plan?" (J1 branch, Proposed); **Keep my saved plan** drops the draft. Offline: the draft stays and Home says so. After a save, P-Setup opens if the tracker isn't set up                                                                                                                                                                                                                                        | `features/home/model/save-plan.ts`, `HomeScreen.tsx`                                           | `home-model.test.ts` (5), `home.test.tsx` (4)   |
| 7   | **P-Setup** (create mode): salary only when the quiz has none (₹1,000–₹10,00,000); salary date "1st of every month · Default", Change opens 1–31 (31 = "Last day of every month"); "Money in your bank today" (₹0–₹50,00,000) with the helper; the info card; the statement link; **Next: set a goal** → `PUT /tracker/profile` → the suggested emergency-fund goal, or Home on the skip path. Offline keeps the numbers                                                                                                                                                                                                                                                  | `features/home/SetupScreen.tsx`, `app/setup.tsx`                                               | `home.test.tsx` (3), `home-model.test.ts` (2)   |
| 8a  | **P-Home, part 1:** greeting by IST time with the first name (PRD §5.7 rule 6); coins; streak ("Start a streak" at 0); WS8's MoneyCard, or "Track your salary and save for a goal" + **Set up**; WS8's add bar and add sheet; the skip path's **Find your money level** card; today's insight (`GET /insights/today`)                                                                                                                                                                                                                                                                                                                                                     | `features/home/HomeScreen.tsx`, `model/insight.ts`, `app/(tabs)/index.tsx`                     | `home.test.tsx` (2), `home-model.test.ts` (2)   |
| 8b  | **Home bridge card** (PRD §6.2 row 7): `<BridgeScene>` placeholder (flat token planks until the Rive art; built planks per stage from components.md §20, next plank outlined), "You are {identity}", the obstacle line and "Next: …" from the reveal's copy, from `GET /assessment`. The skip path (`quiz_not_taken`) shows the no-quiz bridge with "Spends money without a clear monthly plan." No card while the assessment can't load. One image element with a words-only label; no plank count, score or "of 20" in any text or label                                                                                                                                | `features/bridge/BridgeScene.tsx`, `features/home/model/bridge.ts`, `HomeScreen.tsx`           | `home.test.tsx` (3)                             |
| 10  | **P-FirstSpend** (PRD §6.4): after setup, a card above the add bar, "Try it" with **Aaj 240 ka lunch**, which opens P-VoiceText filled in and ready to edit; **Skip** dismisses it for good. The first spend saved while it's due (from the example, the add bar or the add sheet; offline too, as it watches the phone's entries) shows the toast "Day 1 of your streak" in place of "Saved 1 spend", counts `first_spend_guided`, and makes P-NotifPrime due. Spends already on the phone when it came up (e.g. from a statement) don't count                                                                                                                           | `HomeScreen.tsx` (`useFirstSpend`), `strings/en.ts`                                            | `home.test.tsx` (4)                             |
| 11  | **P-NotifPrime** (PRD §6.5; consents.md §4.2 text word for word): due after the first spend, shown on Home's next visit. **Turn on reminders** → `PUT /consents/reminders` (granted, notice version from `/config`) → Android channel → OS dialog; events `notification_permission_prompted` (`first_spend`) and `_result`. The OS dialog never appears before the consent is saved or at launch. Offline or not saved → a toast, no OS dialog, and it stays due. **Not now** → no consent, no OS dialog; `offerRemindersAgain()` offers it once more (for the first weekly check-in), then never                                                                         | `model/reminders.ts`, `model/prompts.ts`, `ui/RemindersSheet.tsx`, `HomeScreen.tsx`            | `home.test.tsx` (3)                             |
| 12  | **One-time moments per account** (PRD §14.1 rule 5; contract `/me/moments`): the analytics card and the reminders pre-prompt (and its re-offer, `reminders_prompt_retry`) are skipped when `GET /me/moments` says the account already saw them, and recorded with `PUT /me/moments/{moment}` once answered, so a new phone doesn't repeat them. The phone's own flags still decide when they're due, and hold the answer when the PUT can't be sent                                                                                                                                                                                                                       | `HomeScreen.tsx`, `model/prompts.ts`                                                           | `home.test.tsx` (1 new, 3 extended)             |
| 13  | **Contextual card slot** (PRD §6.2 row 8; journeys §4, Proposed order): one card, highest first: monthly read ready (`GET /insights/monthly-reads`, newest, until opened on this phone or 7 days) → **Open**; weekly check-in ready (`GET /checkins/current`, until completed) → **Start**; fresh start after a streak reset (until today's first entry; never a broken-streak line); level changed down (I08, the reason from the reveal's copy, once per assessment); freeze intro at a 7-day streak (I04, once per account via the `freeze_intro` moment). Nothing due → today's insight                                                                               | `model/context-card.ts`, `HomeScreen.tsx`                                                      | `context-card.test.ts` (6), `home.test.tsx` (5) |
| 14  | **P-Setup edit mode** (`/you/salary`; PRD §6.3 last row): salary and salary date only (balance stays in P-Balance). The date shown is the one waiting for the next cycle if any; a changed date says "Your new salary date starts from your next salary day."; a salary change asks first with the ConfirmSheet "Your level updates now. Your plan changes from your next salary day." (Keep / Change). `PUT /tracker/profile` sends `salaryPaise` only when it changed. A known salary can't be cleared; offline keeps the numbers                                                                                                                                       | `SalaryEditScreen.tsx`, `app/you/salary.tsx`, `model/setup.ts`                                 | `home-model.test.ts` (1), `home.test.tsx` (3)   |
| 8c  | **What changed (I06)**: one line under the chips on a return visit, e.g. "Since yesterday: 6-day streak · +20 coins"; spends that were syncing at the last visit and are now synced count as "N spends synced". Nothing changed or first visit → no line. Only good news is named: spent coins and a reset streak are left out. The visit is saved when Home leaves the screen or the app goes to the background                                                                                                                                                                                                                                                          | `features/home/model/what-changed.ts`, `HomeScreen.tsx`                                        | `what-changed.test.ts` (6), `home.test.tsx` (3) |
| 9   | **P-AnalyticsCard** (PRD §5.6; consents.md §4.3 text word for word): a setup save makes it due; it opens on the next Home visit (after the goal on the quiz path, matching J1 step 18). **Allow** → `PUT /consents/analytics` (granted, notice version from `/config`) through WS3's `setAnalyticsAllowed`, which starts PostHog; **Not now** records nothing and it never returns; Allow and Not now look the same (consents.md §1 rule 4; tested, as are Turn on / Not now on P-NotifPrime); offline on Allow → "You're offline. We'll ask again next time you open the app." and it stays due. Never shown on top of the replace-plan sheet. Already allowed → skipped | `features/home/ui/AnalyticsSheet.tsx`, `model/prompts.ts`, `HomeScreen.tsx`, `SetupScreen.tsx` | `home.test.tsx` (3)                             |

Mutation checks: the draft not cleared after a save (2 fail); a status-0 error not read as offline (3 fail); the bridge label leaking "8 of 20" (1 fails); the visit not saved on leaving Home (1 fails); a streak drop named as a change (1 fails); setup not making the analytics card due (1 fails); spends already on the phone counted as the first (1 fails); the OS dialog without the consent (2 fail); a moment seen on another phone ignored (1 fails); a level-up shown as a level-down (1 fails); a salary change saved without asking (1 fails).

**Not built yet (M2 part 2):** the tap from the bridge card to P-Level (M3), the contextual card slot, the CoinPill's "+N pending" (needs the coin ledger and earn predicates on the phone; not loaded on Home today), the P-You row that opens `/you/salary` (WS8's screen). Device checks (Android emulator and iOS simulator, light and dark) can't run in this cloud session: owner item.

**PROPOSED (what changed):** the phone keeps the last visit in a plain device store (account id, IST day, coin balance, streak, ids of entries still syncing; no amounts or names); the lead-ins "Since yesterday" / "Since your last visit" and "+N coins".

**Dependency:** `expo-notifications` ~58.1.11, the SDK 58 version from `expo/bundledNativeModules.json` (installed with `EXPO_OFFLINE=1 npx expo install`, because api.expo.dev is blocked here). It is named in master plan §6 (Push), so no ADR. No config-plugin entry added to `app.json` (WS3's file); the push token isn't fetched yet (`core/push/push-token.ts` stays a stub: it needs the EAS project id).

**PROPOSED (salary edit):** the title, Save, "Change your salary?", Keep my salary / Change salary, the next-cycle line and the offline line.

**PROPOSED (contextual cards):** the order (journeys §4 already marks it Proposed); the monthly-read line is N11 v1 without the month; "Open" and "Start"; I08 split into a title and "Here's the way back." because the reason is a full sentence; "until opened" kept on the phone (the API has no opened flag). 6 invite and 7 statement suggestion came later (lanes `ws7/home-welcome-batch4` and `ws7/i05-card` below).

**PROPOSED (reminders):** a bottom sheet on Home rather than the `/notifications-prime` route; the Android channel "reminders" named "Reminders"; the offline and error lines.

**PROPOSED (first spend):** components.md has no coach-mark component, so the coach mark is a plain Card above the add bar, not a dimmed overlay; the example button's spoken label.

**PROPOSED (analytics card):** a bottom sheet on Home rather than the `/analytics-consent` route in screens.md, the same as the replace-plan sheet; the offline line.

**PROPOSED (bridge):** in dark theme, built planks use `primary` because `surface.lavender` and `tint` are too close there; the Rive art replaces this.

**PROPOSED copy** (`home/strings/en.ts`): the save-plan sheet body and Keep label, the offline and error lines, setup validation lines, "Last day of every month", the Find-your-money-level body, and every Home insight line (the content table has no insight copy yet).

**Test edits in other sessions' files (owner-approved 2026-12-16)**

- `core/shell/app-shell.test.tsx` (WS3), 5 rows: they looked for the placeholder's "Home" header and "Your day shows up here". They now look for Home's greeting (PRD §6.2 row 1); the row "opens on the Home tab with its empty state" is now "…with its greeting". Other checks unchanged.
- `features/spends/lists.test.tsx` (WS8), "saves the balance and keeps the new summary for offline": after saving, the app returns to Home, which refreshes the summary (PRD §6.2 row 2). The fake `GET /tracker/summary` now returns the new summary after the PUT, as the server does. The assertion is unchanged.

## M3 (in progress, 2026-12-16)

| #   | Deliverable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Where                                                                | Evidence                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| fix | **Assessment shape (bug, found while building P-Level, was on main since 637d9c8):** the API sends the contract's field names (`amountPaise`, `emergencyPaise`, …; apps/api `assessment/mapping.ts`), but Home cast it straight to the engine's result for the reveal's copy helpers, so a real reply would have failed when formatting the milestone. Home's tests passed because their fake reply used the engine's shape. Now `fromApi()` is the exact inverse of the API's mapping, and every test builds its reply with `toApiAssessment()`, which mirrors the API's mapping field for field. With the corrected code, the old fixtures fail (5 tests, `paise must be a safe integer, got undefined`) | `features/bridge/assessment.ts`, `testing/api-assessment.ts`         | `assessment.test.ts` (6: round trip for 5 answer sets, and a hand-written contract body)           |
| 12a | **P-Level** (`/level`; PRD §4.8): the bridge for the stage with the next plank highlighted and a words-only label, "You are {identity}" + tagline, provisional chip, the ladder, "What's stopping you", the milestone (amounts read as words), the next steps, **Start your emergency fund** when that's a step, **See your plan**, **Change my numbers**, disclaimers. Skip path: no-quiz bridge, "Spends money without a clear monthly plan.", **Find my money level**. Load error with Try again. Home's bridge card now opens it (a button with the same words-only label)                                                                                                                             | `features/bridge/LevelScreen.tsx`, `app/level.tsx`, `HomeScreen.tsx` | `level.test.tsx` (4, incl. no score/plank count/"of 20" in any text or label), `home.test.tsx` (1) |

| 12b | **P-Plan** (`/plan`; PRD §4.6): "Your monthly plan", the cycle ("This cycle: 1–31 Dec"), provisional chip, the five bars as on the reveal (from `/plan/current`'s planned lines). **Essentials** opens the quiz's buckets; **Investing** opens DIS-3. The Monthly Roll card: at the start, added, used, and either "Left now" (open cycle, from the engine's `closeRoll`) or "Carried forward" (closed cycle). It also shows the PRD's Roll line, plus the full-Roll line when opening + added reaches the cap. Also: the deficit banner, **Update your plan**, and DIS-1/DIS-2. Before tracker setup the bars come from the assessment and a setup prompt replaces the Roll card. Skip path: "Find your money level to see your plan". `PlanBars` takes optional row actions (the reveal is unchanged) | `features/bridge/PlanScreen.tsx`, `plan-data.ts`, `app/plan/index.tsx`, `reveal/ui/PlanBars.tsx` | `plan.test.tsx` (6) |
| 12c | **P-PlanInputs** (`/plan/inputs`, `/plan/inputs/[step]`; PRD §4.7): the five steps with a one-line summary each (amounts read as words); an **Add** chip on any step with a "Not sure" answer. A row opens that quiz step pre-filled. **Done** keeps the change; **Back** drops it. **Save** (enabled once something changed) sends `source: plan_inputs` with the profile version. Then "Here's what changed" shows the identity, the plan lines that moved, the milestone, and the next-salary-day note for a salary change, and leads to P-Plan or, if the level rose, P-LevelUp. Errors: offline ("Saving needs internet"), 409 stale, 422 under-18. `fromEngineAnswers` is the exact inverse of `toEngineAnswers` | `features/bridge/PlanInputsScreen.tsx`, `PlanStepScreen.tsx`, `plan-edit.ts`, `quiz/model/answers.ts`, `app/plan/inputs/*` | `plan-inputs.test.tsx` (6), `answers.test.ts` (+2 round trips) |
| 12d | **P-LevelUp** (`/level-up`, full screen in `(flows)`; PRD §4.9): the planks between the old and new stage build one after another over `xlong` (all together with Reduce Motion), "You're now {identity}" + tagline, one `celebrate` haptic, **See what's next** → P-Level, **Done** → back. A non-rise (or level-down) redirects home without showing it | `features/bridge/LevelUpScreen.tsx`, `BridgeScene.tsx` (`from` prop) | `plan-inputs.test.tsx` (rise → level-up → P-Level; level-down never shows) |

**M3 mutation checks** (each broke a test, then restored):

- level-up on an equal level;
- Save sending `source: quiz`;
- no Add chip;
- Back clearing the edit;
- level-up shown for a level-down;
- full Roll from the opening only;
- Left now ignoring added and used;
- the deficit banner condition flipped;
- `fromEngineAnswers` reading ₹0 as Not sure.

**M3 PROPOSED:**

- **Essentials breakdown has a fifth row.** The PRD says "the four essential buckets", but the engine counts insurance premiums in Essentials (PR-BRD §03 "M"), so the sheet adds an "Insurance premiums" row to add up.
- **No saved draft for plan edits.** The edit is held in memory and dropped if the list closes; there's no draft that survives an app kill.
- **"Left now" on an open cycle.** The contract sets the closing Roll only at cycle close.
- **P-LevelUp shows once per change, per phone.** The assessment it was shown for is stored on the device (`seen.levelUp.<user>`), so a reinstall or a second phone could show it again.
- **Plan-inputs copy.** The summary-line wording and all the "Here's what changed" lines except the title.

Checks after 12b–12d: Test Suites 63/63, Tests 543/543, lint + typecheck clean, format clean.

| 12e | **Once per change, and no numbers:** P-LevelUp remembers the assessment it was shown for and goes home on a second visit. P-Plan, P-PlanInputs, its "Here's what changed" sheet and P-LevelUp each have a test that no text, label or hint contains a score, rank, "level N", "of 20" or "plank" (accessibility §15). The checks are shared in `testing/words.ts` | `LevelUpScreen.tsx`, `home/model/prompts.ts`, `bridge/testing/words.ts` | `plan-inputs.test.tsx` (+1). Mutation checks: not marking it seen fails 2 tests; planting "level 3", "12 of 20 planks" and "(score)" in the strings fails 4 |
| 14 | **G2 script** (master plan §5.8): blocking prerequisites; a **PROPOSED** participant mix; the moderator script; tasks T1–T7 and the skip path; the follow-up questions, including the D11 "The High Roller" check; what to record (no real amounts in notes); a results table for the business team | `docs/qa/test-plans/g2-onboarding-usability.md` (new; WS9's folder, file assigned to WS7 by the brief) | — |

**Blocked or left in M2–M3:**

- **Preview build.** There's no `eas.json` or EAS project ID. The owner needs to create the EAS project, then WS3 adds the build profiles.
- **Device and theme checks (item 13).** These need an emulator and simulator. They can't run in this cloud session, so they're an owner item.
- **CoinPill "+N pending" (item 8).** It needs a prediction from the outbox's unsynced entries, run through the engine's earn rules against the server ledger. `lifestyle_within_plan`'s rule still awaits sign-off (engine `coins.ts`), and the streak prediction belongs to WS8 and WS6. Not built, so the coins pill shows the server balance only.
- **G2 test accounts.** The in-app deletion screen isn't built (WS8), so the G2 script uses the W-01 web deletion page (`/web/privacy/delete/*`). Correction: an earlier line here said the contracts had no deletion route; they do (`POST /privacy/delete`).

**For the contracts owner:** the generated app types read nullable references as non-null (`previousIdentity: Identity & (string | null)`, same for `next.next`), though the API sends null. App code handles null; the test fixture needs one cast for it.

## Skip path: P-Setup and the suggested goal (2026-12-17, branch `ws7/skip-path-setup`)

Owner-approved recommendations from the nightly J2 failure (run 50087623932).

| Step           | What                                                                                                                                                                                                                                                                                                                 | Files                                                                                            | Tests                                                                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| J2 step 3      | A new user without a finished quiz goes from the name step to P-Setup, not Home. An unreadable draft counts as no quiz                                                                                                                                                                                               | `app/(auth)/profile.tsx`                                                                         | `sign-in.test.tsx`: owner-approved edit of the existing row ('/' → '/setup'), plus 2 new rows (finished quiz → Home; part-way quiz → P-Setup). Both were red first                                                               |
| J2 step 4      | P-Setup always opens the suggested emergency-fund goal. With no assessment (404 `quiz_not_taken`) it shows "Target: one month's salary" (**PROPOSED**) and no milestone line. **Later** opens Home when there's nothing to go back to                                                                                | `SetupScreen.tsx`, `GoalEditScreen.tsx`, `goals/strings/en.ts`                                   | `goals.test.tsx` +1; `home.test.tsx`: the skip-path setup row now expects the suggested goal (part of the approved change), and the analytics-card row taps **Later** before checking Home. Both new expectations were red first |
| J2 nightly fix | Nightly run 50122891424 on this branch: **Later** went back to the intro. A signed-out launch redirects `/` to the intro, which stayed under sign-in, P-Setup and the goal. The name step now replaces into Home and pushes P-Setup on top, as on J1, so Later, Close, and back from a started goal all land on Home | `app/(auth)/profile.tsx`                                                                         | `sign-in.test.tsx` +1: starts at the intro, signs in, then back from P-Setup must be Home. Red first (it landed on `/intro`)                                                                                                     |
| Server         | `POST /goals {kind:'emergency'}` needs a known salary, not the quiz (open-questions WS6-24)                                                                                                                                                                                                                          | `apps/api/src/modules/goals/service.ts`, contract description, `openapi.json`, app `schema.d.ts` | Integration +1 in `goals.test.ts` (runs in CI only: no Docker here)                                                                                                                                                              |

## Deviation from the 2026-12-10 decisions

- **The slider uses React Native's responder props, not gesture-handler + Reanimated** (decision 4). There's no `GestureHandlerRootView` in the app (`app/_layout.tsx` is WS3's), and a gesture-handler slider needs one. The responder version gives tap-to-pick on release, drag, vertical scroll passing through to the page, and screen-reader steps; it's tested and checked on both devices. If WS3 adds the root, switching is local to `Slider.tsx`.

## App-shell test edit (owner-approved, WS3's file)

- **File:** `apps/mobile/src/core/shell/app-shell.test.tsx` (commit f45b1ec).
- **Why:** my launch gate sends a signed-out launch to the intro or Welcome, so the old rows that expected Home without a session failed (7 failures before the edit).
- **Rows now signed in (same checks):** Home; `/monthly-read` and `/check-in` close back to Home; a flow sits on top of the tabs; the dark setting.
- **Rows updated:** `/quiz` checks the header "Step 1 of 5. Let's get to know you"; `/reveal` (with the parity draft saved) checks "You are The Grinder".
- **New block, "app shell, signed-out launch":** first launch → intro; finishing the intro marks it seen; intro seen → Welcome; an unfinished quiz at step 3 → the quiz at step 3.
- **Isolation:** the tokens, launch flag, draft store and intro flag are reset around each row. Result: 14 pass.

## PROPOSED copy for the copy and Hinglish review

Adapted from the site where it had wording, fixed to copy-style, marked `// PROPOSED` in the strings files:

- **Intro** (`intro/strings/en.ts`): the three supporting lines ("Every month, your salary lands in your account." · "By the end of the month, it's hard to say where it all went." · "Five short questions turn your salary into a plan. Your answers stay on this phone.") and the Welcome promise "Your salary, planned. Every month."
- **Quiz** (`quiz/strings/en.ts`): the additional-income helper; the "why" lines for steps 2–5; the no-salary summary "{{spent}} spent each month"; the under-18 notice body "We've cleared your answers from this phone."
- **Reveal** (`reveal/strings/en.ts`): the High Roller reason and the fallback reason; "missing answers"; the extra-income and no-salary plan notes; "Your next steps" and its step lines; the milestone target phrases other than the emergency fund (PRD §4.4); the Start again sheet body; the HowCalc text (also needs professional and legal review, Q5); the error copy ("We couldn't work out your result" · "Your answers are still saved on this phone.").

Other PROPOSED values: draft life 30 days; age maximum 100; typed-box maximums ₹10,00,000 a month and ₹10 crore for the emergency fund; scrim opacity 0.4 (no token yet).

## Release gates

- Legal sign-off on consents §10 option A (the anonymous pre-sign-up step counters) before release.
- Professional and legal review of the HowCalc wording (Q5).

## Requests

**To WS3:**

1. **Done (WS3 lane C, `ws3/ui-kit-complete`).** Promote to `packages/ui`: AmountInput, Slider, StepProgress, Disclaimer, Heading, BottomSheet, ConfirmSheet, ProvisionalChip. They use tokens only and have no feature imports.
2. **Done for P-Intro and P-Welcome (WS3 lane C); a launch that resumes the quiz still warns.** An `(onboarding)` route group, or an anchor in the root stack. A signed-out launch makes `(flows)` the first screen, so Expo Router warns "Route "(flows)" uses presentation "fullScreenModal" but is the first screen in its native stack, so it is rendered as a card."
3. **Done (WS3 lane C): `signedOutDetail` and `endedOnAnotherPhone()`; the API doesn't send the reason yet.** The reason a session ended, so Welcome can show the right banner.
4. **Done (WS3 lane C): `/phone?from=login|skip|save`.** A param on `/phone` that tells a log-in apart from the skip path (both arrive there now).
5. **Done (WS3 lane C): ConfirmSheet `destructive`, used by Start again.** A destructive Button variant (Start again uses secondary for now).
6. **Done (WS3 lane C): `SCRIM_OPACITY` in packages/ui, PROPOSED.** A scrim opacity token (components.md §12).
7. **Done (already in `jest.setup.ts`; pinned by `core/mmkv-mock.test.ts`).** The MMKV mock: keep values per instance id across `createMMKV` calls, and support `getBoolean`.
8. **Done (WS3 lane C).** `keyboardDismissMode="on-drag"` on `Screen`. On iOS the number pad has no Done key, a drag doesn't close it, and it covers Next (tapping outside works).
9. **Answered (WS3 lane C, PROPOSED): WS3 owns the shell, WS7 the rules in `launch.ts`; see WS-3.md.** Confirm who owns the signed-out launch gate. It's in my `(tabs)/index.tsx` and `features/home/launch.ts` for now.
10. **Closed, not added (WS3 lane C): nothing uses gesture-handler.** `GestureHandlerRootView` in the root layout, if the gesture-handler slider is still wanted.

## Open questions and concerns

- **For WS8:** P-You's "Salary and salary date" row should open `/you/salary`.
- **For the check-in owner:** call `offerRemindersAgain(userId)` (`features/home/model/prompts.ts`) when the first weekly check-in finishes, so a "Not now" gets its one re-offer (journeys §2 step 7).
- **Reminders can't arrive yet:** the Expo push token needs the EAS project id in `app.json` and the token registration wired (WS3 stub). Owner/WS3 item.
- **Device check needed:** whether Android 13+ shows the OS dialog with the channel created just before the request.
- **For WS8:** `SpendsScreen.tsx` and `EntryListScreen.tsx` mount a plain `ToastHost`, and the Spends tab stays mounted, so a toast fired from Home appears twice in the tree (the hidden copy may be read out). `FocusedToastHost` fixes it. My test uses `findAllByText` for that reason.

- "Emergency fund" (the site, PRD §4.4) or "emergency savings" (copy-style)? I used "emergency fund" throughout.
- `intro_viewed` is counted once per card (3 per intro), not once per intro. Please confirm against events.md §4.
- The High Roller reason is a general line. The site lists the user's own answers there, which the result doesn't carry (D-12).
- Share from the reveal is left to WS8 (P-Share).
- On the iOS simulator, typing straight after focusing a box sometimes dropped the first digit. This looks like the simulator's input tool, not the app; to check on a real phone.
- Screenshots are in `apps/mobile/screenshots/ws7-m1/`, a new folder next to WS3's `m1/` (28 files, shrunk to 1000 px tall).

## Next

- M2 part 2 is built. The invite card stays dormant until the I09 sheet records `invite_prompt` (WS8, conflict-log 90).

## P-Welcome account-deleted banner (2026-12-20, branch `ws7/deleted-banner`, from `ws3/shell-requests`)

- After the account is deleted on this phone (`useSession().signedOutReason === 'account_deleted'`, from WS3's `signOutDeletedAccount`), P-Welcome shows an outlined Card (`welcome-deleted-banner`) above the hero: "Your account will be deleted on {date}. Sign in before then to keep it." (PRD §4.2, conflict-log 62). The date is `deletionScheduledFor` as an IST day, "30 Jan", with the year only when it isn't this year (copy-style §8), via `model/deletionDate.ts` and month strings in the intro table.
- **PROPOSED:** an outlined Card with `callout` text (screens.md names Card; no banner layout in `docs/design`). Screen-reader focus goes to the banner (owner decision, accessibility.md §3.4, conflict-log 85; the follow-ups lane below moved it there).
- Not built: the "logged out on another phone" and "session expired" banners (they need the server codes mapped to each).
- Evidence: `features/intro/deleted-banner.test.tsx` (5 tests) failed first (module missing), then pass; intro 19/19; mobile 578/578 with the schema, migration and events checks; lint and typecheck clean; Prettier clean.

## Welcome banners, Home add-sheet goal row, Home events (2026-12-20, branch `ws7/home-welcome-followups`, from `main`)

Follow-ups from this file ("deleted-banner"), WS-8 ("spends-goals-bills") and WS-3 ("screen-events"). No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

| #   | Deliverable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Where                                                                            | Evidence                                                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **The other two P-Welcome banners** (PRD §4.2; journeys J11 B, D): "You logged in on another phone." when the server ended the session with `session_revoked`; "You've been logged out. Log in to carry on." for any other server code (`refresh_invalid`, `refresh_reused`, `http_401`…). No banner after signing out on this phone. Screen-reader focus goes to the banner when there is one, else to the promise heading as before. Test IDs `welcome-elsewhere-banner`, `welcome-logged-out-banner` (with `welcome-deleted-banner`) | `intro/WelcomeScreen.tsx`, `intro/model/welcomeBanner.ts`, `intro/strings/en.ts` | `intro/welcome-banners.test.tsx` (9): the server refusing a refresh with each code, focus checked on the view that gets it. Mutations: focus left on the heading (3 fail); `session_revoked` read as logged out (3 fail) |
| 2   | **"Add money to a goal" on Home's add sheet**: the same two optional props as P-Spends (`depositGoals`, P-Deposit)                                                                                                                                                                                                                                                                                                                                                                                                                      | `home/HomeScreen.tsx`                                                            | `home/add-sheet.test.tsx` (picker order, emergency fund first → `/goals/<id>/deposit`; no goals, no row)                                                                                                                 |
| 3   | **`?from=`** for P-StmtUpload: Home's add sheet sends `from=add_sheet`, P-Setup's statement link `from=setup` (new test ID `setup-statement`)                                                                                                                                                                                                                                                                                                                                                                                           | `home/HomeScreen.tsx`, `home/SetupScreen.tsx`                                    | `home/add-sheet.test.tsx` (2, `statement_upload_started` props)                                                                                                                                                          |
| 4   | **`error_shown`** at WS-3's list: P-Home save-plan card, P-Setup and P-Setup edit (save failures), P-Plan and P-Level (load errors), P-PlanInputs (load and save), P-Reveal (`quiz_incomplete` with no answers on the phone, `unknown` if the engine fails; not retryable). Offline drawn as an error is `network`. New test IDs: `setup-error`, `salary-edit-error`, `plan-load-error`, `level-load-error`, `plan-inputs-load-error`                                                                                                   | the screens above; `bridge/error-shown.ts` (`useRemote` state → event)           | `home/error-shown.test.tsx` (7, including a form check sending nothing), `bridge/error-shown.test.tsx` (5). Mutations: each screen's call removed fails its tests (Home 2, Plan 1, PlanInputs 2, Reveal 1)               |

### PROPOSED

- ~~**`session_revoked` always reads as another phone.**~~ Resolved in `ws7/home-welcome-batch4`: "another phone" only when `endedOnAnotherPhone()` is true (`session_revoked` + `reason: signed_in_elsewhere`).
- ~~**Reuse detection shows "You've been logged out".**~~ Decided (conflict-log 84): journeys J11 E now uses "You've been logged out. Log in to carry on."
- ~~**Focus to the banner.**~~ Decided (owner, conflict-log 85): accessibility.md §3.4 now lists P-Welcome's banner as the exception.
- **`retryable` for `useRemote` errors** comes from the code (the state keeps no HTTP status): `timeout`, `rate_limited`, `internal_error`, `config_unavailable`, `http_5xx`.
- **Reveal error codes** `quiz_incomplete` and `unknown` are local, not from the API catalogue (there is none yet).

### Requests

- **WS3:** pass the `session_revoked` `reason` to `onSignedOut` (or a second field), so Welcome can tell another phone from other revocations.
- **WS3:** `pnpm test` in `apps/mobile` ends with "src/core/api/schema.d.ts is stale" on clean `main` too (25bfd6e); all Jest suites pass.
- Not on WS3's list, so not wired: P-Setup's and P-Setup edit's **load** errors (`setup.loadError`).

### Commands run after the last change (2026-12-20)

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ npx prettier --check src/features/{intro,home,bridge,reveal}  → All matched files use Prettier code style!
$ pnpm test
Test Suites: 91 passed, 91 total
Tests:       817 passed, 817 total
src/core/api/schema.d.ts is stale. Run: pnpm --filter @paisaroll/mobile api:generate   (same on origin/main)
$ node scripts/inline-migrations.mjs --check && node scripts/events-catalogue.mjs --check
Database migrations match drizzle/
Analytics events match docs/product/events.md (77 client events)
```

## Home and Welcome batch 4 (2026-12-20, branch `ws7/home-welcome-batch4`, from `ws9/batch-3` f1f1f17)

Lane E. No new dependency, no contract change, no new or renamed testID used by a flow. Not checked on a device (the orchestrator runs the batch).

| #   | Deliverable                                                                                                                                                                                                                                                                                                                             | Where                                                                                              | Evidence                                                                                                                                                                                                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **"Another phone" banner from the server reason.** `welcomeBanner()` uses `endedOnAnotherPhone()` (`session_revoked` + `reason: signed_in_elsewhere`). Any other server-ended session, `refresh_reused` included and `session_revoked` without a reason, shows "You've been logged out. Log in to carry on." (journeys J11 D, E; CL 84) | `intro/model/welcomeBanner.ts`, `intro/WelcomeScreen.tsx`                                          | `intro/welcome-banners.test.tsx` +4 rows: a mocked 401 with `reason: 'signed_in_elsewhere'`, one without a reason, `refresh_reused`, and `session_revoked` with `reason: 'refresh_reused'`; the no-reason and reuse-reason rows were red first. **Existing-test edit, see concerns** |
| 2   | **Welcome focus stays on the banner** (accessibility.md §3.4, CL 85). The PROPOSED notes in this file (deleted-banner and follow-ups sections) and the focus comment in `WelcomeScreen.tsx` now cite the decision                                                                                                                       | `intro/WelcomeScreen.tsx`, this file                                                               | Existing focus tests unchanged in what they check                                                                                                                                                                                                                                    |
| 3   | **Home add sheet: Add an investment** (WS8 request). `canAddInvestment` on Home's `AddSheet`; `investment` → `/entry/new?type=investment`, as on P-Spends                                                                                                                                                                               | `home/HomeScreen.tsx`                                                                              | `home/add-sheet.test.tsx` +1 (row → `/entry/new`, `type=investment`, "Add an investment" header). Red first (no `add-investment`)                                                                                                                                                    |
| 4   | **P-StmtUpload `from`**: already on the base (follow-ups lane): Home's add sheet sends `from=add_sheet`, P-Setup `from=setup`                                                                                                                                                                                                           | —                                                                                                  | Existing `home/add-sheet.test.tsx` rows pass                                                                                                                                                                                                                                         |
| 5a  | **Invite card** in Home's contextual slot (journeys §4 row 6, below the freeze intro). **PROPOSED** trigger, seen flag and copy (below). "Invite friends" opens `/invite` (P-Referral). Test IDs `home-context-invite`, `home-invite`                                                                                                   | `home/model/context-card.ts`, `home/model/prompts.ts`, `home/HomeScreen.tsx`, `home/strings/en.ts` | `home/context-invite.test.ts` (2: due/not due, priority), `home/invite-card.test.tsx` (4: shows and opens `/invite`; showing records it; already shown → none; `invite_prompt` not seen → none). Red first; mutation: Home change removed fails 2                                    |
| 5b  | **I05 statement suggestion:** built in `ws7/i05-card` (conflict-log 89), below                                                                                                                                                                                                                                                          | —                                                                                                  | —                                                                                                                                                                                                                                                                                    |

### PROPOSED

- **Invite card trigger:** due when the account's `invite_prompt` moment is seen, which journeys §4 calls "after a peak, if the I09 sheet was dismissed". The I09 sheet itself isn't built in the app yet, so **the card can't appear until it is**.
- **Seen once, per phone:** stored in the home MMKV store (`seen.inviteCard.<user>`), like the level-down card. A per-account flag would need a new `Moment` value (a contract change outside this lane).
- **Invite card copy:** the card has no wording of its own anywhere; it reuses I09's line ("Know someone whose salary disappears by the 20th? Invite them and earn 100 coins when they set up.") with the button "Invite friends" (P-You row). No dismiss button: it's shown once and goes on the next visit.
- **No event for the card:** `referral_prompt_shown.trigger` allows only `level_up` and `monthly_read` (the sheet). An events.md value for the Home card would be a catalogue change.

### Concerns

- **Edited existing test rows (WS7's own, from the follow-ups lane).** Three rows in `intro/welcome-banners.test.tsx` encoded the retired PROPOSED rule "every `session_revoked` is another phone": "after another phone signs in, says so", the `session_revoked` focus row, and the `welcomeBanner('session_revoked', null)` assertion. They can't pass alongside the brief's required case (no reason → logged out). The only change: their "another phone" case now also sends `reason: 'signed_in_elsewhere'` (and the unit call passes it). What each checks is unchanged. Separate commit, for the owner to confirm.
- The I09 invite sheet (after the first level-up or monthly read) has no owner in the briefs I read; without it the invite card stays dormant.

### Requests

- **Whoever builds the I09 sheet (P-LevelUp / P-MonthlyRead Done):** record `PUT /me/moments/invite_prompt` when it's shown; that turns the Home invite card on.

### Commands run after the last change (2026-12-20, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 106 passed, 106 total
Tests:       907 passed, 907 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ node e2e/sweeps/no-score.mjs    → 193 files, 8036 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 193 files, 2120 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 37 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 2 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 159 files, 0 findings
$ pnpm format:check               → All matched files use Prettier code style!
```

## I05 statement suggestion and the dropped link (2026-12-22, branch `ws7/i05-card`, from `main` fb0831b)

Lane D. No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

| #   | Deliverable                                                                                                                                                                                                                                                                                                                                                                                                         | Where                                                                                                                                    | Evidence                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **I05 card** (conflict-log 89) in Home's contextual slot, below the invite card (journeys §4 row 7): tracker days 8–21, fewer than 4 of the last 7 days with an entry, at most once per 30 days. "Upload statement" opens `/statement/upload?from=suggestion`; "Not now" hides it. Copy is notifications.md I05 word for word. Test IDs `home-context-statement`, `home-statement-upload`, `home-statement-not-now` | `home/model/statement-suggestion.ts`, `home/model/context-card.ts`, `home/model/prompts.ts`, `home/HomeScreen.tsx`, `home/strings/en.ts` | `home/statement-suggestion.test.ts` (13: days 7, 8, 21, 22; 0, 3, 4, 7 logged days; 0, 29, 30 days since shown; priority), `home/statement-card.test.tsx` (13). Red first. Mutations: 4 guards removed one at a time, each fails its test |
| 2   | **Home's sheets covered a screen opened by a link.** The analytics card, the reminders pre-prompt and "Use these new answers?" stayed open over P-Plan, because a sheet is a native modal. They now show only while Home is on screen, and come back with it                                                                                                                                                        | `home/HomeScreen.tsx`                                                                                                                    | `home/link-arrival.test.tsx` (8). The two prompt sheets were red first; for the plan question, removing the fix fails its test                                                                                                            |

### The dropped link (nightly 50833591918, J15 plan inputs)

**Not reproduced.** Through Expo Router's own link listener, `paisaroll://plan` opens P-Plan and stays there while "Since your last visit" shows and a moment is still being recorded, and before `/me/moments`, `/coins` or `/streak` answers (kept in `link-arrival.test.tsx`). A one-off sweep sent the link at 40 successive moments from launch, with iOS's inactive → active change around it: 40 of 40 opened. Jest doesn't run iOS's own link delivery or native screens.

Item 2 is **not that failure**: the run's log shows no sheet on Home when the check failed. What the log does show:

- iOS's "Open in PaisaRoll?" prompt came up and `common/open-link.yaml` tapped "Open" within half a second. The prompt was gone at the end, so it wasn't missed.
- P-Plan then never appeared in about 11 seconds. Home was idle, with "Since your last visit: 1-day streak" and the insight card (no contextual card, so no moment was being recorded by one).
- In the parts of the log that were kept (failed flows only), it's the only link that went through the prompt; the later ones opened without it. So the first link after the prompt is the suspect, in iOS or the native link delivery. **Not proven:** the log has no app-side record of whether the link arrived.
- It's intermittent: in the 7 iOS nightlies before run 50961822356, this check failed once (50745797485 failed later in the flow, on `plan-roll-card`).

### PROPOSED

- **Tracker day 1** is `trackingSince` (the day setup was saved); "the last 7 days" includes today; days are IST.
- **What counts as an entry:** anything in the phone's entry list for that date (the server's salary credit and bills too), and a "No spend today" mark, as for the streak.
- **"Shown" starts the 30 days**, not only a tap or "Not now". The card stays for the visit it first shows in and is gone on the next, like the invite card. journeys §4 row 7 says "Tapped or dismissed; then 30 days".
- **Kept per phone** (`seen.statementSuggestion.<user>`), like the invite card; per account would need a contract change.
- **Hidden after an upload** (journeys NR3), unless every upload failed.
- **Not shown until it's sure:** the tracker's start, past uploads, the cards above it and a first sync of entries must be known. So it doesn't show offline.

### Requests

- **WS3 / orchestrator:** `statement_suggestion_shown`, `_tapped` and `_dismissed` are in events.md §4.4, but `events-catalogue.mjs` skips rows that name several events, so they aren't in `events.ts` and the card can't send them. `statement_upload_started` with `from: suggestion` does work. Splitting the row in three and running `events:generate` fixes it; the card then needs three `track()` calls.
- **Docs owner:** bring these in line with conflict-log 89 (4 days, not 3; tracker day, not account age): journeys J10 step 1 and §4 row 7, prd-v1 PQ-27 and `statement.suggestion_sparse_days`.
- **WS9:** journey-coverage J10 says the I05 card isn't built. It is now; the nightly still needs an account 8–21 days old.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 113 passed, 113 total
Tests:       968 passed, 968 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ node e2e/sweeps/no-score.mjs    → 194 files, 8113 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 194 files, 2144 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 62 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 185 files, 0 findings
$ pnpm format:check               → All matched files use Prettier code style!
```

An earlier full run, on Node 22 with lint, typecheck and the sweeps running beside it, had 6 timeouts (15 s) in `voice/voice.test.tsx`. That file passes alone (6 of 6 in 5 s) and in the run above.

## Batch 6 follow-ups (2026-12-22, branch `ws7/batch6-followups`, from `ws9/batch-5` 7e2e1bc)

Lane B. No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

| #   | Deliverable                                                                                                                                                                                                                                                    | Where                                                                                                          | Evidence                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **I05 card analytics.** events.md §4.4 has one row per event, so `statement_suggestion_shown`, `_tapped` and `_dismissed` are in `events.ts` (generated). The card sends them: shown once per visit, Upload statement, Not now. None has properties, as before | `docs/product/events.md`, `core/telemetry/events.ts`, `home/HomeScreen.tsx`                                    | `home/statement-card-events.test.tsx` (7). Red first (5 failed; the other 2 check that nothing is sent). Mutations: the once-per-visit guard and the on-screen guard, each removed, fail a test |
| 2   | **Docs match conflict-log 89:** tracker days 8–21, fewer than 4 of the last 7 days logged, at most once per 30 days                                                                                                                                            | journeys J10 step 1; prd-v1 PQ-27, `statement.suggestion_account_age_days`, `statement.suggestion_sparse_days` | —                                                                                                                                                                                               |
| 3   | **Level-down test** that sees P-LevelUp's route waiting for its assessment, then checks it never opens and Home shows I08. A control takes a rise through the same steps                                                                                       | `bridge/level-down.test.tsx`                                                                                   | 2 tests. Letting any level change open P-LevelUp fails it                                                                                                                                       |
| 4   | **Home's add sheet closes when a link opens another screen** or tab, the goal picker included                                                                                                                                                                  | `home/HomeScreen.tsx`                                                                                          | `home/add-sheet-link.test.tsx` (3). Red first                                                                                                                                                   |

### The old level-down test is vacuous (owner to decide)

WS8 was right about `bridge/plan-inputs.test.tsx`, "never shows for a level-down". With `LevelUpScreen` changed to open for any level change, it still passes when the whole file runs, and fails when run alone.

- **Cause:** the test before it ("plays once per change") calls `screen.unmount()` without `await`, and unmount is async in this version of the testing library. The next `/level-up` render then lands on Home without mounting P-LevelUp.
- **Proposed fix, not made:** `await screen.unmount();` at line 219. Tried and reverted: all 8 tests pass on the real code, and the level-down test fails on the broken code.
- `statements/statements.test.tsx` lines 356 and 361 (WS8) have the same unawaited call. Not investigated.

### PROPOSED

- **The add sheet stays closed** on coming back to Home, unlike Home's own prompts: the user opened it, and can again.
- **"Shown" is sent only while Home is on screen.**

### Requests and concerns

- **Owner / orchestrator:** if the I05 card first comes due just after the user leaves Home, its 30 days start though nobody saw it (behaviour from `ws7/i05-card`, unchanged). No "shown" event is sent then. Recording the day only while Home is on screen would fix it.
- **WS8:** P-Spends uses the same add sheet; a link opened over it probably has the same problem. Not tested.
- **Docs owner:** journeys §4 row 7 still says "Tapped or dismissed; then 30 days", but the 30 days start when the card is shown. The key `statement.suggestion_account_age_days` keeps its name, though it now means tracker days; no code reads it.
- **Docs owner:** events.md's `bill_skipped` / `bill_deleted` row names two events, so the generator skips it too.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 121 passed, 121 total
Tests:       1045 passed, 1045 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (81 client events)
$ node e2e/sweeps/no-score.mjs    → 201 files, 8511 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 201 files, 2237 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 68 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 190 files, 0 findings
$ node apps/admin/scripts/check-api-schema.mjs → Admin API types match admin-openapi.json
$ pnpm format:check               → All matched files use Prettier code style!
```

## Interaction top 10, part 1 (2026-12-22, branch `ws7/interaction-a`, from `ws9/batch-6`)

Batch 7, lane E. No new dependency, contract change, event name, renamed testID or art file (0 KB added). Not checked on a device (the orchestrator runs the batch).

| #   | Deliverable                                                                                                                                                        | Where                                                                                                                                                       | Evidence (each red first)              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | **GL1:** Add money on each active goal card (P-Goals and P-Spends) opens P-Deposit; offline it's disabled and says why                                             | `goals/ui/GoalProgress.tsx`, `goals/GoalsScreen.tsx`, `spends/ui/GoalCard.tsx`                                                                              | `goals/add-money.test.tsx` (7)         |
| 2   | **HM1:** coins and streak as pills: coin and balance; flame, day count and a snowflake per freeze held                                                             | `home/ui/{Pill,CoinPill,StreakChip,PillGlyphs}.tsx`                                                                                                         | `home/pills.test.tsx` (6)              |
| 3   | **EN1:** "Left until salary after this" under the amount, live, on Add and Edit spend. Plain ink; hidden below zero; screen readers hear it when typing pauses     | `spends/model/left-after.ts`, `spends/ui/LeftAfter.tsx`, `spends/EntryScreen.tsx`                                                                           | `spends/left-after.test.tsx` (12)      |
| 4   | **RW2:** earn tasks open where they're done; the 7-day task draws its days. Coins, caps and tasks don't change                                                     | `rewards/RewardsScreen.tsx`, `rewards/model/rewards.ts`, `rewards/ui/TaskDots.tsx`                                                                          | `rewards/earn-tasks.test.tsx` (10)     |
| 5   | **HM2:** the main amount opens P-Spends (from Home), Spent opens this cycle's entries, Lifestyle left opens its bucket. Edit is unchanged                          | `spends/ui/MoneyCard.tsx`                                                                                                                                   | `spends/money-card-open.test.tsx` (10) |
| 6   | **LV1 + RE1:** next steps open one at a time, with their button inside, on P-Level and the reveal. Essentials and Investing open their P-Plan sheets on the reveal | `reveal/ui/{StepCards,PlanBreakdown}.tsx`, `reveal/model/step-action.ts`, `bridge/{LevelScreen,PlanScreen,PlanInputsScreen}.tsx`, `reveal/RevealScreen.tsx` | `bridge/next-steps.test.tsx` (17)      |
| 7   | **HM3:** "No spend today" chip under Home's add bar while today is empty, through the add sheet's own save                                                         | `home/ui/NoSpendChip.tsx`, `home/HomeScreen.tsx`                                                                                                            | `home/no-spend-chip.test.tsx` (7)      |

### PROPOSED

- **GL1:** the offline label is "Add money · Needs internet". The sketch's "+" isn't drawn, as `Button` has no icon slot (gap W2).
- **HM1:** the coin, flame and snowflake are drawn from plain Views in theme colours: the app had no coin icon and Lane C's branch isn't pushed (`TODO(CoinGlyph)`). Freezes are read out as the pill's accessibility value, because existing tests fix its name.
- **EN1:** the typing pause is 1 s. When changing a spend whose counted amount the phone doesn't know (changed and not synced, or saved before the last balance update), the line is hidden. It's also hidden while the balance is outdated, and for income and investments.
- **RW2:** routes beyond the doc's three: tracker setup → P-Setup, first goal → P-GoalEdit. Before setup, the 7-day and no-spend tasks open P-Setup. Earned tasks don't open. Dots only for the 7-day task: the others' progress is a cap, not a goal. "N days left" stays (an existing test fixes it), not "days to go".
- **HM2:** "beyond your Roll" opens Lifestyle too. Income isn't tappable.
- **LV1:** the button keeps "Start your emergency fund" (an existing test fixes it), not "Start my fund". A finished fund has no button. A tap on the open step closes it. DIS-3 also shows with "Keep growing your wealth". `/plan/inputs?step=N` opens that question once, with the list behind it.
- **RE1:** signed in, a step's button first saves the plan, then opens with Home behind it. If other answers are already saved, or saving fails, Home opens and asks, as after "Done". The 1, 2, 3 show the order and aren't read out.

### Behaviour to know about

- **Home now sends `no_spend_marked` and `entry_added` (`type: no_spend`)** for a no-spend mark, from the chip and from its add sheet. P-Spends and `/add` already did; Home's sheet never had. Q35 compares marks before and after, so **marks made on Home before this branch are missing from the "before" numbers**.

### Requests

- **WS3:** add Material Symbols `local_fire_department` and `ac_unit` to the icon fonts, to replace the drawn flame and snowflake; and an icon slot on `Button` (W2).
- **WS8 (Lane C):** when `CoinGlyph` lands, replace `CoinMark` in `home/ui/PillGlyphs.tsx`.
- **WS8:** P-VoiceText can use `spends/ui/LeftAfter.tsx` (EN1 asks for one shared row; `voice/` is outside this lane). Today it shows ₹0 when the result is below zero, where P-Entry hides the line.
- **Docs owner:** conflict-log ends at row 96 on `ws9/batch-6`; rows 97–100 were followed from the brief. Q35 still says Open in open-questions.md.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 134 passed, 134 total
Tests:       1218 passed, 1218 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (81 client events)
$ node e2e/sweeps/no-score.mjs    → 211 files, 8780 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 211 files, 2266 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 76 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 209 files, 0 findings
$ pnpm format:check               → All matched files use Prettier code style!
```

## Money rings and level-up (2026-12-22, branch `ws7/rings`, from `design/direction-ac` 676a7cb)

Batch 8, lane B. No contract change, event name or art file (0 KB of the art budget: it is all code). Not checked on a device; the screenshots are browser renders.

**Two existing tests fail, and I left them alone** (owner to decide, below).

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | **Carried over** from `ws7/bridge-v2`: the Jest resolver (byte for byte), `obstacleKey`, the Reduce Motion and out-of-view pause, never replaying | `jest.resolver.js`, `jest.config.js`, `home/model/bridge.ts`, `packages/ui/src/MoneyRings.tsx` | `home/level-card.test.tsx`, `MoneyRings.test.tsx` |
| 2 | **`MoneyRings`**: 5 rings of 4 arcs, `sm` and `lg`, counts from the engine's `BRIDGE_PLANKS`. `BridgeScene` is deleted, with its own copy of the counts | `packages/ui/src/MoneyRings.tsx` | `packages/ui/test/MoneyRings.test.tsx` (25) |
| 3 | **Home level card** and its "Next step" row. Existing testIDs and label kept; new: `home-next-step` | `home/ui/LevelCard.tsx` | `home/level-card.test.tsx` (16) |
| 4 | **P-Level:** the rings at `lg` on top | `bridge/LevelScreen.tsx` | `bridge/level.test.tsx` |
| 5 | **P-LevelUp:** heading, arcs, glow, tick, then the tagline and See what's next. The one haptic fires as the tick completes | `bridge/LevelUpScreen.tsx` | `bridge/level-up.test.tsx` (6) |
| 6 | **Ladder:** five rows, each opening a sheet with the name and tagline only. The rungs are gone | `reveal/ui/Ladder.tsx` | `reveal/ladder.test.tsx` (13), ported from `ws8/coin-badges-ladder` |

**Screenshots** (browser renders in Chromium): `apps/mobile/screenshots/ws7-rings/browser-render-<name>-{light,dark}.png`. The six stages (`no-quiz`, `rookie`, `grinder`, `strategist`, `money-master`, `high-roller`) and `level-up` are the Storybook stories, each stage in `sm` and `lg`; `home` and `ladder` are the app's components.

### Two tests that contradict the brief (owner to decide)

`home/home.test.tsx:404` and `bridge/level.test.tsx:95` expect 8 filled `plank-built` without the quiz. The brief and direction-ac.md §3.1 say every ring is empty then, and that is built. direction-ac.md §2 rule 3 still says "no quiz 8".

- **Proposed fix, not made:** on both lines, `expect(screen.queryAllByTestId('plank-built')).toHaveLength(0)`. Tried and reverted: both files then pass (46 of 46).

### PROPOSED

- **Colours:** the level's own ring stays `primary`; only the rings inside it are `primary.light` at 70%. Read literally ("rings completed in full"), every level but The Rookie would be all pale.
- **Rings:** the outer ring's edge, not its middle, is at 100% of the half-size, so nothing is cut off. The glow's strength and width, and the tick's shape.
- **Obstacle icons** come from the 31 already in the fonts: payments, home, event_repeat, medical_services, family_restroom, savings, insights, shopping_bag, event.
- **No quiz, or nothing in the way:** the obstacle line stays in the card and there is no "Next step" row.
- **From 130% text size** the card's words go under the rings.
- **`overline` isn't a type token,** so it is `caption` in capitals.
- **P-LevelUp:** left or sent to the background before the tick, it settles without a haptic and isn't shown again. Done is there from the start.
- **Ladder rings:** a thick band when filled, a thin one when outlined.

### Requests and concerns

- **Orchestrator:** outside the lane's paths, `packages/ui/package.json`, `packages/ui/jest.config.js` and `pnpm-lock.yaml` changed: `packages/ui` now names Reanimated, Worklets and react-native-svg, at the app's versions. Lane C may add react-native-svg there too.
- **Copy:** existing tests fix "You are The Grinder" on Home and "You're now The Strategist" on P-LevelUp, so those stay where the mockup has only the name. "Next step" above a line like "Unexpected expenses could undo your progress." names a problem, not a step.
- **Not built:** the card's loading and error states (§3.1). An existing test wants no card when the level can't load, so Home still leaves it out until it has loaded.
- **Not built:** tap to skip on P-LevelUp (motion-haptics.md §6.2, Proposed). It wasn't there before either.
- **testIDs** on the arcs are still `plank-*`, because existing tests and the no-score sweep use them.
- **P-LevelUp still shows the identity art** (an existing test fixes it); the mockup doesn't.
- Expo Router's testing library replaces Reanimated with one that jumps to the end, so timing is tested without it.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ jest (apps/mobile, run as --shard=1/2 and --shard=2/2)
Test Suites: 2 failed, 145 passed, 147 total
Tests:       2 failed, 1387 passed, 1389 total   (the two above)
$ the rest of the mobile test script, run one by one
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (83 client events)
Art credits match assets/art (33 files)
$ pnpm --filter @paisaroll/ui lint            → exit 0
$ pnpm --filter @paisaroll/ui typecheck       → exit 0
$ pnpm --filter @paisaroll/ui test            → 36 suites, 422 tests passed
$ node e2e/sweeps/no-score.mjs    → 214 files, 8941 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 214 files, 2277 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 84 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 216 files, 0 findings
$ node apps/admin/scripts/check-api-schema.mjs → Admin API types match admin-openapi.json
$ pnpm format:check               → All matched files use Prettier code style!
```
