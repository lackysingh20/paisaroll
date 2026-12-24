# Accessibility audit (gate G3): results

> **Status:** draft 6, 2026-12-26. **Code level only.** Nothing here was run on a phone, so no pass A–F of the [audit plan](accessibility-audit-plan.md) is ticked and G3 is not signed off. The steps for a phone are in the [device checklist](accessibility-device-checklist.md).
> **Read from:** day one, `ws9/batch-8` at `d94efee`; day two, `ws9/batch-9` at `389e5f49`. day three, `ws9/batch-9` at `6201b6fa`; day four, at `b549ff82`; day five, at `088846ba`. The fixes of days one to four are merged. Day five's (§2.5, §3.4) are on their own branches: `docs/plans/status/lane-A-2026-12-26.md`. **Standard:** [accessibility.md](../design/accessibility.md), WCAG 2.2 AA in both themes.

## 1. Contrast, every text and background pair in both themes

Ratios use the WCAG 2.2 formula in `packages/design-tokens/src/contrast.ts` on the resolved token values, rounded down to 2 decimals. Minimum: 4.5 for normal text; 3 for large text and for non-text (icons, borders, chart marks). Disabled controls are exempt (WCAG 1.4.3, 1.4.11).

### 1.1 Declared pairs

All pairs in `packages/design-tokens/src/pairs.ts`. CI tests them.

| Text or mark | Background | Size | Light | Dark | AA |
|---|---|---|---|---|---|
| `ink` | `bg` | normal | 16.42 | 14.34 | Pass |
| `text.2` | `bg` | normal | 9.13 | 10.90 | Pass |
| `text.3` | `bg` | normal | 6.46 | 7.77 | Pass |
| `primary` | `bg` | normal | 6.01 | 10.48 | Pass |
| `primary.pressed` | `bg` | normal | 7.62 | 8.69 | Pass |
| `success` | `bg` | normal | 5.48 | 10.43 | Pass |
| `warning` | `bg` | normal | 5.94 | 9.78 | Pass |
| `error` | `bg` | normal | 4.91 | 10.88 | Pass |
| `error.strong` | `bg` | normal | 7.01 | 10.88 | Pass |
| `ink` | `surface.cool` | normal | 15.72 | 13.15 | Pass |
| `text.2` | `surface.cool` | normal | 8.74 | 9.99 | Pass |
| `text.3` | `surface.cool` | normal | 6.19 | 7.12 | Pass |
| `primary` | `surface.cool` | normal | 5.76 | 9.61 | Pass |
| `success` | `surface.cool` | normal | 5.24 | 9.56 | Pass |
| `warning` | `surface.cool` | normal | 5.69 | 8.97 | Pass |
| `error` | `surface.cool` | normal | 4.70 | 9.98 | Pass |
| `ink` | `tint` | normal | 14.44 | 11.07 | Pass |
| `text.2` | `tint` | normal | 8.03 | 8.42 | Pass |
| `text.3` | `tint` | normal | 5.69 | 6.00 | Pass |
| `primary` | `tint` | normal | 5.29 | 8.09 | Pass |
| `error.strong` | `tint` | normal | 6.16 | 8.40 | Pass |
| `ink` | `surface.neutral` | normal | 14.40 | 9.48 | Pass |
| `text.2` | `surface.neutral` | normal | 8.01 | 7.20 | Pass |
| `text.3` | `surface.neutral` | normal | 5.67 | 5.13 | Pass |
| `ink` | `surface.blue` | normal | 11.91 | 11.07 | Pass |
| `text.2` | `surface.blue` | normal | 6.62 | 8.42 | Pass |
| `ink` | `surface.lavender` | normal | 9.58 | 11.07 | Pass |
| `text.2` | `surface.lavender` | normal | 5.33 | 8.42 | Pass |
| `onPrimary` | `primary` | normal | 6.22 | 7.41 | Pass |
| `onPrimary` | `primary.pressed` | normal | 7.89 | 6.14 | Pass |
| `onError` | `error` | normal | 5.08 | 10.88 | Pass |
| `onError` | `error.strong` | normal | 7.25 | 10.88 | Pass |
| `ink` | `tint.pressed` | normal | 9.58 | 7.20 | Pass |
| `text.onInverse` | `surface.inverse` | normal | 16.42 | 11.07 | Pass |
| `onDark.muted` | `surface.inverse` | normal | 10.30 | 8.42 | Pass |
| `accent.onInverse` | `surface.inverse` | normal | 9.58 | 8.09 | Pass |
| `muted` | `bg` | large | 3.89 | 7.77 | Pass |
| `onPrimary` | `primary.light` | large | 4.04 | 7.41 | Pass |
| `border.control` | `bg` | nonText | 3.89 | 7.77 | Pass |
| `border.control` | `surface.cool` | nonText | 3.72 | 7.12 | Pass |
| `primary` | `bg` | nonText | 6.01 | 10.48 | Pass |
| `primary` | `tint` | nonText | 5.29 | 8.09 | Pass |
| `primary` | `surface.cool` | nonText | 5.76 | 9.61 | Pass |

