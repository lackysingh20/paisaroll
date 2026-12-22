# Motion and haptics

> **Status:** v0.1, 2026-12-06. How things move and vibrate in the PaisaRoll app. Token values come from [brand-and-tokens.md](brand-and-tokens.md) and are already built in WS3's `packages/design-tokens` (`durations`, `easings`). Component-level motion is in [components.md](components.md); accessibility tests are in [accessibility.md](accessibility.md); the Rive contract is in [art-direction.md](art-direction.md).

**How sources are cited.** Research claims link to URLs from [research.md](research.md) (§E is the motion and haptics section). *Plan* = `docs/plans/master-plan.md`; *PRD* = `docs/product/prd-v1.md`; *Screens* = `docs/product/screens.md`; *Stack* = `docs/engineering/stack-research-2026-12.md`; *Site* = paisaroll.com files read on 2026-12-05; *WS3 code* = branch `ws3/mobile-foundation`, read 2026-12-06. **Proposed — needs sign-off** marks a gap the sources don't settle.

---

## 1. Principles

| # | Rule | Source |
|---|---|---|
| 1 | Motion explains a change (something arrived, left, grew or was saved). It never decorates a frequent action such as adding a spend or tapping a chip. | [Apple motion][apple-motion]; Plan §5.2 "Add spend" |
| 2 | Short by default: about 100ms for feedback, 200–300ms for sheets and screen changes, up to 400ms for large moves. Around 500ms an animation starts to feel like a drag. | [NN/g animation duration][nng-duration] |
| 3 | Durations above 400ms are only for moments the user watches rather than waits through: the reveal, a level-up and the monthly read. | Plan §5.5; [Material durations][flutter-durations] |
| 4 | Ease out when something enters, ease in when it leaves, never linear. | [NN/g animation duration][nng-duration]; [Material easing][flutter-easing] |
| 5 | Standard (calm) motion for everyday UI. Expressive motion only in hero moments: Google's own research warns that expressive motion may not suit a banking interface. | [Compose MotionScheme][motionscheme]; [Google expressive research][google-expressive] |
| 6 | Motion is never the only way something is said, and it can always be skipped or reduced. | [Apple accessibility][apple-a11y]; [WCAG 2.3.3][wcag-anim] |
| 7 | Celebrate saving habits, never spending. No confetti, coin showers or celebration for adding a spend. | Plan §5.7 #1; [CNBC on Robinhood][cnbc]; [Zerodha][zerodha] |
| 8 | Haptics use system patterns for their documented meanings, briefly, consistently and optionally, and never as the only signal. | [Apple playing haptics][apple-haptics]; [Android haptics][android-haptics]; Plan §5.5 |
| 9 | Test on low-end Android: most users are on mid- and low-end phones. | PRD §1; [Increment: Tez][increment] |

## 2. Duration tokens

Built as `durations` in `packages/design-tokens`. The Material band column shows where each token sits in Material's duration scale ([Flutter Durations][flutter-durations]).

| Token | ms | Material band | Use for | Examples |
|---|---|---|---|---|
| `micro` | 100 | short | Feedback on the element touched | Button press scale, chip fill, checkbox tick, border colour change |
| `short` | 200 | short | Small changes and every exit; all Reduce Motion fades | Toast in and out, crossfades, sheet exit, segmented indicator, error text, number change |
| `medium` | 300 | medium | Things that enter the screen; one plank building | Sheet enter, story card change, reveal lines, goal bar growth, plank build |
| `long` | 450 | long | Hero entrances and the one-time highlight | First monthly-read card, next-plank highlight, level-up heading |
| `xlong` | 700 | extra-long | Slow, quiet, repeating or sweeping motion | PlanBar wipe on the reveal; one half of the skeleton pulse; one half of the mic pulse |
| `hero` | 1000 | extra-long | Ceiling for a whole hero sequence step | All planks of a level-up; the identity scene entrance; the Rive celebrate |

