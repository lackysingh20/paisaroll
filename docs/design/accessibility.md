# Accessibility

> **Status:** v0.1, 2026-12-06. The accessibility standard for the PaisaRoll app, how each rule maps to components and screens, and the test procedure and acceptance checklist for gate G3. WS3 builds accessible components, WS7 and WS8 build accessible screens, and WS9 runs the G3 audit (Plan §5.8, §10). Components are specified in [components.md](components.md); colours and contrast in [brand-and-tokens.md](brand-and-tokens.md); motion and haptics in [motion-haptics.md](motion-haptics.md).

> **Updated (2026-12-23):** the bridge scene is retired; the money level is `MoneyRings` ([direction-ac.md](direction-ac.md) §3.1, conflict-log 104). The words-only label rules are unchanged.

**How sources are cited.** Research claims link to URLs from [research.md](research.md). WCAG success criteria link to the W3C *Understanding WCAG 2.2* pages, the standard the plan adopts (Plan §5.6). *Plan* = `docs/plans/master-plan.md`; *PRD* = `docs/product/prd-v1.md`; *Screens* = `docs/product/screens.md` (P-… IDs); *Copy* = `docs/product/copy-style.md`; *BRD* = `Shugyo-BRD.pdf`; *WS3 code* = branch `ws3/mobile-foundation`, read 2026-12-06. **Proposed — needs sign-off** marks a gap the sources don't settle.

---

## 1. Standard and scope

| Item | Requirement | Source |
|---|---|---|
| Standard | **WCAG 2.2 AA in both themes**, applied to the native app | Plan §5.6; PRD §3.3 |
| Platform guidance | Apple accessibility HIG and Android accessibility guidance | [Apple][apple-a11y]; [Android][android-a11y] |
| Beyond AA | Reduce Motion honoured (WCAG 2.3.3 is AAA; Apple asks for it); 48dp targets everywhere (stricter than 2.5.8); text to 200% | Plan §5.1 rule 11; research.md §A.12 |
| Product rules that are also accessibility rules | Every amount read as words; colour never the only signal; no numeric score in any label; no motion-only meaning | Plan §5.6, §3 rule 1; PRD §3.1 R1, §3.3 |
| Superseded | BRD §18.3's 44px targets and 1.3× font scale, and the "one page, no scroll" layout rule | PRD §3.3 rule 3, §15 P1 |
| Scope | All 72 app screens in Screens §1–10. The admin console (A-01 … A-11) and web pages (W-01 … W-03) are out of scope here | Screens |

## 2. WCAG 2.2 AA checklist

"Components" refers to components.md numbers and names. Every row is checked in light and dark.

### 2.1 Perceivable