Every declared pair passes in both themes.

### 1.2 Pairs the app uses that are not declared

Found by reading the components and screens. `brand-and-tokens.md` §3.6 says a pair that isn't declared can't be used, so each row is a request to the orchestrator: declare it, or say what to use instead.

**Day three (M14):** the pairs that need a minimum are now listed in `packages/ui/test/pairs.test.tsx`, which checks them in both themes, so CI covers them. The same test fails when a Storybook story draws text in a pair that is in neither list. `error` on `tint` is not listed, because the app no longer draws it, nor are the four exempt ones. Moving the list into `packages/design-tokens/src/pairs.ts` is for the orchestrator (OQ-H).

| Text or mark | Background | Size | Light | Dark | AA | Where |
|---|---|---|---|---|---|---|
| `error` | `tint` | normal | 4.32 | 8.40 | **Fail** | `destructiveText` Button while pressed. The fix is in code (`ws3/a11y-shell-ui`): label it `error.strong` while pressed, which is declared on `tint` |
| `success` | `tint` | normal | 4.82 | 8.05 | Pass | Income amount on a pressed EntryRow |
| `text.2` | `tint.pressed` | normal | 5.33 | 5.48 | Pass | "+20 pending" and the syncing clock on a pressed pill |
| `primary.light` | `bg` | nonText | 3.91 | 10.48 | Pass | Ladder rings already passed; MoneyRings draws them at 70%, over an empty track |
| `primary.light` | `surface.cool` | nonText | 3.74 | 9.61 | Pass | MoneyRings on the Home card |
| `border.control` | `tint` | nonText | 3.42 | 6.00 | Pass | Outlined chip or secondary Button while pressed |
| `text.3` | `bg` | nonText | 6.46 | 7.77 | Pass | Chevrons, dashes |
| `surface.neutral` | `bg` | nonText | 1.14 | 1.51 | Exempt (decorative) | Fill of a locked badge tile; the lock and the word "Locked" say it |
| `text.2` | `tint.pressed` | nonText | 5.33 | 5.48 | Pass | "+20 pending" and the syncing clock on a pressed pill |
| `primary` | `tint.pressed` | nonText | 3.51 | 5.26 | Pass | Coin and flame on a pressed pill |
| `primary` | `surface.lavender` | nonText | 3.51 | 8.09 | Pass | Snowflake and frozen day in the streak strip |
| `text.2` | `surface.lavender` | nonText | 5.33 | 8.42 | Pass | Bar on a medium heatmap day |
| `accent.onInverse` | `surface.inverse` | nonText | 9.58 | 8.09 | Pass | Chip outline on a hero card |
| `onPrimary` | `primary.light` | nonText | 4.04 | 7.41 | Pass | Leaf on the coin |
| `ink` | `tint` | nonText | 14.44 | 11.07 | Pass | Milestone ticks on the goal bar; 2 dp "today" outline |
| `ink` | `bg` | nonText | 16.42 | 14.34 | Pass | 2 dp "today" outline |
| `error` | `bg` | nonText | 4.91 | 10.88 | Pass | Error border and icon |
| `error` | `surface.cool` | nonText | 4.70 | 9.98 | Pass | Error border and icon in dark |
| `tint` | `bg` | nonText | 1.13 | 1.29 | Exempt (decorative) | Empty tracks and rings, icon tiles, skeletons. Nothing is told by it alone: values are printed and labelled |
| `tint` | `surface.cool` | nonText | 1.08 | 1.18 | Exempt (decorative) | Empty tracks and rings inside a card. As above |
| `border.subtle` | `bg` | nonText | 1.24 | 1.98 | Exempt (decorative) | Hairline of an outlined card. Decorative |