**Exits are shorter than entrances** (a sheet enters over `medium`, leaves over `short`), so the user is never kept waiting by something going away.

## 3. Easing tokens

Built as `easings` (cubic-bezier control points) in `packages/design-tokens`.

| Token | Curve | Use for |
|---|---|---|
| `standard` | `cubic-bezier(0.2, 0, 0, 1)` | Elements that stay on screen and change: indicator slides, bars growing, crossfades, press feedback, skeleton pulse |
| `emphasizedDecelerate` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Things entering: sheets, toasts, reveal lines, story cards, badges |
| `emphasizedAccelerate` | `cubic-bezier(0.3, 0, 0.8, 0.15)` | Things leaving: sheet exit, toast exit |
| linear | Never | — |

Curves are from [Material's easing set][flutter-easing] (standard and emphasized decelerate are quoted in research.md §E). **Springs** are not in the token set. Motion the platform draws itself (native navigation push, native tabs, system sheets, the keyboard) keeps its system behaviour; the tokens apply to motion we draw.

## 4. Choosing motion

| Question | If yes |
|---|---|
| Is it a frequent action (save a spend, tap a chip, switch a tab)? | `micro` or `short`, no decorative motion (Plan §5.2) |
| Is something entering? | `emphasizedDecelerate`, usually `medium` |
| Is something leaving? | `emphasizedAccelerate`, `short` |
| Is the user waiting for a result? | Show the result first. Saving a spend responds within 400ms ([Doherty threshold][doherty]; PRD §3.4) |
| Is it the reveal, a level-up or the monthly read? | `long`, `xlong` or `hero` allowed; skippable; one success haptic where §7 says so |
| Does the motion carry meaning? | Say the same thing in text and in the accessibility label |

## 5. Interaction patterns

| Interaction | Motion | Tokens | Haptic | Reduce Motion |
|---|---|---|---|---|
| Button, IconButton, pressable Card | Scale to 0.97 and darker fill (Site `.btn:active`) | `micro`, `standard` | None | Fill change only (as built in WS3's `Button`) |
| Chip select | Fill crossfade, check appears | `micro` | `selection` | Instant |
| SegmentedControl | Selected pill slides | `short`, `standard` | `selection` | Crossfade, `short` |
| Tab change | Native tabs (system) | System | None | System |
| Screen push and pop | Native stack (system) | System | None | System |
| Quiz step (Next, Back) | Content crossfades with a 16dp shift in the direction of travel; focus moves to the question heading (**Proposed**) | `medium`, `emphasizedDecelerate` | None | Crossfade, `short` |
| BottomSheet and ConfirmSheet | Slide up with a scrim fade; slide down on exit | Enter `medium` `emphasizedDecelerate`; exit `short` `emphasizedAccelerate` | None on open | Fade in place, `short` |
| Keyboard | Sheet content follows the system keyboard animation | System | — | System |
| Toast | Rises 8dp and fades in; fades out | In `short` `emphasizedDecelerate`; out `short` `emphasizedAccelerate` | None of its own | Fade only |
| New entry saved (spend, income or investment) | The "Saved ₹250" Toast carries a Lottie tick, 24dp wide, that plays once and rests on its last frame. This is an exception to §1 rules 1 and 3 (**Proposed**; Lottie itself is allowed by conflict-log 97). No tick on "Saved. Waiting to sync", because the entry isn't on the server yet, nor on "Changes saved" (**Proposed**) | The file's own length, about 1.4s; the Toast as above | The save already had one (`spendSaved`) | Still: the finished tick, the animation's last frame |
| Skeleton | Opacity pulse 1 ↔ 0.5 (as built in WS3's `SkeletonBlock`); content replaces it with a crossfade | `xlong` each way, `standard`; crossfade `short` | None | Still block |
| Row added after a save | Fades in, height expands | `short` | The save already had one | Appears |
| Row deleted | Collapses; Undo toast | `short` | None | Removed at once |
| Number changes (₹ a day, coins, streak) | Old value crossfades to new. No rolling counters (**Proposed**: a rolling number can be read mid-roll) | `short` | None | Instant |
| Goal bar after a deposit | Grows from old to new | `medium`, `standard` | The deposit save (`spendSaved`) | Instant |
| PlanBar on P-Reveal | Bars wipe in when the plan section first appears (Site `levelquiz.css`: 0.7s wipe after 0.3s) | `xlong`, 300ms delay | None | No wipe |
| Field error | Border colour and error text fade in. No shake (**Proposed**: shaking is motion-only meaning) | `micro` / `short` | `error`, once per failed submit | Instant |
| Keyboard focus ring | Appears at once | — | None | Same |
| Mic listening | Soft pulse ring until listening stops | `xlong` each way, `standard` | None | Still ring + "Listening…" |
| Badge earned | Badge tile (direction-ac.md §3.7) scales from 0.8 to 1 and fades in, with a Toast | `medium`, `emphasizedDecelerate` | None under the plan's map (§7.2) | Fade, `short` |
| Story card change | Slides in the direction of travel | `medium`, `emphasizedDecelerate`; first card `long` | None | Crossfade, `short` |
| StepProgress | Segment fills | `short` | None | Instant |
| Coins earned | Toast only. No coin-burst or shower (**Proposed**: avoids casino-like imagery, research.md §F #13) | As Toast | None | As Toast |
| Streak extended | Count crossfades | `short` | The save already had one | Instant |

## 6. Hero moments

### 6.1 P-Reveal: staged checks, then the identity

PRD §4.4 and Plan §5.2 set the rules: real checks only (emergency fund, then insurance, then investing), ≤ 2s in total, tap anywhere to skip, no fake progress bar, exactly one success haptic. Showing work reassures, but must not turn into theatre ([Growth.design: labour perception][growth-labor]). The timeline below is **Proposed — needs sign-off**.

| Time (ms) | What happens | Tokens |
|---|---|---|
| 0 | Screen fades in on `bg` | `medium` |
| 300 | Line 1 "Checking your emergency fund…" enters (fade + 8dp rise) | `medium`, `emphasizedDecelerate` |
| 500 | Line 1 icon turns from ring to check | `short` |
| 750 | Line 2 (insurance) enters | `medium` |
| 950 | Line 2 check | `short` |
| 1200 | Line 3 (investing) enters | `medium` |
| 1400 | Line 3 check | `short` |
| 1600 | Checklist fades out | `short` |
| 1700–2000 | Identity heading, tagline and scene fade in; identity visible by 2000 | `medium`, `emphasizedDecelerate` |
| At the identity | **One success haptic** (`celebrate`) | — |
| After 2000 | Identity scene `play` (≤ 1000ms, then it settles); Ladder rungs light in order with a 70ms stagger, `medium` each (Site `.lq-ladder`) | `hero` ceiling |

- A check line ticks only when its real check has finished; if the engine is quicker than the timeline, the timeline still runs, but never longer than 2s.
- **Skip:** a tap anywhere, or the visible Skip button, jumps to the identity's final state (crossfade `short`). The success haptic plays once, when the identity appears, whether or not the user skipped.
- **Screen readers:** one polite announcement ("Checking your emergency fund, insurance and investing"), then focus moves to the identity heading. Lines are not announced one by one.
- **Reduce Motion:** lines fade without the rise, on the same timeline; the identity crossfades; the scene and the Ladder show their final state; PlanBar doesn't wipe. The haptic still plays (it is governed by the haptics toggle, not by Reduce Motion).

### 6.2 P-LevelUp

> **Updated (2026-12-23):** the level-up now fills rings instead of planks; its order and timings are in [direction-ac.md](direction-ac.md) §3.4 (conflict-log 104).

PRD §4.9: planks animate from the old stage to the new one (450–1000ms), then "You're now {identity}" with the tagline, one success haptic, a fade under Reduce Motion. Shown once per level change and **never for a level-down** (the I08 message is used instead, PRD §4.9). The build is **Proposed** as follows.

| Step | What happens | Tokens |
|---|---|---|
| 0 | Bridge shows the old plank count, still (`animateBuild = false`) | — |
| 300 | Heading "You're now The Strategist" + tagline fade in; focus moves to it | `long`, `emphasizedDecelerate` |
| 600 | `animateBuild = true`; the app raises `planks` one at a time, every 70ms; each new plank plays its 300ms build in the art | `medium` per plank |
| Build end | All new planks are in place within `hero` (1000ms) of the first. For big jumps the 70ms stagger shrinks so the total stays within 1000ms (Rookie → High Roller is 18 planks: about 41ms apart) | `hero` ceiling |
| Same moment | `celebrate` trigger + **one success haptic**. The art's peak lands within 150ms of the trigger so the haptic matches what is seen ([Apple playing haptics][apple-haptics]) | — |
| +450 | The next-plank highlight fades in once, then stays still | `long` |

- **Skip:** a tap jumps to the final state; the haptic plays once if it hasn't yet.
- **Reduce Motion:** `animateBuild` stays false and the new plank count is set in one step; the heading crossfades; the celebrate shows a still proud pose (`reduceMotion = true`); the haptic still plays.
- **Screen readers:** "You're now The Strategist. {tagline}. Your bridge grew." Words only; no plank count (Plan §3 rule 1).

### 6.3 Bridge on P-Home and P-Level

| Situation | Behaviour |
|---|---|
| First paint | Home content first; the scene shows a still poster frame, then the Rive scene takes over in the same pose. No entrance animation on an ordinary open |
| Home gains focus | At most one short idle beat (≤ 2s), then the scene settles (**Proposed**). No loops ([Rive best practices][rive-bp]: let animations settle) |
| Next plank | `highlightNext` fades in once (`long`, 450ms), then stays still |
| Off-screen | Paused when Home loses focus, when the card scrolls out of view, when the app goes to the background and when the phone locks; resumes in its settled state and never replays the build ([Rive best practices][rive-bp]) |
| Obstacle changes after a recalculation | Crossfade between obstacle scenes, `medium` (Reduce Motion: `short` fade) |
| Rive fails to load or throws | Swap to the static fallback image for the stage (PRD §4.8; Plan §5.8), with the same caption and label; report to Sentry |

### 6.4 Story cards: P-MonthlyRead, P-Intro, P-CheckIn, P-MoneyTypeReveal

- First card enters over `long`, `emphasizedDecelerate`; card to card over `medium`, in the direction of travel.
- Swipe or tap to advance (PRD §4.2, §8.9). **No auto-advance (Proposed)**: nothing on these cards is timed, so there is nothing to pause ([WCAG 2.2.2][wcag-pause]).
- Wrap theme backgrounds are still images: no parallax.
- A level-up reached from the monthly read plays on P-LevelUp (§6.2), after Done.
- Reduce Motion: crossfades over `short`.

### 6.5 Moments without the success haptic

Under Plan §5.5 the success haptic belongs to the reveal and the level-up only, so it keeps its meaning. Badges, goal milestones, streak days, check-ins and coins earned get their visual and a Toast, but no success haptic. The owner confirmed this on 2026-12-07 (conflict-log 66); the PRD now matches.

## 7. Haptics

### 7.1 Rules

1. System patterns, used for their documented meanings, consistently and briefly ([Apple playing haptics][apple-haptics]).
2. Frequent events get very subtle feedback or none. Android's guidance: given a buzzy haptic or none, choose none ([Android haptics][android-haptics]).
3. Never the only signal. Every haptic goes with a visible change, and a status haptic also goes with text that screen readers announce (PRD §3.3 rule 7).
4. Optional: the in-app toggle switches all of them off (§7.4). iOS Low Power Mode also turns haptics off, so nothing may depend on them (research.md §E).

### 7.2 The haptics map

Built in WS3's `packages/ui` as `haptic(event)`. Anything not in this table has no haptic.

| Event (`haptic(…)`) | When | iOS (Expo Haptics) | Android (Expo Haptics) | Components |
|---|---|---|---|---|
| `selection` | A chip or segment changes | `selectionAsync()` | `performAndroidHapticsAsync(Segment_Tick)` | Chip, SegmentedControl, Not sure |
| `spendSaved` | A spend or income is saved on P-Entry or P-VoiceText (Plan §5.5); several voice items saved at once count as one save. Also a balance update, a goal deposit and the "No spend today" marker (**Proposed**, components.md §11) | `impactAsync(Light)` | `performAndroidHapticsAsync(Confirm)` | P-Entry, P-VoiceText, P-Deposit, P-Balance, P-AddSheet |
| `error` | A submit fails: wrong OTP, save failed, nothing understood | `notificationAsync(Error)` | `performAndroidHapticsAsync(Reject)` | OTPField, TextField, P-Entry, VoiceInputBar |
| `celebrate` | The identity appears on P-Reveal; a level-up | `notificationAsync(Success)` | `notificationAsync(Success)` | P-Reveal, P-LevelUp |

Map from Plan §5.5 and [Expo Haptics][expo-haptics]. The calls match WS3's `haptics.ts`. **Check on the low-end Android device** that `notificationAsync(Success)` feels short and crisp. If it buzzes, use `Confirm` for `celebrate` on Android (**Proposed**): Android prefers no haptic to a buzzy one, and `Confirm` is its pattern for a completed action.

`Confirm` and `Reject` need Android 11 (API 30); `Segment_Tick` needs Android 14 (API 34). Below those levels `haptic()` plays nothing rather than a substitute vibration (**Proposed**; [Android haptics principles][android-haptics]: no haptic beats a buzzy one).

### 7.3 Never a haptic

Scrolling · slider steps · typing and keypad presses (the system keyboard keeps its own) · tab changes · navigation · opening a sheet · story card changes · ordinary button presses · toasts · coins earned · streak extended · badges and goal milestones (under the plan's map, §6.5) · pull-to-refresh. Native controls (Switch, system pickers) keep whatever the system does.

### 7.4 The haptics toggle

| Item | Spec | Source |
|---|---|---|
| Where | P-You, a Switch row "Haptics" | Plan §3 G; Screens (P-You) |
| Default | On (as WS3's stub does today) — **Proposed — needs sign-off** | research.md §B: "Make haptics optional" |
| Storage | On the phone only, in the preferences store (`apps/mobile` `core/prefs`, MMKV), applied at launch. Kept through sign-out, because it belongs to the phone, not the account (**Proposed**) | WS3 code (`setHapticsEnabled`) |
| Effect | Immediate. Turning it on plays one `selection` as a preview (**Proposed**) | — |
| System settings | Never overridden. iOS silences haptics in Low Power Mode and when system haptics are off; Android applies its own vibration and touch-feedback settings | research.md §E |
| Analytics | `haptics_toggled` | PRD §10.10 |

### 7.5 Using `haptic()`

- Features call `haptic('spendSaved')` and so on; they never import `expo-haptics` directly (WS3 code comment; components.md §0.1). A lint rule to enforce this is **Proposed**.
- `haptic()` swallows failures, because haptics are optional (WS3 code).
- `celebrate` plays at most once per moment: P-Reveal and P-LevelUp keep a "played" flag for the moment, so skipping or re-rendering can't fire it twice.

## 8. Reduce Motion

### 8.1 Detection

- WS3's `useReduceMotion()` reads `AccessibilityInfo.isReduceMotionEnabled()` and listens for `reduceMotionChanged`, so it follows live changes. It assumes reduced motion until the first read, so nothing moves before the app knows. Reanimated's own `useReducedMotion` only reads the setting at app start, so it is not used on its own ([Reanimated docs][reanimated-rm]; research.md §E).
- iOS: Settings → Accessibility → Motion → Reduce Motion. Android: "Remove animations" in the accessibility settings. Check on the Android 8 test device what React Native reports, because older Android versions place this setting differently.
- Pass the hook's value into every animation and every Rive View Model (`reduceMotion`), rather than relying on library defaults.

### 8.2 What changes

With Reduce Motion on: fades instead of slides or zooms, no blur animations ([Apple accessibility][apple-a11y]; [WCAG 2.3.3][wcag-anim]).

| Pattern | Normal | Reduce Motion |
|---|---|---|
| Slides and zooms (sheets, story cards, quiz steps, toasts) | Movement + fade | Fade only, `short` |
| Press feedback | Scale 0.97 + fill | Fill only |
| Indicator slides | Slide | Crossfade |
| Bars growing, PlanBar wipe | Animated | Final state |
| Skeleton | Pulse | Still |
| Mic listening | Pulse | Still ring + "Listening…" |
| Reveal checklist | Rise + fade | Fade, same timing |
| Rive scenes (bridge, identity, ladder, character) | Full animation | `reduceMotion = true`: still poses, no idle beats; triggers show their end pose |
| Plank build | 70ms stagger | All at once |
| Lottie (if any is added) | Plays | Shows a meaningful still frame |
| Native transitions | System | System |
| Haptics | Per §7.2 | Unchanged (the haptics toggle governs them) |

Parallax and auto-scrolling are not used in either mode.

### 8.3 Live changes

When the setting changes while the app is open, running animations jump to their end state and every mounted Rive view gets the new `reduceMotion` value at once.

## 9. Rive in the app

| # | Rule | Source |
|---|---|---|
| 1 | Bind data through **View Models only**. State-machine inputs, events and text-run APIs are deprecated and throw from `@rive-app/react-native` 0.5.0 | Stack §1; Plan §5.8 |
| 2 | One wrapper inside BridgeScene and the identity and ladder components handles: loading with a still poster, binding the View Model, `isDark` from the theme, `reduceMotion` from the hook, pause and resume, failure → static fallback, and error reporting | Plan §5.8 (`<BridgeScene>` abstraction); PRD §4.8 |
| 3 | **Settle.** Every state machine comes to rest within 5s of its last trigger; no endless loops. This saves battery and means no pause control is needed ([WCAG 2.2.2][wcag-pause]) | [Rive best practices][rive-bp] |
| 4 | **Pause off-screen** and in the background; resume settled, without replaying entrances | [Rive best practices][rive-bp] |
| 5 | **Respect reduced motion** through the `reduceMotion` View Model property | [Rive best practices][rive-bp] |
| 6 | Timing contract: the app never waits for an event from the art (events are deprecated). Each animation's maximum duration is fixed in art-direction.md §6; the app times focus moves and haptics against it | Stack §1; art-direction.md §6 |
| 7 | Preload the identity file while the reveal checklist runs and the bridge file after sign-in. Preloading never lengthens the checklist (≤ 2s, PRD §3.4) | **Proposed** |
| 8 | Pin the runtime version exactly: it is pre-1.0, so each upgrade is tested on the low-end Android device first | Stack §1, §2 risks |
| 9 | Production `.riv` files come from a paid Rive plan: free-plan exports show a Rive splash screen (Stack cites the Cadet plan, $9 a seat) | Stack §1 |
| 10 | File-size budgets and the View Model contract checks are in art-direction.md §9 and §13 | Plan §5.8 |

## 10. Lottie

No Lottie file is commissioned for V1 (art-direction.md §4). Three free LottieFiles animations are in the app under conflict-log 97 and 100, credited in [asset-credits.md](asset-credits.md); only the saved-entry tick (§5) is used today. Every Lottie file follows these rules:

- No masks or mattes: they are Lottie's biggest performance cost on Android ([Lottie performance][lottie-perf]; Plan §5.5).
- Few layers, no embedded images, no endless loops; a still frame under Reduce Motion.
- At most 50KB, counted in the art budget (**Proposed**).
- Tested on the low-end Android device before merge.

## 11. Performance

1. Animations run on the UI thread: Reanimated 4 worklets, or React Native `Animated` with the native driver (as WS3's `SkeletonBlock` does). No per-frame JavaScript.
2. Animate `transform` and `opacity`. Animate layout (row height) only for single rows.
3. Skia charts and the day map are drawn once per data change, not per frame.
4. Taps during a transition are never lost: the transition finishes at once and the tap is handled.
5. Saving a spend closes the sheet and shows the toast within 400ms, even offline; syncing happens afterwards (PRD §3.4, §6.8).
6. Target: no visible dropped frames on the low-end Android test device during a sheet opening, the reveal and a level-up, also with TalkBack on. The device is chosen by WS9 (**Proposed**).

## 12. Test checklist

- [ ] Every pattern in §5 has a Storybook story, in both themes, with Reduce Motion on and off.
- [ ] P-Reveal: checklist ≤ 2000ms measured on device; skip works at any moment; exactly one `celebrate` call (dev log).
- [ ] P-LevelUp: the largest jump finishes its build within 1000ms; exactly one `celebrate`; never shown for a level-down.
- [ ] Haptics toggle off: no haptic anywhere (dev log shows every call stopped at the gate).
- [ ] Reduce Motion switched on while a sheet is opening and while Home shows the bridge: both jump to their end state.
- [ ] Rive pauses off-screen and in the background (CPU drops in the profiler) and resumes without replaying.
- [ ] No meaning is carried by motion alone: every animated state is also in text and in the accessibility label.
- [ ] Low-end Android: §11 item 6 holds.

## 13. Open items

| # | Item | Status |
|---|---|---|
| 1 | Reveal timeline values (§6.1) | **Proposed — needs sign-off** |
| 2 | Level-up order: heading first, then planks, then celebrate (§6.2) | **Proposed** |
| 3 | Success haptic scope: plan (reveal, level-up) vs PRD (also goal milestones, streak badges, check-ins) | Open conflict, owner decides (components.md §0.6 S1) |
| 4 | Android `celebrate` falls back to `Confirm` if `notificationAsync(Success)` buzzes | **Proposed**, test on device |
| 5 | Haptics on by default, stored on the phone | **Proposed** |
| 6 | `spendSaved` haptic for the "No spend today" marker | **Proposed** |
| 7 | No rolling numbers, no coin showers, no error shake | **Proposed** |
| 8 | Quiz step transition (§5) and the bridge's one idle beat on Home (§6.3) | **Proposed** |
| 9 | Low-end device threshold for using the static bridge instead of Rive | After the R3 measurements (art-direction.md §12) |

[apple-motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[apple-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[apple-haptics]: https://developer.apple.com/design/human-interface-guidelines/playing-haptics
[nng-duration]: https://www.nngroup.com/articles/animation-duration/
[flutter-durations]: https://api.flutter.dev/flutter/material/Durations-class.html
[flutter-easing]: https://api.flutter.dev/flutter/material/Easing/emphasizedDecelerate-constant.html
[motionscheme]: https://developer.android.com/reference/kotlin/androidx/compose/material3/MotionScheme
[google-expressive]: https://design.google/library/expressive-material-design-google-research
[wcag-anim]: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
[wcag-pause]: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
[cnbc]: https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html
[zerodha]: https://zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps
[android-haptics]: https://developer.android.com/develop/ui/views/haptics/haptics-principles
[increment]: https://increment.com/frontend/case-study-mobile-payments-in-india/
[doherty]: https://lawsofux.com/doherty-threshold/
[growth-labor]: https://growth.design/case-studies/labor-perception-bias
[rive-bp]: https://rive.app/docs/getting-started/best-practices
[expo-haptics]: https://docs.expo.dev/versions/latest/sdk/haptics/
[reanimated-rm]: https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/
[lottie-perf]: https://airbnb.gitbook.io/lottie/android/performance