| SC | Level | What it means in PaisaRoll | Components | Screens to check first | How to test |
|---|---|---|---|---|---|
| [1.1.1 Non-text content][sc-111] | A | Every meaningful image, icon and chart has a text alternative; decorative art is hidden. The money rings and the ladder get words-only labels | IconButton, MoneyRings, Ladder, PlanBar, BarChart, Heatmap, BadgeArt (hidden; the tile's text carries the name), EmptyState art, ShareCard preview | P-Home, P-Level, P-Reveal, P-DayMap | Screen reader sweep; Accessibility Scanner / Inspector "missing label" |
| 1.2.x Time-based media | A/AA | Not applicable: no audio or video in V1 | — | — | — |
| [1.3.1 Info and relationships][sc-131] | A | Headings marked as headings; chip groups carry the question; labels tied to fields; list rows grouped into one element | Header, Chip, TextField, AmountInput, ListRow, Card | P-Quiz1–5, P-Consent, P-Spends | Navigate by headings; check each field reads its label |
| [1.3.2 Meaningful sequence][sc-132] | A | Reading order follows the visual order (§6) | All | P-Home, P-Reveal, P-Entry | Swipe through with TalkBack and VoiceOver |
| [1.3.3 Sensory characteristics][sc-133] | A | Instructions never rely on shape, colour or position alone ("tap the purple button") | Copy | All | Copy review against Copy §9 |
| [1.3.4 Orientation][sc-134] | AA | Portrait and landscape both supported (owner, 2026-12-07; conflict-log 65). WS3 removes the `"orientation": "portrait"` lock; layouts already scroll for 200% text. The ShareCard image stays a fixed portrait canvas, which is content, not the app's orientation | All screens | All screens | Rotate on every screen in the QA pass; full-screen flows (quiz, reveal, monthly read, check-in) in landscape |
| [1.3.5 Identify input purpose][sc-135] | AA | Phone, name, email and one-time code fields declare their purpose for autofill | TextField, OTPField | P-Phone, P-Name, P-OTP, P-ProfileEdit | Autofill offers the right values |
| [1.4.1 Use of colour][sc-141] | A | Selected chips show a check; errors have an icon and words; heatmap bands have patterns and labels; the ladder says "You're here"; badges say "Locked" | Chip, TextField, Heatmap, Ladder, Badge, PlanBar, ListRow (status) | P-Quiz3, P-DayMap, P-Reveal, P-Rewards | Greyscale filter review (§14) |
| 1.4.2 Audio control | A | Not applicable: no audio | — | — | — |
| [1.4.3 Contrast (minimum)][sc-143] | AA | 4.5:1 for normal text, 3:1 for large text, in both themes. Only declared token pairs are used | All | All | `packages/design-tokens` contrast tests in CI; spot checks with a contrast tool |
| [1.4.4 Resize text][sc-144] | AA | Text scales to 200% without loss; font scaling is never turned off except on the share image | Text, all | All | §7 procedure |
| [1.4.5 Images of text][sc-145] | AA | No text in art; all words are live text (Copy §10 rule 8). The share image is an image of text by purpose; its preview carries the same words as a label | ShareCard, StoryCard | P-Share, P-MonthlyRead | Visual review; art handoff checklist (art-direction.md §11) |
| [1.4.10 Reflow][sc-1410] | AA | At 200% text, content reflows into one column and scrolls vertically; no sideways scrolling except where a list alternative exists (the day map) | Screen, Ladder, PlanBar, Heatmap, InsightTile | P-Home, P-Reveal, P-DayMap, P-Insights | §7 procedure |
| [1.4.11 Non-text contrast][sc-1411] | AA | Control boundaries, slider tracks, focus rings and chart marks reach 3:1. Plan bars print their values, so segment colours don't need 3:1 between each other | Chip, TextField, AmountInput, Checkbox, PlanBar, Heatmap | P-Quiz1–5, P-Plan, P-DayMap | Contrast tests (non-text pairs); visual check |
| [1.4.12 Text spacing][sc-1412] | AA | Users can't change spacing in a native app, but containers never clip text that grows taller: no fixed heights on text | Text, Card, ListRow, Button | All | §7 procedure |
| [1.4.13 Content on hover or focus][sc-1413] | AA | No hover tooltips. Anything that appears on focus can be dismissed and stays while focused | Toast, BottomSheet | — | Keyboard pass (§14) |

### 2.2 Operable

| SC | Level | What it means in PaisaRoll | Components | Screens to check first | How to test |
|---|---|---|---|---|---|
| [2.1.1 Keyboard][sc-211] | A | Every action works with an external keyboard and switch access, without gestures | All interactive | P-Quiz1–5, P-OTP, P-Entry, P-You | Keyboard and Switch Access pass (§14) |
| [2.1.2 No keyboard trap][sc-212] | A | Focus can always leave a component; sheets close with Escape / Back | BottomSheet, ConfirmSheet | P-Entry, P-FreezeSheet | Keyboard pass |
| 2.1.4 Character key shortcuts | A | Not applicable: no single-key shortcuts | — | — | — |
| [2.2.1 Timing adjustable][sc-221] | A | Story cards never auto-advance (conflict-log 107, M16). Toasts stay at least 4s and wait while touched, then have their full time again (conflict-log 107, M16); lasting longer with a screen reader on is **Proposed**; a toast with an action ("Undo") stays 5s without a screen reader and, while one is on, stays until it is used or closed (conflict-log 102); nothing important lives only in a toast. The 5-minute OTP is a security limit with Resend available | StoryCard, Toast, OTPField | P-MonthlyRead, P-Intro, P-OTP | Screen reader pass; timer review |
| [2.2.2 Pause, stop, hide][sc-222] | A | The money rings' motion runs once and rests (the level-up within 2.2 s), so no pause control is needed; the skeleton pulse is a loading indicator and stops under Reduce Motion | MoneyRings, Skeleton, VoiceInputBar | P-Home, P-Level | Watch each scene; time it |
| [2.3.1 Three flashes][sc-231] | A | Nothing flashes more than three times a second, including celebrations | MoneyRings level-up glow, Lottie | P-LevelUp, P-Reveal | Visual review of P-LevelUp and the Lottie tick |
| 2.4.1 Bypass blocks | A | Native screens: headings let screen-reader users jump; no repeated web-style blocks | Header | — | Heading navigation |
| [2.4.2 Page titled][sc-242] | A | Every screen and sheet has a title that is announced on arrival | Header, BottomSheet | All | Screen reader pass |
| [2.4.3 Focus order][sc-243] | A | Focus moves in a logical order (§6); modals hold focus and return it to the trigger | All | P-Reveal, P-Entry, P-FreezeSheet | Screen reader and keyboard passes |
| [2.4.4 Link purpose][sc-244] | A | Link text says where it goes: "See all spends", not "See all" alone (or a label that adds it) | Button tertiary, ListRow | P-Spends, P-Reveal | Screen reader pass |
| 2.4.5 Multiple ways | AA | Met by the tab bar plus in-content links; no further work for a native app | TabBar | — | — |
| [2.4.6 Headings and labels][sc-246] | AA | Headings and labels describe the content ("Your monthly plan") | Header, TextField, Chip group | All | Review |
| [2.4.7 Focus visible][sc-247] | AA | A 2dp `primary` focus ring (offset 2), `accent.onInverse` for a control on a hero card or a toast (conflict-log 107, M13), on custom controls when a keyboard or switch is used | Button, Chip, Card, AmountInput | All | Keyboard pass |
| [2.4.11 Focus not obscured (minimum)][sc-2411] | AA | The focused element is never hidden by the add bar, a toast, the tab bar or the keyboard | Toast, VoiceInputBar, BottomSheet, TabBar | P-Home, P-Spends, P-Entry | Keyboard pass; 200% pass |
| [2.5.1 Pointer gestures][sc-251] | A | Swipes have tap alternatives: story Next/Back buttons, sheet Close, row actions in the edit sheet | StoryCard, BottomSheet, ListRow | P-MonthlyRead, P-Spends | Use buttons only |
| [2.5.2 Pointer cancellation][sc-252] | A | Actions fire on release (native `Pressable`) | All interactive | — | Press, drag off, release: nothing happens |
| [2.5.3 Label in name][sc-253] | A | The accessible name contains the visible label (WS3's `Button` uses the label as its name) | Button, Chip, ListRow | All | Voice Control / Voice Access by visible label |
| [2.5.4 Motion actuation][sc-254] | A | No shake or tilt actions | — | — | Review |
| [2.5.7 Dragging movements][sc-257] | AA | The slider track can be tapped and the amount can be typed; no drag-only action anywhere | AmountInput, BottomSheet | P-Quiz1–5, P-EMI | Set every amount without dragging |
| [2.5.8 Target size (minimum)][sc-258] | AA | Every target is at least 48 × 48 (above the 24px minimum); targets never overlap | All interactive | P-DayMap, P-Quiz1–5, P-Entry | Accessibility Scanner; measure in the inspector |

### 2.3 Understandable

| SC | Level | What it means in PaisaRoll | Components | Screens to check first | How to test |
|---|---|---|---|---|---|
| [3.1.1 Language of page][sc-311] | A | The app's language is English (India) so screen readers pick a suitable voice | App shell | All | Check the reading voice |
| [3.1.2 Language of parts][sc-312] | AA | Hinglish phrases in Latin script ("Salary aayi") are treated as part of Indian English, which WCAG's vernacular exception allows. When Hindi (Devanagari) arrives, those strings carry their own language (**Proposed**) | Copy | P-Intro, P-FirstSpend | Listen with TalkBack and VoiceOver (§14 pass A) |
| [3.2.1 On focus][sc-321] | A | Focus never changes screens or submits | All | — | Keyboard pass |
| [3.2.2 On input][sc-322] | A | Choosing a chip never moves to the next quiz step by itself; Next does | Chip, AmountInput | P-Quiz1–5 | Select each option |
| [3.2.3 Consistent navigation][sc-323] | AA | The four tabs keep their order; full-screen flows use the same header pattern | TabBar, Header | All | Review |
| [3.2.4 Consistent identification][sc-324] | AA | The same function has the same name and icon everywhere ("Add a spend") | IconButton, Button | P-Home, P-Spends | Review |
| [3.2.6 Consistent help][sc-326] | A | Help (WhatsApp, call 9am–9pm, FAQ) is always in the same place: P-You → Help, and the same link on error screens | ListRow | P-Help, P-SystemGate, error states | Review |
| [3.3.1 Error identification][sc-331] | A | Errors say what is wrong in text, next to the field, with an icon | TextField, AmountInput, OTPField | P-Phone, P-OTP, P-Entry, P-Quiz1 | Submit invalid data |
| [3.3.2 Labels or instructions][sc-332] | A | Visible labels above fields; "(optional)" where optional; a hint says why we ask | TextField, AmountInput | P-Quiz1–5, P-Name | Review |
| [3.3.3 Error suggestion][sc-333] | AA | Errors say how to fix it ("Enter a valid 10-digit mobile number", BRD §4.2; Copy §9.2) | TextField, OTPField | P-Phone, P-VoiceText | Submit invalid data |
| [3.3.4 Error prevention (legal, financial, data)][sc-334] | AA | Spending coins, deleting entries or goals, withdrawing consent and deleting the account are confirmed (ConfirmSheet) or reversible (Undo); deletion and export need a fresh OTP | ConfirmSheet, Toast (Undo), OTPField | P-FreezeSheet, P-Themes, P-Entry, P-GoalDetail, P-Privacy, P-Delete | Try each action; cancel; undo |
| [3.3.7 Redundant entry][sc-337] | A | Known answers are pre-filled and never asked twice (quiz → setup → plan inputs; invite code from the link) | AmountInput, TextField | P-Setup, P-PlanInputs, P-Name | Skip path and retake |
| [3.3.8 Accessible authentication (minimum)][sc-338] | AA | The one-time code fills itself (SMS Retriever on Android, `oneTimeCode` on iOS) and can be pasted, so no memory or transcription test is required | OTPField | P-OTP, P-PhoneChange, P-Export, P-Delete | Receive a code on each platform; paste a code |

### 2.4 Robust

| SC | Level | What it means in PaisaRoll | Components | Screens to check first | How to test |
|---|---|---|---|---|---|
| [4.1.2 Name, role, value][sc-412] | A | Every control exposes its role, name, state (selected, checked, disabled, busy, expanded) and value (slider, progress) | All interactive | All | Screen reader pass; inspector |
| [4.1.3 Status messages][sc-413] | AA | "Saved ₹250", sync status, coins earned, errors after submit, "Loading" and "Listening" are announced without moving focus | Toast, Skeleton, VoiceInputBar, TextField | P-Entry, P-VoiceText, P-Home | Screen reader pass |

(4.1.1 Parsing was removed in WCAG 2.2.)

## 3. Screen readers: TalkBack and VoiceOver

### 3.1 Semantics mapping

| Need | React Native | TalkBack | VoiceOver |
|---|---|---|---|
| Role | `accessibilityRole` (button, link for the documents on P-Consent, header, radio, checkbox, switch, adjustable, progressbar, tab, image) | Reads the role after the label | Reads the trait |
| Name | `accessibilityLabel`; amounts via `AmountText` | Label | Label |
| Extra help | `accessibilityHint`, short and only when the result isn't obvious | Read after a pause | Read after a pause (users can turn hints off) |
| State | `accessibilityState` (`selected`, `checked`, `disabled`, `busy`, `expanded`) | "Selected", "Checked", "Disabled" | "Selected", "Dimmed" |
| Value | `accessibilityValue` (`min`, `max`, `now`, `text`): sliders and progress use `text` in words | Reads the value | Reads the value; swipe up or down to adjust |
| Actions | `accessibilityActions` (`increment`, `decrement`, custom such as "Delete", "Edit") | Actions menu | Actions rotor |
| Grouping | `accessible` on the row container; children hidden | One stop per row | One stop per row |
| Hide decoration | `importantForAccessibility="no-hide-descendants"` (Android), `accessibilityElementsHidden` (iOS) | Skipped | Skipped |
| Modal | Focus trapped in the sheet; `accessibilityViewIsModal` (iOS) | Focus stays in the sheet | Focus stays in the sheet |
| Live region | `accessibilityLiveRegion="polite"` (Android) on a visible status element; `AccessibilityInfo.announceForAccessibility` where no element exists | Reads changes | Announcement |

### 3.2 Rules

1. One stop per list row: "Lunch, Food, 1:15 pm, two hundred fifty rupees spent" (components.md §11; amount wording per §4).
2. Labels never include the role ("button") or the gesture ("double tap to"); the system adds those.
3. Every screen has exactly one top heading, announced first on arrival.
4. Decorative art is hidden; meaningful drawings (the money rings, the ladder) have a words-only label.
5. No numeric score, rank, level number or "12 of 20" in any label or hint (Plan §3 rule 1; Copy §3 rule 6).
6. Disabled controls stay focusable where the reason matters, and the reason is visible text nearby ("Answer the question or choose Not sure to continue"; the P-Consent hint that names the three required ticks, PRD §5.4).
7. Pending server values say so: "420 coins, 20 pending" (PRD §6.2).

### 3.3 Announcements

| Event | Announced as | How |
|---|---|---|
| Spend saved | "Saved two hundred fifty rupees" | Toast as a polite live region |
| Several saved | "Saved 2 spends" | Toast |
| Offline save | "Saved. Waiting to sync" | Toast |
| Coins earned | "Plus 20 coins for a 7-day streak" | Toast |
| Submit error | The error text | Live region on the error line; focus moves to the first field in error |
| Needs internet, or a screen that didn't load | The line | `StatusText`: a live region on Android, an announcement on iOS |
| Loading | "Loading", once | WS3's `Skeleton` (busy, single label) |
| Voice | "Listening", then "Stopped" | Live region on the bar |
| Reveal checks | One announcement for all three checks | Then focus moves to the identity heading (motion-haptics.md §6.1) |
| Level-up | "You're now The Strategist." then the tagline | Focus on the heading |
| OTP resend | "You can resend the code now", once | Not every second of the countdown |

Prefer a visible element with a live region on Android over one-off announcements, and test both on every Android version in the device list (§14.1). `apps/mobile/src/features/errors-announced.test.tsx` has one test per error message.

### 3.4 Focus management

| Moment | Focus goes to |
|---|---|
| New screen | Its heading |
| P-Welcome with a banner (why the session ended) | The banner, the one exception to "its heading" (owner, 2026-12-20; conflict-log 85) |
| Quiz step change | The question heading, which includes "Step 2 of 5" (as the site's screen-reader text does) |
| Sheet opens | The sheet title, or the amount field on P-Entry (keypad open) |
| Sheet closes | The control that opened it |
| ConfirmSheet opens | The title; never the destructive button |
| Submit fails | The first field in error; a question answered with chips has no box, so its first chip |
| Reveal finishes or is skipped | The identity heading |
| Story card changes | The new card's heading |
| Toast appears | Focus doesn't move |

After an action it is the same: a save closes the sheet, so focus is back on what opened it, and data that arrives from a sync or a refresh moves nothing. `apps/mobile/src/features/focus-after-actions.test.tsx` checks this and the first field in error; `apps/mobile/src/core/shell/return-focus.test.tsx` checks closing without saving. A control that opens a sheet stays rendered under it, or there is nothing to go back to.

### 3.5 TalkBack specifics

- Test with the TalkBack version on each test device; navigate by headings and by controls.
- Custom actions appear in TalkBack's actions menu: put row actions (Edit, Delete) there as well as in the edit sheet.
- Long-press-only actions are not allowed; TalkBack users can long-press, but switch and keyboard users struggle.
- Check that `importantForAccessibility` hides art and that chip groups read the question once.
- Check "Remove animations" (motion-haptics.md §8) and font size plus display size together (§7).

### 3.6 VoiceOver specifics

- Use the rotor for headings and actions; the slider must respond to swipe up and down (adjustable role) one step at a time.
- Check `accessibilityViewIsModal` on every sheet: VoiceOver must not reach the screen behind.
- Check Bold Text (brand-and-tokens.md §4: the weight step is **Proposed**), Increase Contrast (brand-and-tokens.md §3.6, **Proposed**) and Reduce Transparency (the native bars handle it; Liquid Glass is used only there, Plan §5.3).
- The iOS tab bar is native: its large-text behaviour is the system's.

## 4. Amounts, numbers and dates read aloud

**Rule:** every amount is read as words (Plan §5.6; PRD §3.3 rule 4). WS3's `AmountText` sets the label from the engine's `amountToWords`, which uses the Indian system (thousand, lakh, crore) and the rounded rupee value. Screen readers don't read Indian digit grouping reliably across voices and languages, so the app supplies the words itself. A "₹" amount inside a sentence is covered too: `Text`, `useAnnounce`, `showToast` and field hints pass it through `spokenMoney` (`packages/ui`) unless the caller gives a label of its own.

| On screen | Engine `amountToWords` today | Copy §8 style | Notes |
|---|---|---|---|
| ₹0 | "zero rupees" | same | |
| ₹1 | "one rupee" | same | Singular |
| ₹250 | "two hundred fifty rupees" | "two hundred and fifty rupees" | Difference S7 |
| ₹50,000 | "fifty thousand rupees" | same | |
| ₹1,00,000 | "one lakh rupees" | same | Plan §5.6 example |
| ₹1,23,457 | "one lakh twenty-three thousand four hundred fifty-seven rupees" | "… four hundred and fifty-seven rupees" (Copy §8) | Difference S7 |
| ₹2,50,00,000 | "two crore fifty lakh rupees" | same | |
| −₹250 in a list | "minus two hundred fifty rupees" | Copy §8 prefers words in sentences | **Proposed:** the row label reads "… rupees spent" and passes the absolute amount, so lists never say "minus" |
| +₹1,000 income | "one thousand rupees" | — | **Proposed:** "… rupees received" |
| ₹1.2L, ₹25K (compact, chart axes and chips only) | Label uses the full amount | Copy §8: "Accessibility label always gives the full amount" | |
| ₹75 a day | "seventy-five rupees a day" | | The unit stays in words |
| ₹300–799 (a band) | "three hundred to seven hundred ninety-nine rupees" | | Ranges read "to" |
| 40% | "40 percent" | | Screen readers handle % |
| 12-day streak · 420 coins | Read as written | | Counts, not scores |
| 5 Dec · Sat 28 Nov | "5 December" · "Saturday 28 November" | | Labels expand abbreviations, everywhere (conflict-log 107, M10). The audit in `core/testing/a11y-audit.ts` fails on a short month or "₹" digits in anything read out |
| 1 – 30 Nov (cycle) | "1 to 30 November" | | |
| Resend in 0:24 | "24 seconds" | | Not re-announced each second |

**Difference S7 (components.md §0.6):** Copy §8 includes "and" ("four hundred and fifty-seven"); the engine leaves it out and reads negatives as "minus". The engine (WS1) and copy owners pick one; until then the engine's output ships, because it is the one in the code. Hindi words come later through the same function with a locale (**Proposed**).

## 5. Charts and visual data

Every chart has a visible title and an accessibility label in words (Plan §5.1 rule 10; [Apple charting][apple-charts]; PRD §3.3 rule 4).

| Visual | Text alternative |
|---|---|
| PlanBar | Group title as a heading; each row one element: "Emergency, seven thousand five hundred rupees a month". Plan vs actual: "Lifestyle: spent three thousand two hundred of five thousand rupees planned. Within plan." |
| BarChart | Title + summary ("Average spend by weekday. Highest on Saturday: one thousand one hundred fifty rupees"), then each bar as a list item |
| Heatmap | Each day a button: "Saturday 28 November: high spending day, one thousand four hundred twenty rupees. Opens that day's spends." No-spend and nothing-logged days say so. A **List view** shows the same data as a list and is the default at large text (components.md §22) |
| Ladder | A list labelled "Money levels: The Rookie, The Grinder, you're here, The Strategist, The Money Master, The High Roller."; each row is a button that reads its name (conflict-log 98; 107, M18; components.md §19) |
| MoneyRings | One image element, words only: "You are The Grinder. Next: build your emergency fund to one month's salary." (Plan §5.2). Never an arc, ring or plank count (direction-ac.md §2 rule 4) |
| GoalProgress | Progress bar with value text: "Saving for a new phone: forty percent. Six thousand of fifteen thousand rupees, by March." |
| StepProgress | Hidden; "Step 2 of 5" is in the question heading |
| StreakChip, CoinPill | "12-day streak. 2 streak freezes ready." · "420 coins. Opens rewards." |
| Badge | "7-Day Streak badge, earned 12 November." / "No-Spend Hero badge, locked. Mark 8 no-spend days in a cycle to earn it." |
| Report grade | The grade letter and its meaning in words ("Grade B: a little above your usual spending"); never the identity score (PRD §8.8) |

## 6. Focus order on key screens

Reading order follows the visual order. These sequences are the checks for the screen reader pass.

| Screen | Order |
|---|---|
| P-Quiz2 | Back · Do it later · heading "Step 2 of 5. Where does your money go?" · for each amount: label, hint, amount box, slider, Not sure · live spent/left line · Next |
| P-Reveal | (after the checks) identity heading · tagline · provisional chip and DIS-5 if shown · Ladder · personal reason · "Your monthly plan" heading and its rows · "What you might be missing" · 3 next steps · milestone · Save my plan · Share · Change my numbers · How we calculated this · DIS-1 |
| P-Home | Greeting heading · coin pill · streak chip · what changed · money card (left until salary first) · add bar (field, mic, add) · level card · next step · contextual card · insight · tab bar |
| P-Entry | Title "Add a spend" · amount (focused, keypad open) · What was it? · category group · date · Save · Close |
| P-MonthlyRead | Close (at the top; conflict-log 107, M17) · card heading, where focus starts · card content · Next · Back; last card: Done · Share |
| P-Consent | Heading · notice text · Terms and Privacy links · three ticks · hint · Continue |
| P-DayMap | Heading · List view toggle · legend · day cells week by week · facts · weekday bars |
| P-Plan | Heading · cycle · five plan rows (Essentials to Investing) · Monthly Roll card (all four amounts in one stop) · used · left now · Update your plan · How we calculated this · DIS-2, DIS-1 |
| P-Level | Rings (as one image, in words) · identity heading · tagline · Ladder · "What's stopping you" · next milestone · "Your next steps" and its steps · Change my numbers · How we calculated this · DIS-2, DIS-1 |
| P-Spends | Heading · cycle chip · Activity, Insights · left until salary, a day, updated, Edit · Income, Spent, Lifestyle left · goal card · add bar · "Upcoming bills" and its bills · "Recent" and its entries · tab bar |
| P-Insights | Heading · cycle chip · Activity, Insights · spent so far, against last month · "Your plan this month" and its five rows · "Monthly Roll": available, used, left · money type · "Worth knowing" · Day by day · Your month so far · Past months · Report card · DIS-1 |
| P-Goals | Heading · emergency fund, then Add money · each goal, then its Add money · New goal · Achieved · tab bar |
| P-GoalDetail | Goal's name heading · Close · progress · a month and a day · Add money · Take money out · "By when?": earlier, slider, later, Pick a date · Edit · Delete · "Money in and out" and its rows |
| P-Bills | Heading · Close · each unpaid bill by due date, then its Mark paid and Skip this month · Add a bill · "Paid this cycle" and its bills |
| P-You | Heading · name, number, email, Edit · "Your money" rows · "Habits" rows · "App" rows, Log out last · version · tab bar |

The other quiz steps follow P-Quiz2's order. `apps/mobile/src/features/reading-order.test.tsx` checks the twelve busiest screens (P-Quiz, P-Home, P-Plan, P-Level, P-Spends, P-Insights, P-Entry, P-Goals, P-GoalDetail, P-Bills, P-MonthlyRead and P-You) against this table.

### 6.1 External keyboard

Tab goes through a screen in the order above. Enter in the last box does what the button under it does:

| Screen | Enter |
|---|---|
| P-Phone | Sends the code; nothing while one is on its way |
| P-OTP | Tries six digits again (the sixth digit already sends them) |
| P-Quiz | In a step's last box, Next, once every question has an answer |
| P-Entry | In "What was it?", Save, or what is missing |
| P-Name, P-ProfileEdit | In the email, Continue or Save, or what is wrong |
| P-Consent | In the invite code, Continue, once the three required ticks are there |
| P-PhoneChange, P-Export, P-Delete | In the number, Send code; in the code, the button under it, once all six digits are there |
| P-Setup, P-Balance, P-Bills "Mark paid" | In the amount, the button under it, or what is missing |

In a box with more under it, Enter only leaves the box: Android's keyboard on the screen sends the same key for ✓, and that must not save half an answer. `apps/mobile/src/features/keyboard.test.tsx` checks the order and Enter; that focus really moves so is on the [device checklist](../qa/accessibility-device-checklist.md).

## 7. Text size up to 200%

| Rule | Detail | Source |
|---|---|---|
| Scaling stays on | WS3's `Text` never turns font scaling off; `maxFontSizeMultiplier` only on the share image | WS3 code; Plan §5.4; [RN Text][rn-text] |
| Screens scroll | WS3's `Screen` scrolls by default; the "one page, no scroll" rule is superseded | WS3 code; PRD §3.3 rule 3 |
| No fixed text heights | Containers grow with their text; `features/largest-text.test.tsx` checks every screen and UI kit story at Android's and iOS's largest text, `largest-text-states-*.test.tsx` every state of `screens.md`, where no words lie over others either | §2.1 (1.4.12) |
| Amounts never truncate | They wrap or the row stacks; never "₹1,0…" | WS3 `AmountText` comment |
| Layout switches at large sizes | PlanBar label above the bar (PRD §4.11); 2-up tiles → 1-up, except badges on P-Rewards, which stay two to a row (conflict-log 107, M15); balance stats stack (PRD §6.19); heatmap → list view; chips wrap | components.md |
| Copy room | Layouts allow at least 40% text expansion | Copy §10 rule 7 |

**Test sizes:** Android 14 or later at the largest font size (200%), plus the largest display size at default font; iOS at the accessibility text sizes. Confirm the scale on each device with `PixelRatio.getFontScale()` (at least 2.0 for the 200% pass). Above 200% (iOS's largest accessibility sizes) content must stay usable and scroll, though spacing may be tighter (**Proposed**).

## 8. Touch targets

- Minimum 48 × 48 on both platforms (`touchTarget` token); smaller visuals use `hitSlop` (WS3 `Chip`: 40 + 4 above and below, and 3 each side when its label is one character). A text field takes the tap over at least 48 of its height, not only on its words. `features/touch-targets.test.tsx` measures every screen and every UI kit story. Apple's minimum is 44pt and Android's 48dp ([Apple][apple-a11y]; [Android][android-a11y]); WCAG's AA minimum is 24px ([2.5.8][sc-258]).
- Adjacent targets never overlap; at least 8 between targets in chip groups.
- Heatmap cells: 44 visual + 4 gap = 48 hit area; 12 side padding on narrow phones (components.md §22).
- Links inside paragraphs are avoided: document links on P-Consent are separate rows (components.md §8).

## 9. Colour and contrast

- Only declared token pairs are used; each pair is tested in both themes in CI (`packages/design-tokens/src/pairs.ts`, WS3; brand-and-tokens.md §3.5–3.6). The destructive-button pairs (`onError` on `error` and `error.strong`) were added in contracts pass 2 (components.md §0.5 W12).
- Real screens are checked too: `apps/mobile/src/features/contrast.test.tsx` reads the colours of every screen's words in both themes, and `e2e/sweeps/contrast.mjs` measures them on the nightlies' screenshots (run by hand on the unzipped `screens-android` and `screens-ios` artifacts).
- Banned for small text: violet on lavender (3.5:1) and white on `primary.light` (4.05:1) (Plan §5.3; WS3 negative tests).
- Pastels are surfaces only; text on them is `ink` or `text.2` (Plan §5.3).
- Colour is never alone (§2.1, 1.4.1): checks on selected chips, icon + words for errors and status, heatmap patterns, "You're here" on the ladder, "Locked" on badges, plan bars with printed values.
- Charts never separate series by pastel colour alone: the pastels reach only 1.04–1.71:1 against each other (research.md §C).

## 10. Dark mode

- The theme follows the phone and switches live (D8; WS3 `ThemeProvider`); there is no in-app theme switch.
- Every screen, chart and illustration has a dark variant (PRD §3.2), audited separately in G3.
- No pure white text; elevation is shown with lighter surfaces, not shadows (research.md §C; WS3 `Card`).
- Liquid Glass appears only in the native iOS bars, never behind numbers or content (Plan §5.3; [NN/g][nng-glass]).
- Art passes on both `bg` values (art-direction.md §7).

## 11. Reduced motion

- Detected live by WS3's `useReduceMotion()` (motion-haptics.md §8.1).
- Movement becomes fades; the money rings show their last frame and new arcs fade in; nothing loops (motion-haptics.md §8.2).
- No meaning is carried by motion alone ([Apple accessibility][apple-a11y]; [WCAG 2.3.3][sc-233]; PRD §3.3 rule 6).
- P-Reveal and P-LevelUp use fades only (PRD §4.13 criterion 10).

## 12. Haptics off

- Every haptic can be switched off in P-You (motion-haptics.md §7.4); iOS Low Power Mode also silences them (research.md §E).
- Every haptic has a visible partner, and status haptics also have announced text (PRD §3.3 rule 7). Test every flow with haptics off and confirm nothing is lost.

## 13. Input, voice and authentication

- Voice entry always has a typed path; a denied microphone leaves typing working with "Turn on the microphone in settings" (PRD §6.9).
- Statement PDF passwords: show/hide toggle, hint "Usually your customer ID or date of birth" (BRD §11.5); the field is labelled as the file's password, never a net-banking password (Plan §3 rule 8).
- OTP: one field, autofill on both platforms, paste allowed, no per-second announcements (components.md §7). OTP screens block screenshots with `FLAG_SECURE` (PRD §3.7); check that TalkBack and VoiceOver still read them.
- Sessions: an expired session returns to P-Welcome with a plain message and keeps the quiz draft (PRD §4.2, §5.4 rule 6).

## 14. Test procedure

### 14.1 Devices

| Device | Why |
|---|---|
| Low-end Android phone on Android 8 (the minimum, PRD §3.4) | Performance with TalkBack on; oldest supported behaviour |
| Mid-range Android on Android 14 or later | 200% font size; TalkBack; "Remove animations" |
| iPhone on iOS 26 | VoiceOver; Liquid Glass bars; accessibility text sizes |
| The smallest-screen iPhone in the pool that runs the app | Narrow layout at large text |

WS9 picks the exact models (**Proposed**: the same low-end device as the performance budget, motion-haptics.md §11).

### 14.2 Tools

TalkBack · VoiceOver · Android Accessibility Scanner · Xcode Accessibility Inspector (audit) · Switch Access (Android) and Full Keyboard Access (iOS) with a Bluetooth keyboard · the system greyscale filter · `PixelRatio.getFontScale()` · CI contrast tests in `packages/design-tokens` · Maestro E2E flows (Plan §11), which find elements by accessibility label and so also catch missing labels.

### 14.3 Passes

Run every flow in the list below in each pass. Flows: intro → quiz → reveal; skip path; sign-in (phone, OTP, consent, name); setup; first spend; add spend, income and "No spend today"; voice/text; statement upload → review; bills; goals and deposits; insights and day map; check-in; monthly read → level-up → share; rewards (freeze and theme purchase); invite; You (reminders, haptics, privacy, export, delete, help); EMI calculator; offline add and sync.

| Pass | Set-up | Checks |
|---|---|---|
| A. Screen readers | TalkBack (mid-range Android) and VoiceOver (iPhone), default text, light theme | Every element reachable and named; order per §6; announcements per §3.3; amounts per §4; no scores; Hinglish lines listened to for pronunciation (**Proposed** check) |
| B. Large text + dark | 200% text on Android 14+ and iOS accessibility sizes; dark theme | No clipping, truncation or overlap; layouts switch per §7; targets intact; contrast in dark |
| C. Motion and haptics off | Reduce Motion / Remove animations on; haptics toggle off | motion-haptics.md §8.2 substitutions; nothing lost without haptics; no looping art |
| D. Keyboard and switch | Bluetooth keyboard with Full Keyboard Access (iOS) and Switch Access (Android) | Every action reachable; focus visible; no traps; sheets close; focus never hidden |
| E. Automated | Accessibility Scanner on every screen (Android); Inspector audit (iOS); CI contrast tests; greyscale screenshots of both themes | Zero unexplained findings; greyscale screens still readable |
| F. Low-end performance | Low-end Android with TalkBack on | Focus moves without lag; reveal and level-up stay within their timings |

### 14.4 Recording defects

Each defect records: success criterion, screen ID, component, device and OS, assistive technology and its settings, theme, steps, expected and actual, and a screen recording. Severity (**Proposed**): **Blocker** stops a task or breaks a product rule (a score in a label, an unlabelled control on a required path, a contrast failure on a primary amount); **Major** makes a task hard; **Minor** is friction. Results live in `docs/qa/` (owned by WS9, Plan §10).

## 15. G3 acceptance checklist

G3 = all flows plus an accessibility audit in both themes (Plan §5.8). WS9 runs it; the owner signs it off.

- [ ] Passes A–F (§14.3) completed on every device in §14.1, with recordings stored in `docs/qa/`.
- [ ] No open Blocker or Major defects; Minors have owners and dates.
- [ ] Every flow completed end to end with TalkBack and with VoiceOver.
- [ ] Every amount reads in words; no "minus" in spend lists if the §4 proposal is accepted; compact amounts read in full.
- [ ] No numeric score, rank, level number, or plank, arc or ring count in any visible text, label, hint, push or share card (Plan §3 rule 1).
- [ ] CI contrast tests green for every declared pair in both themes, including the destructive pairs.
- [ ] Greyscale review: every state still distinguishable (chips, errors, heatmap, ladder, badges).
- [ ] 200% text: no clipped, truncated or overlapping text on any screen; amounts intact.
- [ ] Every target ≥ 48 × 48 (Scanner clean; heatmap measured).
- [ ] Reduce Motion: fades only on P-Reveal and P-LevelUp; money rings fade only; nothing loops; live switching works.
- [ ] Haptics off: nothing lost; `celebrate` fires exactly once per reveal and level-up when on.
- [ ] Status messages (save, sync, coins, errors, loading, listening) announced without moving focus.
- [ ] Focus: lands on the heading of every new screen; sheets trap and return it; never on a destructive button first.
- [ ] OTP fills itself on Android and iOS and accepts paste; no per-second announcements.
- [ ] Sliders: every quiz amount can be set by typing or by tapping the track, without dragging.
- [ ] Dark mode screenshots of every screen reviewed.
- [ ] Landscape works on every screen (§16 item 1; conflict-log 65).

## 16. Open items

| # | Item | Status |
|---|---|---|
| 1 | Portrait lock vs WCAG 1.3.4 | Decided (owner, 2026-12-07): support landscape; WS3 removes the lock (conflict-log 65) |
| 2 | Amount words with or without "and"; "minus" vs "spent"/"received" in lists (§4; components.md §0.6 S7) | Engine (WS1) and copy owners |
| 3 | Toast timing (≥ 4s, longer with a screen reader) | **Proposed**; waiting while touched (conflict-log 107, M16) and the action-toast rule with a screen reader (conflict-log 102) are decided |
| 4 | Story cards never auto-advance | Decided (conflict-log 107, M16) |
| 5 | Hinglish pronunciation check with TalkBack and VoiceOver; language tagging when Hindi arrives | **Proposed** |
| 6 | Defect severities and the device models | **Proposed**; WS9 |
| 7 | iOS Bold Text weight step and Increase Contrast variants | **Proposed** (brand-and-tokens.md) |

[apple-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[android-a11y]: https://developer.android.com/guide/topics/ui/accessibility/apps
[apple-charts]: https://developer.apple.com/design/human-interface-guidelines/charting-data
[nng-glass]: https://www.nngroup.com/articles/liquid-glass/
[rn-text]: https://reactnative.dev/docs/text
[sc-111]: https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html
[sc-131]: https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html
[sc-132]: https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html
[sc-133]: https://www.w3.org/WAI/WCAG22/Understanding/sensory-characteristics.html
[sc-134]: https://www.w3.org/WAI/WCAG22/Understanding/orientation.html
[sc-135]: https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose.html
[sc-141]: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
[sc-143]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
[sc-144]: https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html
[sc-145]: https://www.w3.org/WAI/WCAG22/Understanding/images-of-text.html
[sc-1410]: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
[sc-1411]: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
[sc-1412]: https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html
[sc-1413]: https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html
[sc-211]: https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html
[sc-212]: https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html
[sc-221]: https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html
[sc-222]: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
[sc-231]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[sc-233]: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
[sc-242]: https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html
[sc-243]: https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html
[sc-244]: https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html
[sc-246]: https://www.w3.org/WAI/WCAG22/Understanding/headings-and-labels.html
[sc-247]: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
[sc-2411]: https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
[sc-251]: https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html
[sc-252]: https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html
[sc-253]: https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html
[sc-254]: https://www.w3.org/WAI/WCAG22/Understanding/motion-actuation.html
[sc-257]: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
[sc-258]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
[sc-311]: https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html
[sc-312]: https://www.w3.org/WAI/WCAG22/Understanding/language-of-parts.html
[sc-321]: https://www.w3.org/WAI/WCAG22/Understanding/on-focus.html
[sc-322]: https://www.w3.org/WAI/WCAG22/Understanding/on-input.html
[sc-323]: https://www.w3.org/WAI/WCAG22/Understanding/consistent-navigation.html
[sc-324]: https://www.w3.org/WAI/WCAG22/Understanding/consistent-identification.html
[sc-326]: https://www.w3.org/WAI/WCAG22/Understanding/consistent-help.html
[sc-331]: https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html
[sc-332]: https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html
[sc-333]: https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html
[sc-334]: https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html
[sc-337]: https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html
[sc-338]: https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html
[sc-412]: https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html
[sc-413]: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