One text pair fails AA: `error` on `tint`, 4.32 in the light theme. No token needs to change for it.

### 1.3 Colours drawn at part strength

**Day three (M12):** passed rings are now drawn at full strength, 3.44 to 3.91 in the light theme, so the three failing rows below are fixed.

| Mark | Against | Light | Dark | AA (3:1) | Note |
|---|---|---|---|---|---|
| MoneyRings, rings already passed: `primary.light` at 70% | the empty track (`tint`) | 2.30 | 4.80 | **Fail** | `direction-ac.md` §3.1 sets the 70%. The level is always in words beside the rings, so nothing is lost, but the rings are the picture of it. Fixed, M12 |
| The same | the Home card (`surface.cool`) | 2.44 | 5.37 | **Fail** | |
| The same | the screen (`bg`) | 2.50 | 5.68 | **Fail** | |
| `text.onInverse` on a pressed hero card (12% `tint`) | the blended fill | 12.01 | 11.08 | Pass | Text, 4.5 needed |
| `onDark.muted` on the same | | 7.53 | 8.42 | Pass | |
| `accent.onInverse` on the same | | 7.01 | 8.10 | Pass | |

## 2. Results by screen, in code

"Audited" means a test opens the screen at 200% text and reads the rendered tree as a screen reader would (`apps/mobile/src/core/testing/a11y-audit.ts`). It fails on: a control with no role or name; a set size under 48 with its hit area; "₹" digits or a short month where words are due; text that is cut or doesn't grow; anything hidden from only one screen reader. What an existing test pins (§5) is listed in that test file as known.

| Area | Screens audited | Also tested | Test file |
|---|---|---|---|
| Shell, UI kit | P-SystemGate | Loading said once, and only by the screen in front; focus ring on every control; sheets close with VoiceOver's escape; errors announced with an icon | `core/shell/a11y.test.tsx`, `packages/ui/test/a11y.test.tsx` |
| Intro, sign-in, quiz, reveal, plan, Home | P-Intro, P-Welcome, P-Phone, P-Consent, P-Name, P-Quiz1–5, P-Reveal, P-HowCalc, P-Plan, P-PlanInputs, P-Level, P-LevelUp, P-Home, P-Setup, P-FirstSpend (on Home), P-NotifPrime, P-AnalyticsCard, P-AddSheet | P-OTP countdown in seconds; focus goes to the first field in error; the quiz total is said once typing stops; reading order of P-Home, P-Consent, P-Quiz2, P-Reveal; landscape | `features/home/a11y.test.tsx` |
| Spends, bills, message, statements | P-Spends, P-CyclePicker, P-EntryList, P-Entry, P-Balance, P-Bills, P-BillEdit, P-VoiceText, P-StmtUpload, P-StmtPattern, P-StmtReview | Errors and load failures announced; Mark paid and Skip name their bill; reflow; reading order of P-Entry; landscape | `features/spends/a11y.test.tsx` |
| Goals | P-Goals, P-GoalDetail, P-GoalEdit, P-Deposit, the milestone sheet | The new date and pace are said after −/+; visible field labels; reflow; landscape | `features/goals/a11y.test.tsx` |
| Insights | P-Insights, P-Bucket, P-CategoryMap, P-DayMap (map and list), P-MoneyType, P-MoneyTypeReveal, P-Grade, P-MonthlyRead (every card), P-Share | Load failures announced; a category row says whether it is open; reflow; reading order of P-DayMap and P-MonthlyRead; landscape | `features/insights/a11y.test.tsx` |
| Rewards, check-in, EMI | P-Rewards, P-BadgeSheet, P-FreezeSheet, streak sheet, P-CoinHistory, P-Themes, P-CheckIn (every card), P-EMI | Use and Buy name their theme; failed purchases announced; the EMI is said once inputs settle; reflow; landscape | `features/rewards/a11y.test.tsx` |
| You | P-You, profile, phone change, P-Reminders and its times, P-Privacy, P-Export, P-Delete, P-Help, article, P-Legal, licences, P-Referral | A sent code is announced; the wait is in seconds; Delete names its statement; the chosen time has a check; reflow; landscape | `features/you/a11y.test.tsx` |

