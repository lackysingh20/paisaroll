# UI/UX research pack

> Compiled 2026-12-05 during planning. Every claim links to its source; items marked *(search-only)*, *(computed)* or *(inference)* were not confirmed on a fetched page. Versions and rules change: re-check a source before relying on it for a decision.

# PaisaRoll UI/UX reference pack (evidence-based, Dec 2026)

Every claim links to a page I fetched, except where I've marked it *(search-only)*, *(computed)* or *(inference)*. I worked out the contrast ratios myself with the WCAG 2.x relative-luminance formula. The derived shades are candidates to check in Material Theme Builder or Leonardo before they become tokens.

## A. Top 12 principles

1. **One question (or one tightly related group) per screen, and always a Back link.** One question per page "helps users understand what you're asking them to do" ([GOV.UK](https://design-system.service.gov.uk/patterns/question-pages/)).
2. **"Not sure" is a full answer, not a skip.** GOV.UK says to allow "I do not know" when it is a valid response (same page). Store it as `unknown`, never as 0.
3. **Use a keypad, not a slider, for rupee amounts.** NN/g: "whenever the exact value matters, sliders are not okay" ([NN/g](https://www.nngroup.com/articles/gui-slider-controls/)). Numeric keyboards cut typos and validation errors ([Baymard](https://baymard.com/blog/mobile-touch-keyboards)).
4. **Say why you're asking, and don't ask twice.** "Highlight how your questions will benefit your users" ([Growth.design](https://growth.design/case-studies/grammarly-onboarding-survey)). Re-asking for information already given conflicts with [WCAG 3.3.7](https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html).
5. **Reflect the answers back as a plan.** Mobbin studied 1,460 onboarding flows. The long ones that worked combined a progress bar, personal questions, a mirror of the user's answers, a chance to try the product, and a plan built from the answers ([Mobbin](https://mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows)).
6. **Design the peak and the ending.** For PaisaRoll that means the identity reveal and each monthly wrap ([Peak-End rule](https://lawsofux.com/peak-end-rule/)).
7. **Show progress, and start people partway.** Motivation rises as people near a goal ([goal-gradient](https://lawsofux.com/goal-gradient-effect/)). Steps marked as already done raise completion, but the effect depends on the *reason* given for them ([Nunes & Drèze 2006](https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html)).
8. **Streaks need slack.** Duolingo's Weekend Amulet made learners 4% more likely to return a week later and 5% less likely to lose their streak ([Duolingo](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)). Research shows breaking a streak makes users more likely to quit ([Decision Lab](https://thedecisionlab.com/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification)).
9. **No judgment.** "Good UX should reduce cognitive load, not add judgment" ([11:FS](https://www.11fs.com/article/the-payday-playbook-designing-around-the-moment-money-lands)). Confirm-shaming is one of the 13 dark patterns India's CCPA named in 2023 ([Bar & Bench](https://www.barandbench.com/law-firms/view-point/ccpa-steps-in-to-curb-dark-patterns)).
10. **Reward healthy habits, never transaction volume.** Robinhood dropped its trade confetti in 2021 after a Massachusetts complaint about gamification ([CNBC](https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html)). Zerodha: "in finance, activity and results are inversely proportional" ([Zerodha](https://zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps)).
11. **Use common charts plus words.** Bar and line charts are easiest to read; avoid pies ([NN/g](https://www.nngroup.com/articles/choosing-chart-types/)). Add descriptive titles and accessibility labels ([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/charting-data)).
12. **Accessibility minimums:**
    - Text contrast 4.5:1, large text 3:1 ([WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)).
    - UI controls and chart marks 3:1 ([WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).
    - Touch targets 44×44pt on iOS ([Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)) and 48×48dp on Android ([Android](https://developer.android.com/guide/topics/ui/accessibility/apps)).
    - Text that scales to at least 200%, and support for Reduce Motion (Apple).

## B. Patterns per flow

**Onboarding (5 screens)**
- Five screens is short: finance apps average 40.1 onboarding screens (Mobbin). Built for Mars' first lesson from opening 12 bank accounts is "collect less data" ([BFM](https://builtformars.com/case-studies/opening-12-bank-accounts)).
- Screen 1 asks four things. GOV.UK only allows grouping when research supports it, so consider giving salary its own screen. Ask the easy questions (age, city) before the sensitive one, as Grammarly does.
- The step count is fixed, so "Step 2 of 5" is safe to show; GOV.UK says show totals only when they are reliable. Label the steps, keep a Back link, and keep answers when people go back ([NN/g wizards](https://www.nngroup.com/articles/wizards/)).
- Amount fields: label above the field, no placeholder inside it, and format the number as the user types ([NN/g](https://www.nngroup.com/articles/mobile-input-checklist/)). Mark optional fields "(optional)". Validate when the user leaves a field, not while they type ([Baymard](https://baymard.com/blog/inline-form-validation)).
- Offer "Prefer a range?" chips for salary. A Census Bureau study found a closed-ended income format had "small but consistently positive effects on nonresponse, primarily through a reduction in 'don't know' nonresponse" ([Census](https://www.census.gov/library/working-papers/2001/adrm/rsm2001-03.html)).
- Don't use steppers for salary: "Avoid this GUI control for values with large variability" ([NN/g](https://www.nngroup.com/articles/input-steppers/)). Any slider that stays must also work by tapping the track ([WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)).
- Don't prefill rupee amounts. People stick with defaults, and defaults that favour the business cost credibility ([NN/g](https://www.nngroup.com/articles/the-power-of-defaults/)).
- Insurance: single-select chips (Yes / No / Not sure / N/A). Follow up later with tips in context rather than more questions up front ([Apple](https://developer.apple.com/design/human-interface-guidelines/onboarding)).
- Under India's DPDP Act, consent must be "limited to such personal data as is necessary" ([s.6](https://dpdpa.com/dpdpa2023/chapter-2/section6.html); this site reproduces the Act but isn't the official text).

**Identity reveal**
- Show a short "building your plan" screen that lists the real checks (emergency fund, then insurance, then investing). Showing work reassures people after a high-stakes step, but "use Labor Perception to reassure users, not to manipulate them" ([Growth.design](https://growth.design/case-studies/labor-perception-bias)). Spinners fit 2–10 second waits ([NN/g](https://www.nngroup.com/articles/progress-indicators/)).
- Order: identity, then the personal explanation, then the plan, then the next milestone. This uses the curiosity gap and storytelling behind Spotify Wrapped ([Growth.design](https://growth.design/case-studies/spotify-wrapped-psychology)).
- One expressive animation paired with one success haptic of matching intensity ([Apple haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics)). Make it skippable ([Apple motion](https://developer.apple.com/design/human-interface-guidelines/motion)).
- Be honest without shaming: present the gap as the next step and use positive framing to reassure, not pressure ([Growth.design](https://growth.design/case-studies/framing-effect)). Monzo's tone is plain and kind, and it treats money worries with care ([Monzo](https://monzo.com/tone-of-voice/)).
- Share card: Spotify builds one card per story and plans for translated, variable-length text in a fixed layout ([Spotify Eng](https://engineering.atspotify.com/2020/9/spotify-unwrapped-2019-how-we-built-an-in-app-experience-just-for-you)). It also keeps private listening out of its taste-based stories ([Spotify](https://newsroom.spotify.com/2025-12-03/how-your-wrapped-is-made/)). So share the identity and milestone only, never salary or amounts *(inference)*.

**Plan**
- YNAB: "Every time you get money, ask yourself 'What's it for?'" Plans can change "without guilt, stress, or second-guessing" ([YNAB](https://ynab.com/method)).
- 11:FS recommends separating money already committed (bills, EMIs) from a "safe to spend" figure, with allocations that are easy to edit or pause. The Monthly Roll is PaisaRoll's safe-to-spend buffer.
- Use labelled horizontal bars. Printing the values on the chart relaxes the colour-contrast requirement for segments (WCAG 1.4.11).
- Put "how we calculated this" one level down ([NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/)). Show 3 next steps with one highlighted ([Hick's law](https://lawsofux.com/hicks-law/)).

**Bridge (20 planks)**
- Even a Rookie should see some planks already built, with a stated reason; the endowed-progress effect depends on one.
- Highlight the next plank to build (goal-gradient).
- Never print "12/20": that is a numeric score. Give VoiceOver a words-only description instead *(inference; Apple requires accessibility labels on charts)*.

**Home**
- Keep a few glanceable modules: "Keep a chart simple" (Apple).
- No totally empty screens; explain what will appear and give a button to start ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)).
- Use skeleton screens for full-page loads under 10 seconds ([NN/g](https://www.nngroup.com/articles/skeleton-screens/)).
- Reference app: Copilot Money's native, calm charts ([Apple Developer](https://developer.apple.com/articles/copilot-money/)).

**Expense entry**
- Flow: keypad first, then recent or frequent category chips, then save (NN/g: use "frequently used values" as defaults).
- Respond within 400ms ([Doherty threshold](https://lawsofux.com/doherty-threshold/)). No decorative motion on frequent actions (Apple). Keep haptics subtle ([Android](https://developer.android.com/develop/ui/views/haptics/haptics-principles)).
- Test on low-end Android phones. Google Pay's Indian predecessor, Tez, was built to run on 1GB-RAM phones ([Increment](https://increment.com/frontend/case-study-mobile-payments-in-india/)).

**Goals**
- Jupiter's Pots: "Auto-save for multiple goals and track progress in one place" ([Jupiter](https://jupiter.money/pots)). Use labelled progress trackers ([Mobbin](https://mobbin.com/glossary/progress-indicator)).
- Keep the bar low. Duolingo found "Establishing a goal appeared to be a barrier to forming a daily habit" and separated the streak from the daily goal, which raised day-14 retention by 3.3% ([Duolingo](https://blog.duolingo.com/improving-the-streak/)).

**Streaks and coins**
- A streak should extend with one small healthy action, such as logging an expense or reviewing the plan.
- Build in rest days or freezes. Duolingo cites research that some slack motivates more than rigid rules ([Duolingo](https://blog.duolingo.com/how-duolingo-streak-builds-habit/)).
- Don't sell streak repairs: "users are less motivated to keep their streaks when they know they can repair them" (Decision Lab).
- Coins must never be purchasable or convertible to money. India's Online Gaming Act counts coins or tokens convertible to money as "stakes" ([PRS](https://prsindia.org/billtrack/prs-products/prs-bill-summary-1755751535)). Get a lawyer to review this.

**Monthly wrap**
- Spotify aims for stories that are "accurate, fair, and reflective, while still keeping a sense of mystery and magic". It also only shows a story when there is enough data, for example at least 30 tracks for Top Songs.
- Monzo writes its year-end recap against two tone guardrails, a "kindly relative" and a "mean older sibling", and gives each person the rarest label they qualify for ([2024](https://monzo.com/blog/writing-year-in-monzo-2024), [2023](https://monzo.com/blog/how-we-wrote-5-million-years-in-monzo)). PaisaRoll should use only the kind voice.
- End on next month's milestone (peak-end).

**Settings, privacy and consent**
- DPDP Act section 6:
  - Consent must be "free, specific, informed, unconditional and unambiguous with a clear affirmative action".
  - Withdrawing must be "comparable to the ease with which such consent was given".
- DPDP Rules, Rule 3, in force 18 months after the November 2025 notification ([SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)):
  - The notice must be separate from other information and in plain language.
  - It must list the data collected, the purposes, and how to withdraw consent.
- No nagging, forced actions, trick questions or interface interference ([CCPA list](https://www.barandbench.com/law-firms/view-point/ccpa-steps-in-to-curb-dark-patterns); [NN/g](https://www.nngroup.com/articles/deceptive-patterns/)).
- Ask for permissions in context, tied to a clear benefit ([Hopper](https://growth.design/case-studies/hopper-permission-requests-ux)).
- Provide a haptics toggle ("Make haptics optional").
- Follow the system light/dark setting. Apple advises against an app-specific appearance setting; NN/g wants users able to choose dark mode. Following the system setting satisfies both.

## C. Palette, contrast and dark mode

| Brand colour | Lightness (L\*, ≈ HCT tone) | vs white | vs #141414 | Suggested role |
|---|---|---|---|---|
| #FBFBFB | 98.6 | 1.03 | 17.80 | App background |
| #E8F9FF | 96.9 | 1.08 | 17.04 | Cool surface / card |
| #C4D9FF | 86.3 | 1.43 | 12.91 | Secondary container; chart fill (with labels) |
| #C5BAFF | 78.6 | 1.77 | 10.39 | Light mode: primary container. Dark mode: primary accent |

*(computed)*
- **All four fail even 3:1 on white.** Never use them for text or icons, or as the only thing that identifies a control or chart mark.
- **Against each other they reach only 1.04–1.71:1.** Charts need labels or patterns, not colour alone.
- **Behind #141414 text they all pass AAA.** A pastel button with a dark label is fine: WCAG requires a visible boundary "only… when there is no other visual way to identify" the control.

**How to extend them**
- Define fixed shade ramps up front: 8–10 greys and 5–10 shades per colour ([Refactoring UI](https://www.refactoringui.com/previews/building-your-color-palette)).
- Build them in a perceptual colour space: Stripe used CIELAB ([Stripe](https://stripe.com/blog/accessible-color-systems)), Radix uses a 12-step scale ([Radix](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale)), and [Leonardo](https://leonardocolor.io/) generates colours from target contrast ratios.
- In Material's HCT space, a tone gap of 40 guarantees at least 3:1 and a gap of 50 guarantees at least 4.5:1 ([MCU](https://github.com/material-foundation/material-color-utilities/blob/main/concepts/contrast_for_accessibility.md)).
- **Anchor:** Material 3's default purple palette almost matches your lavender. Its tone-80 primary, #D0BCFF, sits at hue 298 and chroma 0.095; #C5BAFF sits at hue 291 and chroma 0.097 ([Compose tokens](https://raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/PaletteTokens.kt)). Material's role tones therefore carry over directly ([MCU spec](https://raw.githubusercontent.com/material-foundation/material-color-utilities/main/typescript/dynamiccolor/color_spec_2021.ts)):

| Role | Light tone | Dark tone |
|---|---|---|
| Primary | 40 | 80 |
| On-primary | 100 | 20 |
| Primary container | 90 | 30 |
| On-container | 30 | 90 |
| Surface | 98 | 6 |

**Candidate shades** *(computed at hue ≈291; verify)*

| Use | Colour | Contrast | Note |
|---|---|---|---|
| Primary button fill (light) | #5F43AB | 7.31:1 with a white label | Material's #6750A4 gives 6.44:1 |
| Text and links on lavender | #52339B | 5.14:1 on #C5BAFF, 9.11:1 on white | #6750A4 on lavender is only 3.63:1 and fails |
| Ink (headings, amounts) | #1F014D | 16.6:1 on #FBFBFB, 10.1:1 on lavender | |
| Secondary text | #545460 | 7.47:1 on white | Fails on lavender (4.21:1) |
| Minimum grey (on white only) | #70707C | 4.87:1 on white | |
| Success / warning (light) | #057836 / #8A5601 | 5.64:1 / 6.15:1 on white | Always pair with an icon and text (Apple) |
| Error (light) | #B3261E | 6.54:1 on white | Material's own error colour |
| Dark surface / text | #141218 / #E6E0E9 | 14.35:1 | |
| Dark-mode primary | #C5BAFF with #381E72 on top | 10.48:1 on surface; 7.42:1 for the label | |
| Dark-mode semantic | #7CD591 / #EEB154 / #F2B8B5 | 10.5 / 9.8 / 10.9:1 | Success / warning / error |

Apple also asks for an Increase Contrast variant of every custom colour ([Apple Color](https://developer.apple.com/design/human-interface-guidelines/color)).

**Dark mode**
- Follow the system setting. Use the pastels as accents and text, not as large fills.
- Saturated colours "vibrate" on dark backgrounds. Avoid pure-white text and show elevation with lighter overlays ([Material codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme/)).
- Apple: contrast at least 4.5:1, and "strive for a contrast ratio of 7:1, especially in small text"; use dimmer base and brighter elevated backgrounds ([Apple](https://developer.apple.com/design/human-interface-guidelines/dark-mode)).
- Light mode reads better for most people, so offer both ([NN/g](https://www.nngroup.com/articles/dark-mode/)).

**Liquid Glass (iOS 26)**
- "Don't use Liquid Glass in the content layer." Use it sparingly, use the regular variant behind text, and tint only a primary action's background ([Materials](https://developer.apple.com/design/human-interface-guidelines/materials)).
- NN/g found legibility and contrast failures in iOS 26 ([NN/g](https://www.nngroup.com/articles/liquid-glass/)). Pastels on glass would make this worse.

## D. Typography

- **Latin UI and numerals: Inter.**
  - It has tabular figures ("Fixed-width numbers are useful for tabular data") and the ₹ sign (U+20B9).
  - It has 2,000+ glyphs covering 147 languages, text and display optical sizes, and an open (OFL) licence ([Inter](https://rsms.me/inter/)).
- **Alternatives:**
  - Plus Jakarta Sans has tabular figures since v2.600 ([GitHub](https://github.com/tokotype/PlusJakartaSans)).
  - Manrope has tabular figures ([Fontsource](https://fontsource.org/fonts/manrope/about)).
  - For both, I couldn't confirm the ₹ glyph.
  - Satoshi and General Sans (ITF Fontshare): the pages didn't render, so their licence terms and tabular figures are unverified.
- **Devanagari later: Mukta** (Ek Type). It covers Devanagari and Latin, has tabular figures, 7 weights and an OFL licence ([Fontsource](https://fontsource.org/fonts/mukta/about)). It was designed as "a common visual grammar" across Indian scripts ([Google Design](https://www.design.google/library/new-wave-indian-type-design)). Hind (ITF) and Noto Sans Devanagari list no tabular figures ([Hind](https://fontsource.org/fonts/hind/about), [Noto](https://fontsource.org/fonts/noto-sans-devanagari/about)). Keep amounts in a face with tabular figures.
- **Rules:**
  - Use as few typefaces as possible and no Light or Thin weights. Custom fonts must support Dynamic Type and Bold Text ([Apple](https://developer.apple.com/design/human-interface-guidelines/typography)).
  - In React Native, `allowFontScaling` is on by default. Cap scaling with `maxFontSizeMultiplier` only on fixed layouts such as share cards ([RN](https://reactnative.dev/docs/text)). Test at 200% (Apple; Android 14 *(search-only)*).
  - Set `fontVariant:['tabular-nums']` on every amount ([RN](https://reactnative.dev/docs/text-style-props)).
- **INR formatting:**
  - `Intl.NumberFormat('en-IN')` gives ₹1,23,457; compact notation gives 1.2L and 2.5Cr; Hindi (hi-IN) gives 1.2 लाख *(computed with Node's ICU 78.3 / CLDR 48)*. MDN also documents the en-IN grouping ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat)).
  - React Native's JavaScript engine (Hermes) doesn't support compact notation on iOS, and Android behaviour varies by OS version ([Hermes](https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md)). Write your own lakh/crore formatter with tests.

## E. Motion and haptics

- **Durations:** about 100ms for micro-feedback, 200–300ms for sheets and screen changes, up to 400ms for large moves. At 500ms animations "start to feel like a real drag" ([NN/g](https://www.nngroup.com/articles/animation-duration/)). Material's tokens run 50–200ms (short), 250–400ms (medium), 450–600ms (long) and 700–1000ms (extra-long) ([Flutter](https://api.flutter.dev/flutter/material/Durations-class.html)). Save long and extra-long for the reveal and the wrap.
- **Easing:** ease-out by default, ease-in for exits, never linear (NN/g). Material's standard curve is `cubic-bezier(0.2,0,0,1)` and its entry curve (emphasized decelerate) is `(0.05,0.7,0.1,1)` ([Flutter](https://api.flutter.dev/flutter/material/Easing/emphasizedDecelerate-constant.html)).
- **When to be expressive:** Material 3 Expressive offers two spring-based motion sets: "expressive" for hero moments and "standard" for "utilitarian UI elements and recurring interactions" ([Compose](https://developer.android.com/reference/kotlin/androidx/compose/material3/MotionScheme)).
  - Google's research found up to 87% preference among 18–24-year-olds.
  - It also warns: "What works in a media player or email app might not be suitable for something like a banking interface" ([Google](https://design.google/library/expressive-material-design-google-research)).
- **Rules:**
  - Let people cancel motion, and never use motion as the only way to convey meaning (Apple).
  - With Reduce Motion on: fades instead of slides or zooms, no blur animations, tighter springs ([Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility); [WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)).
  - Reanimated's `useReducedMotion` only reflects the setting at app start ([docs](https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/)).
- **Animation assets:**
  - Duolingo uses Rive state machines for its characters ([Duolingo](https://blog.duolingo.com/world-character-visemes/)). Let them settle, pause them off-screen, and respect reduced motion ([Rive](https://rive.app/docs/getting-started/best-practices)).
  - Masks and mattes are Lottie's biggest performance cost on Android ([Lottie](https://airbnb.gitbook.io/lottie/android/performance)).
- **Haptics:** use system patterns for their documented meanings, consistently, briefly and optionally (Apple). Suggested map ([Expo](https://docs.expo.dev/versions/latest/sdk/haptics/)):

| Moment | iOS | Android |
|---|---|---|
| Chip or segment change | Selection | `Segment_Tick` |
| Expense saved | Light impact | `Confirm` |
| Error | Error notification | `Reject` |
| Reveal or milestone | One success notification | One success notification |

  - Android's guidance: frequent events should be "very subtle"; given buzzy haptics or none, "choose no haptics"; key clicks should last 10–20ms.
  - iOS Low Power Mode turns haptics off, so never rely on them.

## F. Anti-patterns to avoid

1. Celebrations for trades or transactions (CNBC, Zerodha).
2. Leaderboards or comparisons. A design agency also flags leaderboards as a regulatory risk ([Merge](https://merge.rocks/blog/fintech-ux-anti-trends-of-2026), agency opinion).
3. Confirm-shaming copy, nagging, false urgency (CCPA; [deceptive.design](https://deceptive.design/types/confirmshaming/)).
4. Loading theatre that runs longer than the real work (Growth.design).
5. Sliders or steppers for salary (NN/g).
6. Treating "Not sure" as ₹0 (GOV.UK).
7. Pastel text or icons on white, and charts that tell series apart by pastel colour alone *(computed)*.
8. Pie charts (NN/g).
9. Glass or neumorphic surfaces behind numbers (Apple, NN/g, Merge).
10. Motion on every tap; long, buzzy vibrations (Apple, Android).
11. A paywall before personalisation: "71% of apps that paywall during onboarding never ask the user anything about themselves" (Mobbin).
12. Paid streak repairs, or coins that can be converted to money.
13. The name **"High Roller"**. Its first dictionary meaning is "A gambler who wagers large amounts of money, usually in a casino" ([Wiktionary](https://en.wiktionary.org/wiki/high_roller)). That clashes with the anti-gambling stance in principle 10, so test it with users or rename it.
14. Fi Money wound down its in-app banking in March 2026 *(search-only, TechCrunch)*. Treat it as a historical reference only.
15. Treating trend roundups as evidence. One "2026 trends" article, actually dated 2024, recommends "daily leaderboards" ([Alien](https://www.thealien.design/insights/fintech-ux-design-trends)).

## G. URLs

**Fetched successfully**
- **NN/g** (https://www.nngroup.com/articles/…): mobile-app-onboarding, gui-slider-controls, wizards, the-power-of-defaults, animation-duration, progressive-disclosure, liquid-glass, choosing-chart-types, mobile-input-checklist, empty-state-interface-design, dark-mode, progress-indicators, input-steppers, skeleton-screens, deceptive-patterns, web-writing-show-numbers-as-numerals, pillars-user-delight
- **Laws of UX** (https://lawsofux.com/…): goal-gradient-effect, peak-end-rule, doherty-threshold, zeigarnik-effect, hicks-law, aesthetic-usability-effect
- **WCAG 2.2** (https://www.w3.org/WAI/WCAG22/Understanding/…): contrast-minimum, non-text-contrast, target-size-minimum, animation-from-interactions, redundant-entry, dragging-movements (.html)
- **Apple HIG** (fetched via developer.apple.com/tutorials/data/design/human-interface-guidelines/{page}.json): accessibility, dark-mode, playing-haptics, motion, color, materials, onboarding, typography, charting-data
- **Apple other:** apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/ · developer.apple.com/articles/copilot-money/
- **Android:** developer.android.com/develop/ui/views/haptics/haptics-principles · /guide/topics/ui/accessibility/apps · /reference/kotlin/androidx/compose/material3/MotionScheme
- **Material / Google:** api.flutter.dev/flutter/material/{Durations-class, Easing-class, Easing/emphasizedDecelerate-constant, Easing/standard-constant}.html · github.com/material-foundation/material-color-utilities (+ /blob/main/concepts/contrast_for_accessibility.md) · raw.githubusercontent.com/material-foundation/material-color-utilities/main/typescript/dynamiccolor/{color_spec_2021, material_dynamic_colors}.ts · raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/{PaletteTokens, ColorDarkTokens}.kt · github.com/material-components/material-components-android/blob/master/docs/theming/Dark.md · design.google/library/{expressive-material-design-google-research, material-design-dark-theme} · design.google/library/new-wave-indian-type-design · codelabs.developers.google.com/codelabs/design-material-darktheme/
- **Forms and patterns:** design-system.service.gov.uk/patterns/question-pages/ · baymard.com/blog/{mobile-touch-keyboards, inline-form-validation} · census.gov/library/working-papers/2001/adrm/rsm2001-03.html · mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows · mobbin.com/glossary/progress-indicator · builtformars.com/case-studies/opening-12-bank-accounts (partial; paywalled)
- **Growth.design** (https://growth.design/case-studies/…): index page, spotify-wrapped-psychology, labor-perception-bias, grammarly-onboarding-survey, duolingo-user-retention, hopper-permission-requests-ux, framing-effect
- **Duolingo** (https://blog.duolingo.com/…): how-duolingo-streak-builds-habit, improving-the-streak, how-streaks-keep-duolingo-learners-committed-to-their-language-goals, world-character-visemes
- **Behavioural research:** thedecisionlab.com/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification · ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html · knowledge.wharton.upenn.edu/podcast/knowledge-at-wharton-podcast/the-lowdown-on-customer-loyalty-programs-which-are-the-most-effective-and-why/
- **Fintech references and ethics:** zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps · 11fs.com/article/the-payday-playbook-designing-around-the-moment-money-lands · 11fs.com/article/gamification-in-fintech-financial-literacy-or-just-engagement · cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html · monzo.com/tone-of-voice/ · monzo.com/blog/{writing-year-in-monzo-2024, how-we-wrote-5-million-years-in-monzo} · community.monzo.com/t/year-in-monzo-2024-is-here/172368 (didn't support the claim I was checking) · newsroom.spotify.com/2025-12-03/how-your-wrapped-is-made/ · engineering.atspotify.com/2020/9/spotify-unwrapped-2019-how-we-built-an-in-app-experience-just-for-you · increment.com/frontend/case-study-mobile-payments-in-india/ · jupiter.money/pots · inc42.com/features/growws-lalit-keshre-on-getting-millennials-to-save-by-simplifying-investments-mutual-funds · github.com/CRED-CLUB/neopop-web · ynab.com/method · deceptive.design/types/confirmshaming/ · merge.rocks/blog/fintech-ux-anti-trends-of-2026 · thealien.design/insights/fintech-ux-design-trends
- **Legal (India):** barandbench.com/law-firms/view-point/ccpa-steps-in-to-curb-dark-patterns · scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/ · dpdpa.com/dpdpa2023/chapter-2/section6.html · prsindia.org/billtrack/prs-products/prs-bill-summary-1755751535
- **Type and colour:** rsms.me/inter/ · github.com/tokotype/PlusJakartaSans · fontsource.org/fonts/{manrope, plus-jakarta-sans, mukta, hind, noto-sans-devanagari}/about · refactoringui.com/previews/building-your-color-palette · stripe.com/blog/accessible-color-systems · radix-ui.com/colors/docs/palette-composition/understanding-the-scale · leonardocolor.io
- **Engineering:** developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat · github.com/facebook/hermes/blob/main/doc/IntlAPIs.md · en.wikipedia.org/wiki/Indian_numbering_system · reactnative.dev/docs/{text, text-style-props} · docs.expo.dev/versions/latest/sdk/haptics/ · docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/ · rive.app/docs/getting-started/best-practices · airbnb.gitbook.io/lottie/android/performance · en.wiktionary.org/wiki/high_roller

**Failed**
- **Page shell only, no content:** the human-readable Apple HIG pages (I used the JSON endpoints instead), m3.material.io (motion tokens, colour system, science-of-color blog), m2.material.io dark theme, fontshare.com/fonts/satoshi, en.vikaspedia.in dark-patterns page.
- **Timed out:** developer.android.com Wear "benefits of expressive design" page; Android 14 summary page.
- **Connection reset:** the USC PDF of the endowed-progress paper (twice).
- **Blocked (403):** jsalaw.com, merriam-webster.com, dictionary.cambridge.org, uxdesign.cc (Monzo article).
- **Blocked by bot protection:** openaccess.city.ac.uk.
- **404:** cred.club/neopop, cred.club/design, newsroom.spotify.com/2025-wrapped-user-experience, ynab.com/the-ynab-method, monzo.com/help/year-in-monzo-2024/year-in-monzo-faq.
- **Unreadable PDF:** static.pib.gov.in (DPDP-related document).
- **Not retried after redirect:** the Deloitte dark-patterns PDF.

**Search-only (not fetched):** Android 14 support for 200% font scaling; the endowed-progress car-wash figures (34% vs 19%); Fi's March 2026 banking wind-down (TechCrunch).

**Gaps:** Page Flows, Screenlane, UI Sources, Dribbble and Behance turned up no usable pages. I found no first-party design write-ups for INDmoney, PhonePe/Paytm, Revolut, Rocket Money, Headspace or Finch (Finch appears only in secondary reviews). Copilot Money's Apple Design Award finalist status (2024) also came only from search, so I left it out.

## H. Interaction sources added 2026-12-22

Added for [interaction-pass.md](interaction-pass.md). Every page below was fetched on 2026-12-22; Apple pages were read through their JSON endpoints.

- **Swipes on list rows are familiar but easy to miss and easy to trigger by accident.** "it's important to always ask for confirmation or provide an easy way to undo the swipe"; keep the item in view, and keep the swipe's meaning the same across the app ([NN/g](https://www.nngroup.com/articles/contextual-swipe/)).
- **Platform support for swipes.** Apple lists swipe as "Reveal actions and controls; dismiss views; scroll" ([Apple gestures](https://developer.apple.com/design/human-interface-guidelines/gestures)). Android's component lets a user "dismiss or update an item by swiping it to the left or right" ([Android](https://developer.android.com/develop/ui/compose/touch-input/user-interactions/swipe-to-dismiss)).
- **Undo after a delete.** Android's snackbar guide gives confirming a deleted message, with an Undo option, as a use case ([Android](https://developer.android.com/develop/ui/compose/components/snackbar)).
- **A swipe needs another way.** Path-based gestures are fine "so long as the functionality can also be operated by another method, such as a tap" ([WCAG 2.5.1](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html)).
- **Direct manipulation.** People act on visible objects with "physical, incremental, and reversible actions whose effects are immediately visible on the screen" ([NN/g](https://www.nngroup.com/articles/direct-manipulation/)).
- **Interactive charts.** "Let people interact with the data when it makes sense, but don't require interaction to reveal critical information"; when marks are too small to hit, make the target bigger ([Apple charts](https://developer.apple.com/design/human-interface-guidelines/charts)).
- **Sliders.** Consider adding a text field and stepper to a slider. Its advice on live feedback is in the macOS section ([Apple sliders](https://developer.apple.com/design/human-interface-guidelines/sliders)).
- **Lists.** iOS's grouped style uses headers, footers and extra space to separate groups; a row can lead with a small image and a short label ([Apple lists](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables)).
- **Not readable:** m3.material.io list guidelines (page shell only), so the Android developer pages stand in for Material 3.