Not audited: P-RootWarning, P-Plus and P-PlusActive (not built); P-Splash's loading and retry view (not built); P-Share's picture (its text size is capped on purpose, `accessibility.md` §7). The invite sheet is made only of audited kit parts and has no audit test of its own.

### 2.1 Screens added in batch 9

Audited on 2026-12-24 at 200% text against the plan's checks for role, name, order, focus, announcements, 48 dp targets, contrast and text size. Test file: `features/new-screens-a11y.test.tsx`.

| ID | Screen or part | Result |
|---|---|---|
| A1–A3 | Provisional chip and P-HowCalc, on P-Home, P-Reveal, P-Plan and P-Level | **Failed on P-Home, fixed.** The chip was inside the level card, which is one button, so VoiceOver never reached it. They are now side by side. The other screens pass |
| A7 | P-Share, identity card, and Share on P-Reveal | **Failed, fixed.** "Not ready" wasn't announced on iOS, and the card's label had two full stops |
| B3 | P-Phone titles | Pass. The title is the heading, and it changes with the way in |
| B4 | P-Phone offline | Pass. The reason is announced, and Send says it is off |
| C2 | "Set up" card on P-Spends | Pass |
| C3 | Statement salary confirm sheet | Pass. Cancel returns to its switch (§2.2) |
| C4 | "Add your spends by hand" on P-StmtUpload | Pass |
| C6 | EMI prompt on P-Bills | Pass |
| C7 | "Needs internet" on P-Setup, P-Balance, P-StmtUpload | **Failed, fixed.** It was plain text, so nobody heard it appear |
| D1 | Emergency fund start card's target | Pass. The amount is in words |
| D2 | "Goal Achiever" on achieved goals | **Stopped** (§5). It is read, but as a second stop before the row |
| D3 | P-LevelUp after a deposit | Pass. It starts on its words, and Done is always there |
| D4 | Provisional chip on the emergency fund suggestion | Pass. The chip is its own button |

**Contrast:** every text and icon pair these screens draw was read from the rendered tree in both themes. All pass. The lowest in light is `error` on `bg` at 4.91, and in dark `text.3` on `surface.cool` at 7.12. All are declared pairs.

### 2.2 What a phone would catch, as far as code goes

**Focus return.** Closing a sheet or a modal screen left focus to the phone, which usually sends it to the top. The kit now remembers the control that was pressed and gives focus back to it. If the way out leads to another screen, focus stays there. `core/shell/return-focus.test.tsx` (39 tests) opens and closes every sheet that a control opens (but not "Here's what changed", which always leads to another screen), and these modal screens: cycles, balance, an entry, several spends, sign-in, the quiz and the check-in. The monthly read, the reveal and P-LevelUp have their own tests since day three, which found that focus was still lost when a modal screen closed by its own button (§3.2). `packages/ui/test/returnFocus.test.tsx` covers the mechanism. The waits, 100 ms after a sheet and 600 ms after a screen, are **Proposed** until a phone confirms them.

A sheet that opens by itself (reminders, analytics, a milestone) has no opener. Focus goes back to the last control pressed on that screen, if there was one.

**Reduce Motion.** Each component that animates now has a test for it. In the app, a new file that runs its own animation fails a test until it is added to the list.

| Component | Test |
|---|---|
| Button, IconButton, Card, Chip, SegmentedControl, BottomSheet, Toast, AnimatedRows, Crossfade, Loaded, ProgressFill, StepProgress, field error, ListeningRing, quiz step | `packages/ui/test/motion.test.tsx`, `Button.press.test.tsx` |
| Skeleton, MoneyRings, Lottie, ArtImage, Slider | Their own files in `packages/ui/test` |
| Medallion, quiz step on screen | `features/motion.test.tsx` |
| P-LevelUp | `features/bridge/level-up.test.tsx` |
| Ladder, PlanBars, RevealChecklist, P-Intro, story cards, goal card, swipe row | `features/reduced-motion.test.tsx` (new) |

**Landscape:** each area's screens scroll to a control low on the page in a 740 × 360 window at 200% text. No layout reads the orientation.

**320 dp and split screen.** Every screen is laid out by a small test-only model of the layout (`core/testing/narrow.ts`) at 320 × 568, and at half that height with 200% text. It fails on anything past the side or the bottom that can't be scrolled to, and, at default text, on amounts cut in two. It uses the app font's letter widths, but it is a model, not a phone.

### 2.3 Screens added after day two

Audited on 2026-12-24 at 200% text, on its side, and at 320 dp. The rules are those of §2. Test file: `features/batch-9-screens-a11y.test.tsx`.

| ID | Screen or part | Result |
|---|---|---|
| C1 | Offline banner on the four tabs | Pass. It is said once, by the open tab only, whether the connection goes while the tab is open or before |
| C4 | Money type reveal opening over Insights | Pass. One heading, the type first; Close goes back to Insights |
| C5 | "Past months" on Insights, and the month picker | Pass, with M10 for the months in full |
| L3 | P-Spends in a past month | Pass, with M10. Its totals are read in words |
| C6 | A Grade badge | Pass |
| C11 | The card bill's question | Pass. The choice is named by its question, and Mark paid says it is off until it is answered |
| C9 | Investments chip on the entry list | **Failed, fixed.** With nothing under a filter, the line that says so appeared without being announced |
| F4 | Share on P-LevelUp and P-MonthlyRead | Pass, with the card each opens |
| F2 | "From your setup" and "From your quiz" | Pass. The caption comes straight after its own question |

### 2.4 Day four: every screen, one question at a time

All screens of screens.md that are built, in Jest. A model of the layout stands in for the phone, so §6 still applies.

| Question | How | Result |
|---|---|---|
| Is every control 48 × 48 dp? | Every screen and every UI kit story, 360 dp wide, default text | Two kit controls were smaller (§3.3); 0 now |
| Is text cut at the largest text? | The same, at Android's 200% and iOS's 312% | Six parts failed (§3.3). What is left is OQ-A |
| Does everything stand still with Reduce Motion on? | Every screen, every control pressed; 16 kit components with the setting turned on part-way | Nothing broke the rule. Tests were missing for the level card's chip and the kit |
| Is the reading order the design's? | The twelve busiest screens against `accessibility.md` §6 | All in order. The table lacked eight of them; added. One doc question, OQ-J |
| Is there enough contrast? | 272 nightly screenshots (Android on batch 9, iOS on main), both themes; and the colours of every screen's words in Jest | 0 pairs under 4.5:1, or 3:1 for large text. No token is wrong. 42 of the screenshots are blank: OQ-L |
| Are errors announced? | One test for each of 80 messages | "Needs internet" was silent on six screens (§3.3) |
| Does an external keyboard work? | Tab order and Enter on P-Phone, P-OTP, P-Quiz and P-Entry | Order right. Enter did nothing on three of them (§3.3) |

### 2.5 Day five: each column of screens.md

The same 72 rows, in Jest, so §6 still applies. What isn't in the docs is a question in that status file.

| Question | How | Result |
|---|---|---|
| Does each state show what the docs say? | `screen-states.test.tsx`, one check per state in the States column | Buttons that need the server could be pressed offline on 13 screens, some saved data disappeared, and four screens kept their skeleton or said nothing when a load failed. Fixed |
| Does each exit lead where the docs say? | `screen-exits.test.tsx`, and `screen-exits-extra.test.tsx` for the other way round | Two went to the wrong screen. Fixed |
| Does each route open from a link? | `screen-links.test.tsx`, cold start and push | All opened |
| Does Android's back do what the design says? | `android-back.test.tsx`, every screen | On P-Phone, the quiz and the intro it could move the screen underneath instead. Fixed |
| Where is focus after a save, a refused save, a refresh and a sync? | `focus-after-actions.test.tsx`, on the busiest screens | Lost on Home, and on the sheets that open as a screen. Fixed (§3.4) |
| Is there enough contrast on iPhone? | `contrast.mjs` on 136 iOS screenshots of batch 9 at `ad3cfb93`: 1,620 lines of text | 0 pairs under the line. 20 pictures are black: OQ-L |

`screen-snapshots-1.test.tsx` and `-2` keep an outline of every screen, in both themes at 100% and at the largest text, so a change to what a screen reader finds shows up in review.

## 3. What failed and was fixed

| Class | WCAG | Fix |
|---|---|---|
| Errors, load failures, offline notes and results were live regions only, which iOS doesn't have, or plain text | 4.1.3 | `StatusText` and `useAnnounce` |
| Errors told by colour alone | 1.4.1 | An icon beside every error |
| Short dates, "₹" digits and "0:27" read as written | 1.3.1, `accessibility.md` §4 | Spoken labels in full, in every place no existing test pins |
| Names that don't say what they act on ("Use", "Buy", "Delete data from this statement") | 2.4.6 | The object is in the name |
| No visible focus for keyboards and switches | 2.4.7 | A 2 dp ring in the kit's `Pressable`, used across the app |
| Rows squeezed or text cut at 200% | 1.4.4, 1.4.10 | `useReflow` puts the value underneath; no fixed line counts |
| Day map cells 44 high with no hit area | 2.5.8 and `accessibility.md` §8 | 48 with `hitSlop` |
| Expandable buttons that didn't say so; a heading swallowed by its group; content hidden on one platform only | 4.1.2, 1.3.1 | State, headings and hiding set on both platforms |
| `error` on `tint` at 4.32 while a destructive text button is pressed | 1.4.3 | `error.strong` while pressed |

Small visible changes that came with these: the error icon, the focus ring, a check beside the chosen reminder time, and visible "What are you saving for?" and "By when" labels on the goal form.

### 3.1 Day two

| What failed | WCAG | Fix |
|---|---|---|
| Home's Provisional chip couldn't be reached with VoiceOver | 1.3.1, 2.1.1, 4.1.2 | The card's button and the chip are side by side |
| "Needs internet" and "not ready" weren't announced | 4.1.3 | `StatusText` |
| Focus was lost when a sheet or a modal screen closed | 2.4.3 | §2.2 |
| Reduce Motion turned on part-way: the ladder and the plan bars played on, and intro and story cards came in again | 2.3.3 | They jump to the end |
| The swipe row read the setting only when the app started | 2.3.3 | It follows it live |
| "Do it later" in the quiz ran off the side at 200% text, on 360 dp phones too | 1.4.4, 1.4.10 | The row wraps |
| Long chips, "No spend today" and the EMI range ran off the side at 320 dp and 200% | 1.4.10 | They wrap |
| P-CheckIn in half a small screen at 200% text: no room was left for the card, so Next couldn't be reached. P-MonthlyRead: almost none | 1.4.4, 1.4.10 | In a very short window the header scrolls with the card |
| Weekday amounts on P-DayMap were cut ("₹1,1…") on phones up to 360 dp at default text | 1.4.4 | The chart scrolls sideways when its columns are too narrow |
| Story tiles stayed two across at large text, against `accessibility.md` §7 | 1.4.4 | One across |

### 3.2 Day three

M10 to M20 were approved by the owner (conflict log 107). The last four rows were found while building them.

| What failed | WCAG | Fix |
|---|---|---|
| Short months and "₹" digits in the spoken labels that existing tests pinned (M10) | 1.3.1, `accessibility.md` §4 | Read in full. What is on screen is the same |
| P-DayMap opened on the calendar at large text (M11) | 1.4.4, `accessibility.md` §7 | It opens as the list. The calendar can still be chosen |
| Passed rings under 3:1 (M12) | 1.4.11 | Full strength |
| Focus ring at 2.72:1 on hero cards (M13) | 1.4.11, 2.4.7 | `accent.onInverse` inside them |
| A toast went while it was being touched (M16) | 2.2.1 | It waits, then has its full time again |
| P-Consent gave the reason after the disabled button (M19) | 1.3.2, 3.3.2 | The hint is above Continue and names the three ticks. Its wording is **Proposed** |
| No way to try again on two load errors (M20) | Usability; no criterion | "Try again" on P-GoalDetail and P-You |
| Nothing was said when a filter emptied the entry list | 4.1.3 | `StatusText` |
| Focus wasn't given back when a modal screen closed by its own button, or when one modal opened over another | 2.4.3 | Both give it back |
| Undo and Close on a toast had no focus ring | 2.4.7 | They have one |
| "₹50,000, paid on day 1" lost its comma when spoken | None | The pause is kept |

M15, M17 and M18 were already so in the app. They now have tests, and `accessibility.md` agrees with them.

### 3.3 Day four

| What failed | WCAG | Fix |
|---|---|---|
| A text field took taps over 43 dp of its 56 dp frame | 2.5.8 and `accessibility.md` §8 | The input fills the frame. The look is the same |
| Chips with one character were 43 dp wide | As above | `hitSlop` of 3 on each side |
| At the largest text: heatmap days, the chips on Home and Rewards, "Waiting to sync" and the day map's legend were cut or ran off | 1.4.4 | They grow or wrap, at large text only |
| "Needs internet" wasn't announced on P-Bills, P-Goals, P-GoalDetail, P-Rewards, P-Themes and P-PlanInputs | 4.1.3 | `StatusText`, which looks the same |
| Enter on a keyboard didn't submit on P-OTP, P-Quiz and P-Entry | Usability; 2.1.1 was met through the buttons | Enter in the last box does what the button does |
| Enter on P-Phone sent a second code while the first was on its way | None | It waits |

### 3.4 Day five

| What failed | WCAG | Fix |
|---|---|---|
| After anything opened from Home's money card or "+", focus had nowhere to go back to: both were taken off the screen while a sheet covered them | 2.4.3 | They stay while Home is the selected tab |
| P-BillEdit, P-Deposit, P-MoneyType, P-Share and P-ProfileEdit didn't return focus to what opened them | 2.4.3 | They do now, like the other sheets |
| A refused save on P-Entry, P-Balance, P-BillEdit, P-GoalEdit, P-Deposit and P-ProfileEdit left focus on the button | 3.3.1, and `accessibility.md` §3.4 | Focus goes to the first box in error. A row of chips can't take it yet (A13 in the status file) |

## 4. The sweep

`e2e/sweeps/a11y.mjs` now also fails on `ios-silent`, `silent-error`, `silent-skeleton`, `colour-only`, `text-scale`, `cut-text`, `hidden-one-platform` and `no-focus-ring`. On `ws9/batch-8` at `34d07c3` it reports 147 findings; on the last branch, 0. It exits 1 on any finding, so it can only merge after the six area branches.

It reads source, not screens. It can't tell whether a name is a good one, and `ios-silent` is satisfied by any announcement in the same file.

**Day two:** a new rule, `nested`, fails on a control inside a pressable `Card`. On `ws9/batch-9` before the fixes the sweep had 0 findings without it and found Home's chip with it. On the merge of the four day-two branches it reports 0.

## 5. Fixes that existing tests block

The owner approved most of these (M10, M11, M15), and they are fixed (§3.2). Two are left:

| What stays wrong | Pinned by |
|---|---|
| "+91" is its own stop instead of part of the phone field's name | `packages/ui` `TextField.test` |
| An achieved goal is two stops, "Goal Achiever" and then its row, against `accessibility.md` §3.2 rule 1 (OQ-B) | `goals.test`, and the nightly flow `prd-gap/05-achieved-goal.yaml` |

Two smaller limits: touching a toast reads its amount in digits, though its announcement is in words; and P-VoiceText's "before last cycle" error has no test, because the reader can't produce it today.

## 6. Needs a device

None of these is passed. They run in the plan's passes A–F.

- TalkBack and VoiceOver on every screen: the real spoken output, the order, and that announcements aren't talked over.
- Focus landing on a new screen's or sheet's heading, and returning when a sheet closes, including whether the two waits in §2.2 are right, and with a keyboard.
- Rows reflowing without clipping at 200% on real fonts, and at iOS's largest sizes. The 320 dp check is a model of the layout, not the pixels.
- Landscape on phones with a notch, and with the keyboard open.
- Focus rings and order with a keyboard, Switch Access and Full Keyboard Access.
- Accessibility Scanner, Accessibility Inspector, and the greyscale review.
- Reduce Motion and haptics off in the hand; frame rate with TalkBack on the low-end phone.
- Pronunciation of Hinglish lines and Indian amounts by each voice.

## 7. Owner questions, recommendation first

OQ-J to OQ-N are new on day four. OQ-1 to OQ-11 were M10–M20 in the [owner decisions of 2026-12-24](../business/owner-decisions-2026-12-24.md). They were approved and are built (§3.2). These are open:

| # | Recommendation | Why |
|---|---|---|
| OQ-A | Shrink the biggest amounts just enough to stay on one line, at large text only | At 200% text a number like "₹12,345" is wider than its card on an ordinary 360 dp phone and breaks in two, so it can be misread. The full list from day four is in the [status file](../plans/status/lane-A-2026-12-25.md). `accessibility.md` §7 says amounts wrap, which doesn't help one long number |
| OQ-B | Make an achieved goal one stop, with "Goal Achiever" in its label, and change the test and the flow in §5 | `accessibility.md` §3.2 rule 1: one row, one stop |
| OQ-C | Open the day map as a list on screens narrower than 360 dp too | Seven 48 dp days need 332 dp. At 320 dp about 6 dp of the first and last columns is cut |
| OQ-D | Keep whole amounts on the weekday chart, and correct `interaction-pass.md`, which asks for "₹12.8K" | The engine's short form starts at ₹1 lakh, so the two disagree. The chart no longer cuts them |
| OQ-E | Run the [device checklist](accessibility-device-checklist.md) §3 on one Android phone and one iPhone before the release candidate | It takes a few minutes and settles the two Proposed waits of §2.2 |
| OQ-F | Approve P-Consent's hint: "Tick all three to continue: I'm 18 or older, the Terms of Use, and account messages." | M19 asked for the three names; the words are Proposed |
| OQ-G | Keep toasts without a button at 4 seconds with a screen reader on, and drop the Proposed "longer" from `accessibility.md` | Their words are announced, nothing needs doing before they go, and touching one now holds it. No longer time was ever decided |
| OQ-H | Move the 18 pairs of `packages/ui/test/pairs.test.tsx` into `packages/design-tokens/src/pairs.ts` | One list instead of two. No colour changes |
| OQ-I | Decide what an empty Income or Investments filter says; "No spends here this cycle." is about spends | The line is now read aloud, so the mismatch is heard too |
| OQ-J | Correct `accessibility.md` §6: P-Entry's Close comes after the title, not last | On the screen it is beside the title, and it is read where it is seen. The same correction was made for P-MonthlyRead (M17) |
| OQ-K | Keep Enter in P-Entry's amount from saving; only Enter in "What was it?" saves | Android's own keyboard sends the same key for ✓. People press it to put the keyboard away, and that would save the spend before its category is checked |
| OQ-L | Block screenshots in `OtpForm` only once a code has been sent | PRD §3.7 blocks the code step. The form blocks from its first step, and P-PhoneChange stays open under the screens that follow it in the screenshot pass. So ten screens from P-PhoneChange to P-EMI are black in every nightly, on both phones and in both themes, and the owner's device check can't see them |
| OQ-M | Draw a disabled control as one picture on Android, so 0.38 fades it once | Android fades the label again over its faded button: "Save" is 1.26:1 there and 2.27:1 on iPhone. Disabled controls are exempt from contrast, but the design says the 0.38 is for the whole control. It needs a look on a phone |
| OQ-N | Give P-FreezeSheet a load error, with the words Rewards uses | When its data doesn't load, its button is off and nothing says why |
