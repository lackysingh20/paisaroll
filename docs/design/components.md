# Components

> **Status:** v0.1, updated 2026-12-06. Checked against the WS3 code on branch `ws3/mobile-foundation` (`packages/design-tokens`, `packages/ui`, read 2026-12-06) and the product docs in `docs/product/`. Where they differ from this spec, §0.5 and §0.6 list the difference; nothing was silently resolved. The component inventory for `packages/ui` (owned by WS3; Plan §10). Every value comes from [brand-and-tokens.md](brand-and-tokens.md); motion and haptics details are in [motion-haptics.md](motion-haptics.md); accessibility tests are in [accessibility.md](accessibility.md); art is in [art-direction.md](art-direction.md).

**How sources are cited.** Research claims link to URLs from [research.md](research.md). *Plan* = `docs/plans/master-plan.md`; *BRD* = `Shugyo-BRD.pdf`; *Journeys* = `Shugyo-App-Journeys.pdf` (page); *Bridge* = `PaisaRoll_Bridge_Story_Logic.docx`; *Identity* = `PaisaRoll_V1_Financial_Identity.md`; *Site* = live paisaroll.com files read on 2026-12-05; *Stack* = `docs/engineering/stack-research-2026-12.md`; *PRD* = `docs/product/prd-v1.md`; *Screens* = `docs/product/screens.md`; *Copy* = `docs/product/copy-style.md`; *CL* = `docs/business/conflict-log.md` (row). Contrast ratios come from brand-and-tokens.md §3.5. **Proposed — needs sign-off** marks a gap the sources don't settle.

---

## 0. Conventions

### 0.1 Rules for every component

1. **Tokens only.** Colours, type, spacing, radii, elevation and motion come from the token package by name. Names resolve per theme (brand-and-tokens.md §3.4), so "`primary` fill + `onPrimary` label" is correct in both themes. "Light" and "Dark" are given separately only where the role changes.
2. **Both themes, all states.** Each component has Storybook stories for every state below, in light and dark. That is gate G1 (Plan §5.8).
3. **Touch target ≥ 48** on both platforms; smaller visuals get `hitSlop`; hit areas never overlap (brand-and-tokens.md §5.3).
4. **Money goes through one text primitive, `AmountText`** (built by WS3): integer paise in, the engine's `formatInr` on screen, tabular figures, an amount type token, and the engine's `amountToWords` as the accessibility label ("one lakh rupees"). Components never format money themselves (Plan §5.4, §5.6).
5. **Haptics go through one function, `haptic(event)`** (built by WS3; events `selection`, `spendSaved`, `error`, `celebrate`), which checks the in-app toggle (motion-haptics.md §7). Features never call Expo Haptics directly.
6. **Motion reads one `useReduceMotion` hook** (built by WS3) that updates live and assumes reduced motion until the first read (motion-haptics.md §8).
7. **No numbers that score.** No score, rank, weight, threshold or numeric level in any visible text or accessibility label (Plan §3 rule 1).

### 0.2 Screen IDs

Screen IDs are the `P-…` IDs in [screens.md](../product/screens.md). Each component's "Screens" row names the screens that use it. The groups:

| Group | Screen IDs | Plan reference |
|---|---|---|
| Shell | P-Splash, P-SystemGate, P-RootWarning | §6 |
| Intro and account | P-Intro, P-Welcome, P-Phone, P-OTP, P-Consent, P-Name, P-AnalyticsCard | §4 stages 0 and 3 |
| Assessment | P-Quiz1 … P-Quiz5, P-Reveal, P-HowCalc, P-Plan, P-PlanInputs, P-Level, P-LevelUp | §4 stages 1–2 and 9; D1–D3 |
| Home | P-Home, P-Setup, P-FirstSpend, P-NotifPrime | §4 stages 4–5 |
| Spends | P-Spends, P-AddSheet, P-Entry, P-VoiceText, P-Balance, P-EntryList, P-CyclePicker, P-StmtUpload, P-StmtPattern, P-StmtReview, P-Bills, P-BillEdit | C3; §3 C |
| Goals | P-Goals, P-GoalDetail, P-GoalEdit, P-Deposit | §3 D |
| Insights and the monthly read | P-Insights, P-Bucket, P-CategoryMap, P-DayMap, P-MoneyType, P-MoneyTypeReveal, P-Grade, P-MonthlyRead, P-Share, P-CheckIn | C4; §3 F; stages 7–9 |
| Rewards | P-Rewards, P-CoinHistory, P-Themes, P-FreezeSheet, P-StreakSheet, P-BadgeSheet, P-Referral | §3 E; stage 10 |
| You and tools | P-You, P-ProfileEdit, P-PhoneChange, P-Reminders, P-Privacy, P-Export, P-Delete, P-Help, P-FAQ, P-Legal, P-EMI | §3 G, H |

P-Plus and P-PlusActive stay hidden while `plus_enabled = false` (Plan C5). The admin console (A-01 … A-11) is out of scope for this document.

### 0.3 Journeys inventory → components

Everything the Journeys screens use, and where it goes.

| Journeys element (page) | PaisaRoll component | Change |
|---|---|---|
| Gold gradient CTA "Get started →" (p.2, 11–14) | Button primary L | Violet pill (Site `.btn`) |
| Black secondary buttons "Back to home", "Download my data" (p.3, 11) | Button secondary | Outlined (Site `.btn-ghost`), so only one strong button per screen (Plan §4) |
| "Skip": small underlined grey text (p.3; BRD §3.2) | Button tertiary (neutral) | `text.2`, still a 48 target |
| Round back button (every page) | IconButton tonal or native back | — |
| Mobile field with +91; name and email fields (p.2) | TextField | Label above, validation on blur |
| 6-box OTP (p.2) | OTPField | **One field** (Stack §4) |
| Consent card with two ticks (p.2) | Checkbox in a Card | Three required ticks (PRD §5.4); document links as separate rows |
| Home header: wordmark, greeting, coin pill, gear (p.2) | Header (Home), CoinPill, StreakChip | Gear moves to the You tab |
| Loan banner carousel; Credit Card and Score tiles (p.2) | — | Phase 2 (Plan C6) |
| Tracker card with a donut (p.2) | Card (money card, PRD §6.2) | **No donut** (NN/g; BRD §12). Plan bars live on P-Plan and P-Insights |
| EMI tile (p.2) | Card tile | Loan button hidden (Plan §3 H) |
| Floating 5-tab bar with raised Home (p.2) | TabBar | Native, 4 tabs |
| Settings: profile card, plan card, rows, toggles (p.3) | Card, ListRow, Switch | Plus plan card hidden while Plus is off |
| Shugyo Plus page, PLUS tags, faded locked previews (p.3, 12–15) | — | Not shown: Plus is off and Plus-only features are free (Plan C5, §2.3) |
| Privacy rows with status words; "Delete my account" red link (p.3) | ListRow (status), Button destructive text, ConfirmSheet | — |
| Coins balance hero card; earn rows with reward tags; reward tiles (p.4) | Card hero, ListRow (task), Card tile | No ₹ on coins (BRD §13.1) |
| Wrap theme previews; badge medallions (p.5) | Card tile, Badge (icon tile) | Themes recoloured (Plan §2.4 Q4); medallions become icon tiles (direction-ac.md §3.7) |
| EMI sliders with min/max; tenure segments; dark result card; tip card (p.5) | AmountInput (EMI), Chip group, Card hero, Card info | — |
| Card, score and loan screens (p.6–11) | — | Phase 2. Their "Checking your eligibility" step list (p.8) is the pattern for RevealChecklist |
| Tracker setup fields, "Default" tag, info card (p.11) | AmountInput (keypad), Chip day grid, Card info | — |
| Goal type tiles; target; "By when" segments; dark "Save every month" card (p.11) | Chip (tile), AmountInput, SegmentedControl, Card hero | — |
| Expenses hero card, goal card, add bar, empty state, coins toast (p.11) | Card hero, GoalProgress, VoiceInputBar, EmptyState, Toast | — |
| "What do you want to add?" option list (p.12) | ListRow (action) in a BottomSheet | — |
| Add expense form: amount, what, category chips, date (p.12) | BottomSheet (add spend) | Keypad first |
| Recent list with "See all" (p.12) | ListRow (entry) | — |
| "Type or say" bar with mic and + (p.14) | VoiceInputBar | — |
| Statement drop zone, PDF password, checklist, consent (p.14) | Card, TextField (password), ListRow, Checkbox | — |
| Spending pattern bars, "Where it goes", "We found" (p.14) | BarChart, ListRow | — |
| Analytics salary bar, buckets, money-left line (p.15) | PlanBar, ListRow, InsightTile | PaisaRoll buckets replace 50·30·20 (Plan §2.3) |
| Bucket page: period segments, hero, what's inside, last 3 months (p.15) | SegmentedControl, Card highlight, ListRow, BarChart | — |
| Money type card, bucket health bars, insight tiles, goal tip (p.16) | Card hero, PlanBar, InsightTile | — |
| Day-by-day heatmap, facts, weekday bars (p.16) | Heatmap, ListRow, BarChart | Patterns added (colour not alone) |
| Monthly Wrap story card with Share/Done (p.16) | StoryCard, ShareCard | Share card shows no amounts |

### 0.4 Index

| Group | Components |
|---|---|
| A. Actions and inputs | 1 Button · 2 IconButton · 3 Chip · 4 AmountInput · 5 SegmentedControl · 6 TextField · 7 OTPField · 8 Checkbox · 9 Switch |
| B. Containers and navigation | 10 Card · 11 ListRow · 12 BottomSheet · 13 ConfirmSheet · 14 Header · 15 TabBar · 16 StepProgress |
| C. Data and progress | 17 PlanBar · 18 BarChart · 19 Ladder · 20 MoneyRings (was BridgeScene) · 21 GoalProgress · 22 Heatmap · 23 RevealChecklist |
| D. Habits and rewards | 24 StreakChip · 25 CoinPill · 26 Badge |
| E. Insight and story | 27 InsightTile · 28 StoryCard · 29 ShareCard |
| F. Entry | 30 VoiceInputBar |
| G. Feedback and status | 31 EmptyState · 32 Skeleton · 33 Toast · 34 Disclaimer |

Checkbox, Switch, StepProgress, BarChart and RevealChecklist are additions: the Journeys and the plan use them, but they weren't in the original component list.

### 0.5 Where the WS3 code differs from this spec

Read from branch `ws3/mobile-foundation` on 2026-12-06; rows W2, W6, W13 and W14 updated from `ws3/mobile-m2` on 2026-12-11. Listed for the owner and WS3 to settle; this document doesn't pick a side unless the row says "resolved".

| # | Item | WS3 code | This spec | Next step |
|---|---|---|---|---|
| W1 | Tokens | `durations`, `easings`, `radii`, `spacing`, `touchTarget` 48, `disabledOpacity` 0.38, `elevation` + `boxShadow()`, `typeScale` with `large` flags, light and dark colours with the brand-and-tokens.md §3.4 aliases | Same values | Matches |
| W2 | Button | Variants `primary`, `secondary`, `text`, `destructive` (`error` fill, `onError` label, pressed `error.strong`) and `destructiveText` (`error` label, pressed `tint`); one size (min 48, padding 24 × 12, `headline` label) | Primary, secondary, tertiary (+ neutral), destructive (filled and text), inverse; sizes L 56 / M 48 / S 40; loading state; icons | WS3 builds neutral, inverse, sizes L and S, loading and icons, or the owner trims the spec. Naming: code `text` = spec "tertiary", `destructiveText` = spec "destructive text" |
| W3 | Chip | `ChipGroup`, single-select (radio) only; 40 high + `hitSlop` to 48; check icon (Material Symbols) 16, or 20 on a chip with an icon; re-tapping the selected chip does nothing (no haptic). Also `ActionChip` (one action, nothing stays selected) | Also multi-select, Not sure, category (icon), tile and day-grid variants; 20 check icon | WS3 |
| W4 | Card | `default`, `outlined`, `hero` | Also highlight, info, prompt, outdated and tile (pressable is built: `onPress`) | WS3 |
| W5 | Amount text | `AmountText` (engine `formatInr` + `amountToWords`) | Was called `Money` | Resolved: this document now uses the code's name |
| W6 | Haptics | `haptic(event)`: `selection`, `spendSaved`, `error`, `celebrate`; the toggle (default on) is saved in the app's preferences store (`apps/mobile` `core/prefs`, MMKV) and applied at launch | Same map (motion-haptics.md §7) | Matches |
| W7 | Reduce Motion | `useReduceMotion()` reads the setting, listens for changes, assumes reduced until the first read | Same | Matches |
| W8 | EmptyState | Title, body, one action, and an optional `art` slot (an `ArtImage` source; §31) | Optional illustration (art-direction.md, A5) | Resolved: the slot was added with the interim art (`design/interim-art`) |
| W9 | Skeleton | `Skeleton` (one busy "Loading" label) + `SkeletonBlock` pulsing opacity 1 ↔ 0.5 over `xlong`, `standard`, still under Reduce Motion | Same | Matches |
| W10 | Primitives | `Screen` (scrolls by default, padding 16, gap 24), `Text` (type and colour tokens; font scaling never turned off), `ThemeProvider` (follows the phone, D8) | Not listed as components | Consistent with brand-and-tokens.md §4, §11 |
| W11 | Icons | Material Symbols Rounded fonts on both platforms (`Icon`, ADR 0311) | Same; SF Symbols only in the iOS system tab bar | Resolved (conflict-log 93) |
| W12 | Colour pairs | `declaredPairs` has no destructive pairs | Destructive filled Button: `onPrimary` on `error` (5.1:1) and on `error.strong` (7.3:1) in light; `bg` on `error` (10.9:1) in dark. `onPrimary` on `error` would also pass in dark (7.7:1, computed) as a single pair | **Added** (contracts pass 2): alias `onError` (light `onPrimary`, dark `bg`) on `error` and `error.strong`, tested in both themes. Open: dark `error.strong` resolves to `error`, so the destructive pressed fill matches its rest fill in dark (**Proposed** follow-up) |
| W13 | Not built yet | — | AmountInput, SegmentedControl, Switch, ListRow, BottomSheet, ConfirmSheet, Header, StepProgress, PlanBar, BarChart, Ladder, BridgeScene, GoalProgress, Heatmap, RevealChecklist, StreakChip, CoinPill, Badge, InsightTile, StoryCard, ShareCard, VoiceInputBar, Toast, Disclaimer | Resolved for the list as written: later WS3, WS7 and WS8 milestones built these, Toast included (§33). BridgeScene is retired; `MoneyRings` takes its place (direction-ac.md §3.1, conflict-log 104) |
| W14 | IconButton | `IconButton`: 48 × 48 target, 24 icon (Material Symbols), 40 circle; variants `standard` (pressed `tint`), `tonal` (`tint`, pressed `tint.pressed`) and `filled` (`primary`, `onPrimary` icon, pressed `primary.pressed`); label required; press scale 0.97, opacity only under Reduce Motion; disabled 0.38 | Also **Toggle** (selected state) and a focus ring | WS3 adds Toggle when the mic button needs it |

### 0.6 Where the source documents differ

| # | Topic | One source | The other | What this document does |
|---|---|---|---|---|
| S1 | Who gets the success haptic | Plan §5.5 map and PRD §3.3 rule 7: the reveal and a level-up only | PRD §7.6 rule 8 and §14.1 rule 6: also goal milestones, streak badges and check-ins | Resolved (owner, 2026-12-07; conflict-log 66): the reveal and a level-up only |
| S2 | Share card content | Plan §3 F: identity and milestone only | PRD §8.10: also the money type name and this month's badges (not ₹10K Saver) | Resolved (owner, 2026-12-07; conflict-log 67): identity and milestone only |
| S3 | First report-card grade | Owner decision 2026-12-06 (CL 32): the 4th salary day | Plan §4 stage 9 (cycle 3), superseded by CL 32 | Resolved: the PRD and screens.md now follow CL 32 |
| S4 | What counts as a no-spend day | Owner decision 2026-12-06 (CL 33): only a "No spend today" tap; a day with nothing logged earns nothing | BRD §12.5: any ₹0 day | Resolved: PRD §8.5 and the Heatmap (component 22) follow CL 33 |
| S5 | Quiz salary slider steps | Site `levelquiz.js` scales (component 4) | PRD §4.3 (**Proposed**): ₹1,000–₹50,000 in ₹1,000 steps, ₹50,000–₹2,00,000 in ₹5,000, ₹2,00,000–₹10,00,000 in ₹25,000; expense sliders ₹0 to salary in ₹500 steps | **Decided** (owner, 2026-12-10, conflict-log 71): the site's scales, listed in PRD §4.3 |
| S6 | Age input | Site: slider 18–60 in steps of 1 | PRD §4.3: TextField (2–3 digits) + "Prefer not to say" | **Decided** (owner, 2026-12-10, conflict-log 72): a number field (2–3 digits) + "Prefer not to say", 18–100 |
| S7 | Amount words | Copy §8: "four hundred and fifty-seven rupees" | Engine `amountToWords`: no "and"; negatives read "minus …" | accessibility.md §4; the engine and copy owners settle it |

### 0.7 As built in `packages/ui`

Read from the code by `e2e/sweeps/components-doc.mjs`, which fails when this table and the code differ (`--write` updates the Props column). `?` marks a prop that can be left out; **+** adds the props of that type. **Where a component's section and this table differ, the section is the design and this is what exists.** What the sections ask for and the code doesn't have yet:

- **Button:** neutral and inverse variants, sizes L and S, loading, icons (W2).
- **IconButton:** Toggle (W14).
- **Chip:** multi-select, tile and day-grid variants (W3).
- **Card:** highlight, info, prompt, outdated and tile (W4).
- **ConfirmSheet:** Acknowledge, confirming and error (§13). **Toast:** reward, offline and error looks (§33). **Disclaimer:** the link (§34).

ListRow, Header, PlanBar, BarChart, Ladder, GoalProgress, Heatmap, RevealChecklist, StreakChip, CoinPill, InsightTile, StoryCard and ShareCard are drawn in `apps/mobile/src/features`, Switch is React Native’s, and TabBar is Expo Router’s.

| Component | Section | Props |
|---|---|---|
| `ThemeProvider` | §0.5 W10 | `scheme?`, `children` |
| `Text` | §0.5 W10 | `variant?` (default `body`), `color?` (default `ink`), + `RNTextProps` |
| `AmountText` | §0.1 rule 4 | `paise`, `variant?` (default `amountM`), + `Omit<TextProps, 'variant' \| 'children' \| 'accessibilityLabel' \| 'aria-label'>` |
| `Icon` | §0.5 W11 | `name`, `size?` (`16` · `20` · `24` · `48`; default `24`), `filled?` (default `false`), `color?` (default `ink`), `accessibilityLabel?`, `testID?` |
| `Screen` | §0.5 W10 | `children`, `scroll?` (default `true`), `edges?` (default `[top, left, right]`), `contentStyle?`, `testID?`, `onNearEnd?` |
| `Pressable` | §0.1 rule 3, and the focus ring | + `PressableProps` |
| `Button` | §1 | `label`, `variant?` (`primary` · `secondary` · `text` · `destructive` · `destructiveText`; default `primary`), `style?`, + `Omit<PressableProps, 'children' \| 'style'>` |
| `IconButton` | §2 | `icon`, `label`, `variant?` (`standard` · `tonal` · `filled`; default `standard`), + `Omit<PressableProps, 'children' \| 'style'>` |
| `ChipGroup` | §3, single-select | `label`, `options`, `value`, `onChange`, `disabled?`, `testID?`, `ref?` |
| `ActionChip` | §3, Action | `label`, `onPress`, `accessibilityLabel?`, `testID?` |
| `AmountInput` | §4, Keypad and Compact | `label`, `helper?`, `value`, `onChange`, `a11yLabel`, `error?`, `onBlur?`, `onSubmitEditing?`, `autoFocus?`, `compact?`, `ref?`, `testID?` |
| `Slider` | §4, the slider of Quiz and EMI, and goal dates | `steps`, `index`, `onChange`, `dimmed?`, `accessibilityLabel`, `valueText`, `testID?` |
| `QuizAmountInput` | §4, Quiz | `label`, `helper?`, `optional?`, `value`, `onChange`, `scale`, `strings`, `zeroChipLabel?`, `error?`, `onSubmitEditing?`, `testID?` |
| `EmiAmountInput` | §4, EMI | `label`, `prefix?`, `suffix?`, `text`, `onChangeText`, `keyboardType` (`number-pad` · `decimal-pad`), `boxA11y`, `steps`, `index`, `onSlide`, `sliderA11y`, `valueText`, `minLabel`, `maxLabel`, `rangeA11y`, `error`, `testID` |
| `SegmentedControl` | §5 | `label`, `options`, `value`, `onChange`, `role?` (`tab` · `radio`; default `radio`), `testID?` |
| `TextField` | §6; `code` is §7 | `label`, `optionalText?`, `prefix?`, `helper?`, `error?`, `variant?` (`text` · `code`; default `text`), `ref?`, + `Omit<TextInputProps, 'style' \| 'placeholderTextColor' \| 'ref'>` |
| `FieldErrorMessage` | §6, the error line | `children`, + `ViewProps` |
| `Checkbox` | §8 | `label`, `checked`, `onChange`, `error?`, `disabled?`, `testID?` |
| `Card` | §10 | `variant?` (`default` · `outlined` · `hero`; default `default`), `onPress?`, `disabled?`, + `ViewProps` |
| `IconTile` | §11, the leading tile | `name`, `testID?` |
| `EntryRow` | §11, Entry | `icon?`, `title`, `subtitle`, `amount`, `direction` (`in` · `out`), `accessibilityLabel`, `pendingLabel?`, `rejected?`, `onPress?`, `onDelete?`, `actions?`, `testID?` |
| `BottomSheet` | §12 | `visible`, `onClose`, `onClosed?`, `children`, `testID?` |
| `ConfirmSheet` | §13 | `visible`, `title`, `body`, `cancelLabel`, `confirmLabel`, `onCancel`, `onConfirm`, `destructive?`, `testID?` |
| `StepProgress` | §16 | `step`, `total`, `from?` (default `step`), `label?` |
| `ProgressFill` | §17 and §21, the fill of a bar | `percent` |
| `MoneyRings` | §20 | `stage`, `size` (`sm` · `lg`), `highlightNext?` (default `false`), `levelUpFrom?`, `onLevelUpEnd?`, `paused?` (default `false`), `a11yLabel`, `testID?` |
| `CoinGlyph` | §25 | `size` (`16` · `20` · `24` · `48`), `testID?` (default `coin-glyph`) |
| `BadgeArt` | §26 | `badge`, `earned`, `size` (`56` · `96`) |
| `VoiceInputBar` | §30 | `label`, `placeholder`, `addLabel`, `onSubmitText`, `onAdd` |
| `ListeningRing` | §30, listening | `listening`, `children` |
| `StateIcon` | §31, the picture when it is an icon | `name` |
| `EmptyState` | §31 | `icon?`, `art?`, `title`, `body`, `action?` |
| `ArtImage` | §31, `art` | `source`, `aspectRatio`, `width?` (default `100%`), `accessibilityLabel?`, `testID?` |
| `Skeleton` | §32 | `accessibilityLabel`, `children`, `style?` |
| `SkeletonBlock` | §32 | `width?` (default `100%`), `height`, `radius?` (default `sm`), `paused?` (default `false`) |
| `Loaded` | §32, the change to content | `skeleton`, `children`, `gap?` (default `24`), `fill?` (default `false`) |
| `StatusText` | §33, Accessibility | `text`, `spoken?`, `tone?` (`info` · `error`; default `info`), `testID?`, `variant?` (default `body`), + `Pick<TextProps, 'variant' \| 'color'>` |
| `ToastHost` | §33, shown by `showToast` | `bottomOffset?` (default `16`), `closeLabel?` |
| `Disclaimer` | §34 | `text`, `testID?` |
| `ProvisionalChip` | — the Provisional chip (PRD §3) | `label`, `hint?`, `onPress?`, `testID?` |
| `Heading` | — a heading that can take the focus | `text`, `accessibilityLabel?`, `variant?` (default `title2`), `ref?`, `testID?` |
| `AnimatedList` | — motion-haptics.md | `items`, `keyOf`, `renderItem`, `listKey`, `header`, `footer?`, `onNearEnd?`, `loading?` (default `false`), `gap?` (default `0`), `contentContainerStyle?`, `testID?` |
| `AnimatedRows` | — motion-haptics.md | `children`, `gap?` (default `0`) |
| `Crossfade` | — motion-haptics.md | `value`, `children` |
| `Lottie` | — art-direction.md | `source`, `size`, `plays?` (default `1`), `stillFrame?` (default `source.op - 1`), `paused?` (default `false`), `accessibilityLabel?`, `testID?` |

---

## A. Actions and inputs

### 1. Button

| Field | Spec |
|---|---|
| Purpose | Starts an action. One primary button per screen (Plan §4 anti-repetition rules). |
| Anatomy | Pill container · label (`headline` for L and M, `callout` for S) · optional leading icon (20) or trailing "→" (the site's CTAs) · spinner slot that keeps the label's width. |
| Variants | **Primary** (filled). **Secondary** (outlined, Site `.btn-ghost`). **Tertiary** (text only), with a **neutral** sub-variant for "Skip" and "Do it later" (underlined, BRD §3.2). **Destructive**: filled for the final confirm; text for entry points such as "Delete my account" (Journeys p.3). **Inverse**: for hero cards (`surface.inverse`), lavender fill and `ink` label (Site `.btn-light`); in dark it uses the Primary variant's tokens. Sizes: **L 56** (full-width bottom CTA), **M 48** (Site `.btn` min-height 48), **S 40** + `hitSlop` to 48. L height is the BRD's 54px rounded to the 4-pt grid: **Proposed — needs sign-off**. |
| States | Default · pressed · focused (keyboard or switch access) · disabled (opacity 0.38) · loading. |
| Tokens | Primary: `primary` fill, `onPrimary` label (light 6.2:1 · dark 7.4:1); pressed `primary.pressed`. Secondary: transparent, 1.5 border `border.control`, `ink` label; pressed `tint`. Tertiary: `primary` label (6.0:1 on `bg`, 5.8:1 on `surface.cool`; on pastels use `ink`, because `primary` on lavender is 3.5:1). Neutral tertiary: `text.2` underlined. Destructive filled: `error` fill + `onError` label (5.1:1), pressed `error.strong` (7.3:1); dark: `onError` resolves to `bg` (10.9:1). Destructive text: `error` (4.9:1 on `bg`). Inverse: `surface.lavender` + `ink` (9.6:1); dark: the Primary variant's tokens (`primary` fill, `onPrimary` label, 7.4:1), because dark `surface.lavender` resolves to `surface.raised`, which is the hero card's own fill. Focus ring 2 `primary`, offset 2. Radius `pill`. Tertiary destructive: `error` label, `error.strong` while pressed, as `error` on `tint` is 4.3:1. |
| Accessibility | Role button; the accessible name is the visible label (WCAG 2.5.3). Disabled state exposed; when a disabled button blocks progress, the reason is visible next to it (quiz: "Answer the question or choose Not sure to continue"). Loading exposes busy and reads "Saving…"; repeat taps are ignored. Destructive actions go through ConfirmSheet. The other option is worded neutrally, never confirm-shaming. |
| Motion and haptics | Press: scale 0.97 over `micro` (100ms), `standard` easing (Site `.btn:active`). Reduce Motion: opacity only. No haptic for an ordinary press; the event it triggers may have one (motion-haptics.md §6). |
| Research | [NN/g deceptive patterns][nng-deceptive] · [CCPA dark patterns][ccpa] · [deceptive.design: confirmshaming][confirmshaming] · [Hick's law][hicks] |
| Screens | All. |

### 2. IconButton

| Field | Spec |
|---|---|
| Purpose | An action shown as an icon: back, close, add, mic, share, more. |
| Anatomy | 48×48 target · 24 icon · optional 40 visual circle. |
| Variants | **Standard** (no fill). **Tonal** (40 circle, `tint`; the Journeys' back button). **Filled** (40 circle, `primary`; the add bar's "+"). **Toggle** (selected state, e.g. mic listening). |
| States | Default · pressed · focused · disabled · selected. |
| Tokens | Standard and tonal: `ink` icon (14.4:1 on `tint`); pressed `tint` (standard) or `surface.lavender` (tonal). Filled: `onPrimary` icon on `primary`; pressed `primary.pressed`. Dark: tonal circle `surface.raised`; filled uses dark `primary`/`onPrimary`. Tonal pressed uses the alias `tint.pressed` (light `surface.lavender`, dark `border.subtle`, `ink` 7.2:1), because dark `surface.lavender` is the rest fill (**Proposed**, brand-and-tokens.md §3.4). |
| Accessibility | Accessible label required ("Back", "Close", "Add a spend", "Add by voice"). Toggle exposes selected. An unfamiliar action gets a visible text label instead of an icon alone. |
| Motion and haptics | Press feedback as Button. No haptic. |
| Research | [Apple accessibility][apple-a11y] (44pt) · [Android accessibility][android-a11y] (48dp) |
| Screens | Full-screen flows (back, close): P-Quiz1–P-Quiz5, P-Reveal, P-LevelUp, P-MonthlyRead, P-CheckIn and the auth screens. P-Home and P-Spends (add, mic). P-Share (close). |

### 3. Chip

| Field | Spec |
|---|---|
| Purpose | Choose from a short set: answers (Yes / No / Not sure / Not applicable), categories, "Not sure", goal types, tenure, salary date. |
| Anatomy | Pill · optional leading icon (20) · label (`callout`) · check icon when selected. Tile variant: 24 icon above the label, in a 3-column grid. |
| Variants | **Single-select** (radio). **Multi-select** (checkbox). **Not sure** (a toggle attached to an AmountInput). **Action** (`ActionChip`: a button, not an answer; a tap fills a field and nothing stays selected, e.g. the examples on P-VoiceText; CL 105). **Category** (icon + label; the 11 categories in [categories.md](../product/categories.md) §2, the user's 5 most-used first, then More; PRD §6.8). **Tile** (goal types: New phone, Trip, Emergency fund, Bike, Wedding, Education; BRD §10.2, Journeys p.11). **Day grid** (salary date 1–31 in a sheet; "31 = last day of month", BRD §10.1). More than 4 options wrap (EMI tenure 3, 6, 9, 12, 18, 24 months, BRD §9); 2–4 options that switch a view use SegmentedControl. |
| States | Unselected · selected · pressed · focused · disabled. |
| Tokens | Unselected: `bg` fill, 1 border `border.control` (3.9:1), `ink` label and icon. Selected: `primary` fill, `onPrimary` label and check (6.2:1) (Site `.lq-chip[aria-pressed=true]`). Pressed: `tint`. Dark: unselected `surface` fill; selected dark `primary` + `onPrimary`. Height 40 visual, 48 target (`hitSlop` 4 top and bottom); gap 8; radius `pill` (tile `lg`). |
| Accessibility | The group carries the question as its label. Single-select: radio role + checked. Multi-select: checkbox role + checked. A selected chip shows a check (replacing its category icon), so state isn't fill colour alone (WCAG 1.4.1). Insurance chips: Yes / No / Not sure / Not applicable (Plan §5.2); the site words "Not applicable" in context ("No family to cover", "No one depends on my income", Site `levelquiz.js`). |
| Motion and haptics | Fill crossfade `micro`. On change: iOS **selection**, Android **`Segment_Tick`**. Reduce Motion: instant. |
| Research | [GOV.UK question pages][govuk] ("I do not know" as a valid answer) · [NN/g defaults][nng-defaults] · [Apple onboarding][apple-onboarding] · [Expo haptics][expo-haptics] |
| Screens | P-Quiz1 (city: the 15 cities + "Other city", PRD §4.3), P-Quiz3 (insurance), Not sure and Nothing yet on quiz amounts, P-Entry and P-BillEdit (categories), P-VoiceText (parsed items), P-GoalEdit (tiles), P-Setup (day grid), P-EMI (tenure), P-EntryList (filters), P-CategoryMap (bucket picker). |

### 4. AmountInput

| Field | Spec |
|---|---|
| Purpose | Enter a rupee amount. In the quiz it pairs a slider with an editable amount box (D1); elsewhere it is keypad-only. |
| Anatomy | 1 Label above (`headline` in the quiz, `subhead` in forms), plus "(optional)" where optional. 2 Why-we-ask hint (`footnote`, `text.3`), e.g. "What lands in your bank after tax and PF." (Site `levelquiz.js`, taken from the BRD's screens). 3 Amount box: "₹" prefix + formatted value (tabular; `amountL` in the keypad variant, `amountM` in the quiz, EMI and compact variants; conflict-log 107, E20). No placeholder text inside. 4 Slider (quiz and EMI only): track, filled part, thumb. 5 "Not sure" chip (every quiz question, D1). 6 Helper or error line. |
| Variants | **Quiz** (slider + box + Not sure). **Keypad** (box only, autofocused, numeric keypad: P-Entry, P-Setup, P-GoalEdit, P-Deposit, P-Balance). **EMI** (slider + box, min and max printed under the track, Journeys p.5). **Compact** (a 48-high box in a list row, whose label is only spoken and whose error the row shows: P-VoiceText, interaction-pass.md VO2). Units: rupees (default), percent (EMI interest). Age: a TextField (2–3 digits) with a "Prefer not to say" chip, 18–100 (conflict-log 72). On P-Quiz4 and P-Quiz5 a **Nothing yet** chip records a real ₹0, which is different from Not sure (PRD §4.3 rule 4). "Prefer a range?" chips (research.md §B) were not adopted: D1 settles this input. |
| Behaviour | **Untouched = empty.** No default amount; the thumb shows no value; Next stays disabled until there's an answer or "Not sure" (Plan §5.2). The app does **not** copy the site's prefilled values. **Typing** opens the numeric keypad (digits only) and formats live with Indian grouping (₹1,00,000). **Slider steps** are coarse and non-linear. **Decided** (owner, 2026-12-10, conflict-log 71): the site's scales, for parity (Site `levelquiz.js`, "finer steps where most amounts sit"): salary ₹5,000–1,00,000 in ₹1,000 steps, ₹1–2L in ₹2,500, ₹2–5L in ₹10,000, ₹5–10L in ₹25,000 · spends ₹0–50,000 in ₹500, ₹50,000–1L in ₹1,000, ₹1–3L in ₹5,000 · additional income ₹0–50,000 in ₹500, ₹50,000–2L in ₹2,500 · premium ₹0–10,000 in ₹100, ₹10,000–30,000 in ₹500 · emergency fund ₹0–1L in ₹1,000, ₹1–10L in ₹10,000, ₹10–50L in ₹50,000 · investments ₹0–25,000 in ₹250, ₹25,000–1L in ₹1,000, ₹1–3L in ₹5,000. **The track can be tapped** as well as dragged (WCAG 2.5.7). **Typed values stay exact**; the thumb moves to the nearest step. Dragging writes the step value into the box. **"Not sure"** stores `unknown`, never 0; it clears the box (which reads "Not sure") and dims the slider; typing or dragging deselects it. **Validation** runs when the field loses focus, not while typing. Ranges come from the engine (e.g. salary ₹1,000–₹10,00,000, BRD §10.1; a spend ₹1–₹10,00,000, BRD §10.5). |
| States | Empty · focused · filled · Not sure · error · disabled · pre-filled from a known answer (a value the user already gave, so "no question is ever asked twice", Plan §4 stage 3; this is not a default). |
| Tokens | Box: `bg` fill (dark `surface`), 1 border `border.control`, focus 2 `primary`, error 2 `error` + icon + `error` text (4.9:1). Value `ink`, `amountL` (keypad) or `amountM` (quiz, EMI, compact); "₹" `text.2`; "Not sure" `text.3`. Slider: track 8 high, `pill`; inactive part `border.control` (3.9:1; dark resolves to `text.3`); filled part `primary`; thumb 28 visual, `bg` fill with a 3 `primary` ring and `level1` shadow (Site `.lq-range`: 8px track, 28px thumb, 3px violet ring); thumb hit area 48. |
| Accessibility | **The box is the main accessible input** (the typed path). Slider: role adjustable; value in words ("fifty thousand rupees", or "Not sure", as the site sets `aria-valuetext`); increment/decrement actions move one step. Label and hint are read before the value. Errors are announced and described in text. In code: iOS has no live regions, so `useAnnounce` tells VoiceOver. |
| Motion and haptics | The thumb follows the finger with no animation; a typed value moves it over `short` (200ms), `standard`. **No haptic per slider step** (Android: frequent events should be "very subtle"; prefer none to buzzy). Not sure chip: selection / `Segment_Tick`. Reduce Motion: the thumb jumps. |
| Research | [NN/g sliders][nng-sliders] · [Baymard keypads][baymard-keypad] · [NN/g mobile input checklist][nng-input] · [Baymard inline validation][baymard-validation] · [NN/g defaults][nng-defaults] · [NN/g steppers][nng-steppers] · [WCAG 2.5.7][wcag-drag] · [GOV.UK question pages][govuk] · [Android haptics][android-haptics] |
| Screens | P-Quiz1–P-Quiz5, P-PlanInputs, P-Setup, P-Entry, P-Balance, P-BillEdit, P-StmtReview, P-GoalEdit, P-Deposit, P-EMI. |

### 5. SegmentedControl

| Field | Spec |
|---|---|
| Purpose | Switch between 2–4 views or values: "Week / Month / Year" (Insights), "3 / 6 / 12 months" (goal "By when", default 6, BRD §10.2), loan type (EMI). |
| Anatomy | Pill track · 2–4 segments with word labels (`callout`) · selected segment. |
| Variants | View switcher (tab semantics) · value picker (radio semantics). |
| States | Selected · unselected · pressed · focused · disabled segment. |
| Tokens | Track `tint` (dark `surface.raised`); selected `primary` + `onPrimary` (6.2:1; 5.3:1 against the track); unselected labels `text.2` (8.0:1 on `tint`). Height 40 visual in a 48 target. Radius `pill`. |
| Accessibility | Views: tab role inside a tab list, selected state. Values: radio role, checked. More than 4 options → Chip group. |
| Motion and haptics | Selected pill slides over `short`, `standard`; Reduce Motion: crossfade. Selection / `Segment_Tick` on change. |
| Research | [Expo haptics][expo-haptics] · [Hick's law][hicks] |
| Screens | P-Spends and P-Insights (Activity · Insights, PRD §3.8), P-Bucket (Week / Month / Year: Plus-only in the BRD, free while Plus is off, Plan §2.3), P-GoalEdit (3 / 6 / 12 months), P-EMI (loan type). |

### 6. TextField

| Field | Spec |
|---|---|
| Purpose | Text entry: mobile number, name, email, referral code, "What was it?", PDF password, a message for the parser. |
| Anatomy | Label above (`subhead`, `ink`) + "(optional)" · field (56 high, `lg` radius) with optional prefix (+91, ₹) and suffix (clear, show/hide) · helper (`footnote`, `text.3`) · error (`footnote`, `error`, leading icon) · counter where there's a limit ("What was it?" 40 characters, BRD §10.5). |
| Variants | **Text**. **Phone** (+91 fixed, 10 digits starting 6–9, BRD §4.2). **Email** (optional; format checked only if filled). **Name** (2–50 letters and spaces, BRD §4.3). **Referral code** (optional, pre-filled from the invite link, Plan §3 B). **Password** for statement PDFs: show/hide; hint "Usually your customer ID or date of birth" (BRD §11.5); the copy must say it is the file's own password, never a net-banking password (Plan §3 rule 8). **Multiline** ("Type it like a message", BRD §11.3). In code these are `TextField` props (`prefix`, `keyboardType`, `secureTextEntry`, `multiline`, `maxLength`), not separate variants; only `code` is a variant (§7). |
| States | Empty · focused · filled · error · disabled · read-only. |
| Tokens | Fill `bg` (dark `surface`); 1 border `border.control`; focus 2 `primary`; error 2 `error` + icon; text `ink` `body`; prefix `text.2`; helper `text.3` (6.5:1; dark 7.8:1). |
| Accessibility | Visible label always; no placeholder used as a label. Input purpose set for autofill (`textContentType`/`autoComplete`: tel, name, email; WCAG 1.3.5). The keyboard matches the content. Errors on blur or submit, in words that say how to fix it ("Enter a valid 10-digit mobile number", BRD §4.2). On submit, focus moves to the first error. Never asks for data the app already has (WCAG 3.3.7). |
| Motion and haptics | Border colour change `micro`; error text fades in `short`. Error haptic (error / `Reject`) only when a submit fails, never per keystroke. |
| Research | [NN/g mobile input checklist][nng-input] · [Baymard inline validation][baymard-validation] · [WCAG 3.3.7][wcag-redundant] |
| Screens | P-Phone, P-Name, P-Quiz1 (age, PRD §4.3), P-Entry, P-StmtUpload, P-VoiceText, P-ProfileEdit, P-PhoneChange, P-BillEdit. |

### 7. OTPField

In code this is `TextField variant="code"` (WS3 `packages/ui`), not a separate component.

| Field | Spec |
|---|---|
| Purpose | Enter the 6-digit sign-in code. |
| Anatomy | Label ("Enter OTP") · **one** field with large, widely spaced digits (`amountM`, tabular) · status line ("Didn't get it? Resend in 0:24", Journeys p.2) · Resend link · "Get the code on WhatsApp" link after the 2nd resend. |
| Variants | None. Multi-box OTP inputs are reported buggy on iOS 26, so the Journeys' six boxes become one field (Stack §4; Plan §6 Auth). |
| Behaviour | **Android:** SMS Retriever fills the code with no SMS permission (11-character app hash, SMS ≤140 bytes). **iOS:** `textContentType="oneTimeCode"` with the domain-bound last SMS line `@paisaroll.com #123456` (Plan §6). Paste allowed; numeric keypad. Resend after a 30s countdown; WhatsApp fallback after the 2nd resend. A code lasts 5 minutes; 3 wrong codes lock sign-in for 15 minutes: "Too many tries. Try again in 15 minutes." (BRD §4.2). Verify is enabled at 6 digits (and once the required consents are ticked, if they share the screen). `FLAG_SECURE` on every OTP screen; iOS hides the content in the app switcher (**Proposed**; Plan §8; PRD §3.7). |
| States | Empty · typing · complete · verifying · wrong code · expired · locked · resend available · sending. |
| Tokens | As TextField. Links: tertiary Button. |
| Accessibility | Label "One-time code, 6 digits". Autofill and paste mean no memory or transcription test (WCAG 2.2 SC 3.3.8; accessibility.md §2). The countdown isn't read every second; "You can resend the code now" is announced once. Errors announced. |
| Motion and haptics | Wrong code: one error haptic (error / `Reject`), no shake. Success moves on with no extra haptic. |
| Research | [WCAG 3.3.7][wcag-redundant] · Stack §4 (SMS Retriever, `oneTimeCode`, iOS 26 multi-box issue) |
| Screens | P-OTP; P-PhoneChange, P-Export and P-Delete (each needs a fresh OTP, Plan §6 Sessions). |

### 8. Checkbox

| Field | Spec |
|---|---|
| Purpose | The three required ticks on P-Consent: "I'm 18 or older", agreeing to the Terms and the described use of details, and account messages by SMS and WhatsApp (PRD §5.4; the BRD's §4.2 had two). Also per-purpose consents (statement reading, BRD §11.5). |
| Anatomy | 24 box inside a full-width row of at least 48 · label (`body`) stating what is agreed · document links as **separate rows** above the box (each a 48 target) rather than inline links · hint above the disabled Continue button, naming the three required ticks (PRD §5.4). |
| Behaviour | **Never pre-ticked**: consent needs "a clear affirmative action" (DPDP s.6). One purpose per box. Withdrawing later is as easy as giving (You → Privacy; Plan §5.2). |
| States | Unchecked · checked · focused · error (required box not ticked on submit) · disabled. |
| Tokens | Unchecked: 2 border `border.control`. Checked: `primary` fill + `onPrimary` tick. Label `ink`. |
| Accessibility | Checkbox role + checked state; the whole row toggles. |
| Motion and haptics | Tick crossfade `micro`. No haptic (not in the haptics map). |
| Research | [DPDP s.6][dpdp6] · [DPDP Rules, SCC Online][dpdp-rules] (separate, plain-language notice) · [NN/g deceptive patterns][nng-deceptive] |
| Screens | P-Consent, P-StmtUpload. |

### 9. Switch

| Field | Spec |
|---|---|
| Purpose | A setting that takes effect at once: daily reminder (9pm, time editable), haptics, notification types, consent withdrawal. |
| Anatomy | ListRow with title, subtitle ("Daily log reminder at 9 pm", Journeys p.3) and the platform's native switch. |
| States | On · off · disabled · focused. |
| Tokens | On track `primary`; off track must keep 3:1 against its background (verify the native default in G3). |
| Accessibility | Switch role with on/off state; the label is the row title; side effects are announced. |
| Motion and haptics | Native. No extra haptic. |
| Research | research.md §B Settings ("Make haptics optional") |
| Screens | P-You (haptics), P-Reminders, P-Privacy, P-StmtReview (one per found item), P-BillEdit (repeat). |

---

## B. Containers and navigation

### 10. Card

| Field | Spec |
|---|---|
| Purpose | Group related content. |
| Anatomy | Container (`xl` radius, padding 16, or 20 for hero cards) · optional header (title `title3` + action link) · body · optional footer action. |
| Variants | **Default**: `surface.cool`, `level1`. **Outlined**: `bg` + 1 `border.subtle`, no shadow. **Hero**: `surface.inverse` with `text.onInverse`, secondary `onDark.muted`, accents `accent.onInverse` (the Journeys' black cards: balance, money type, EMI result, coins balance; Site `.lq-miss` "What you might be missing"). **Highlight**: `surface.lavender`, `ink` text only. **Info**: `tint` + info icon, `text.2` body (e.g. the salary-credit note, BRD §10.1). **Prompt**: default card + one Button (e.g. the persistent "Find your money level" card on the skip path, D2). **Outdated**: dashed `border.control` border, "Outdated · 8 days ago", amount in `text.3` (still ≥4.5:1) (BRD §10.6). **Tile**: 2- or 3-up (theme previews, reward tiles, the EMI tile). |
| States | Static · pressable (pressed: `tint` overlay; dark `surface.raised`) · focused · loading (Skeleton) · disabled. |
| Tokens | As listed. Dark: default → `surface`; hero → `surface.raised`; highlight → `surface.raised` + 1 `primary` border; info → `surface.raised`. |
| Accessibility | A pressable card is one element whose label combines title, key value and hint; buttons inside it are separate elements. Pressable cards show a chevron or "View details", so they read as controls. Hero amounts read as words. |
| Motion and haptics | Press feedback as Button. Content changes crossfade `short`. |
| Research | [NN/g progressive disclosure][nng-progressive] · [Apple charting][apple-charts] ("Keep a chart simple") · [Copilot Money][copilot] |
| Screens | All. |

### 11. ListRow

| Field | Spec |
|---|---|
| Purpose | One item in a list. |
| Anatomy | Leading icon tile (40, `md`) · title (`headline`) · subtitle (`subhead`, `text.2` or `text.3`) · trailing slot: amount (`amountM`), chevron, Switch, status word, tag, or small Button. |
| Variants | **Navigation** (chevron). **Entry** ("Lunch · Food · 1:15 pm · −₹250", Journeys p.12); in the current cycle it also swipes, see Swipe below. **Bill** ("Credit card bill · Due 5 Dec · ₹8,200", Journeys p.14). **Toggle**. **Status** (consents: "Accepted", "On", "Withdraw"; Journeys p.3). **Task** (earn coins: progress + "+20" tag, Journeys p.4). **Action** (add-sheet options with a one-line description, Journeys p.12; PRD §6.7). One action row is **No spend today**: shown only while today has no entries, one tap records today as a no-spend day, which counts as the day's entry for the streak and earns the no-spend coins (owner decision, CL 33). It confirms with a Toast and the `spendSaved` haptic (**Proposed**: the map has no event of its own for the marker). **Fact** (insight facts with an icon, Journeys p.16). |
| Swipe (Entry) | On P-Spends and P-EntryList, a swipe to the left shows two labelled buttons behind the row: **Edit** (secondary) and **Delete** (destructive). The swipe alone never edits or deletes. Delete asks nothing first: the row goes at once and the Undo toast shows (§33; CL 98, Q33). Closed cycles, and salary, bill and goal rows, don't swipe. A closed row ignores swipes to the right, which are the iOS back gesture. In code: `SwipeRow` (`apps/mobile`) around `EntryRow` (`packages/ui`). |
| Where rows lead | A category on P-Bucket opens its entries for this cycle, on a P-EntryList titled with the category (the title is **Proposed**); moving a category is a button under the list (CL 98, Q34). An earn task on P-Rewards opens where it is done, and an earned one doesn't open; the 7-day task also draws one dot a day, filled when done, beside its words (CL 98; the routes and dots only on that task are **Proposed**). |
| States | Default · pressed · focused · disabled · selected · pending (not synced: clock icon + "Not synced yet") · deleted (Undo toast). |
| Tokens | Background inherits; inset dividers `border.subtle`; icon tile `tint` + `primary` icon (dark `surface.raised` + `primary`). Minimum height 56 for one line, 72 for two: **Proposed**. |
| Accessibility | The whole row is one element: "Lunch, Food, 1:15 pm, two hundred fifty rupees spent". Role button (navigation) or switch (toggle). Any swipe action has a non-gesture alternative in the edit sheet (WCAG 2.5.1). Edit and Delete are also custom actions on the row; the buttons behind it are hidden from screen readers. The task dots are hidden too, as the words say the same. From 1.3× text (**Proposed**, as P-Home's level card) the amount goes under the words, and the title is never cut. |
| Motion and haptics | Press feedback. A new row fades in over `short` after a save; a deleted row collapses over `short` with an Undo toast; Undo brings it back like a new row. Reduce Motion: both at once. |
| Research | [NN/g empty states][nng-empty] · [Doherty threshold][doherty] |
| Screens | P-Spends, P-EntryList, P-Bills, P-You, P-Privacy, P-Reminders, P-Rewards, P-CoinHistory, P-Referral, P-Bucket, P-DayMap, P-StmtPattern, P-StmtReview, P-VoiceText, P-AddSheet, P-CyclePicker, P-Help, P-Legal, P-Reveal (next steps). |

### 12. BottomSheet (add spend)

| Field | Spec |
|---|---|
| Purpose | A quick task over the current screen. Above all, **add a spend** in a few seconds. |
| Anatomy (add spend) | Grabber · title "Add a spend" + Close · AmountInput (keypad variant, autofocused, keypad open) · "What was it?" TextField (optional, 40 characters; categorises automatically, e.g. "Swiggy" → Eating out, categories.md §10) · category Chips, the user's 5 most-used first, then "More" for all 11 (PRD §6.8; categories.md §2) · date chip "Today" (any day in the current cycle; the previous cycle within 7 days of its close, conflict-log 63; never in the future; PRD §6.8) · Save (Button L). |
| Behaviour | Keypad first → category → save (Plan §5.2). **Proposed** (PRD §6.8 is silent on preselection): the most-used category is preselected and a matched description overrides it (NN/g: frequently used values as defaults, research.md §B). **No amount is ever prefilled.** Responds within 400ms (Doherty). Works offline (saved to the outbox). Save closes the sheet, shows "Saved ₹250" (BRD §10.5) and updates ₹ a day. Limits ₹1–₹10,00,000 (BRD §10.5). |
| Left after this | While a spend is added or edited, "Left until salary after this" and the amount show under the AmountInput and follow the typing (PRD §6.9; CL 98). Plain `ink`, no colour change. Hidden when the result is below zero. Also hidden while the balance is outdated, for income and investments, and for a changed spend whose counted amount the phone doesn't know (**Proposed**). |
| Variants | Add spend · add income · update balance (BRD §10.4) · edit entry (Delete closes the form and shows the Undo toast, with no question first; CL 98, Q33) · salary date (Chip day grid) · category remap (D4) · goal deposit. |
| States | Opening · editing · keyboard up (Save stays visible above the keyboard) · saving · saved · error · offline. |
| Tokens | Sheet `bg`, opaque (dark `surface.raised`); `xl` top corners; `level3`; grabber `border.control`. Scrim: `ink` (dark `bg`) at 0.4 (`SCRIM_OPACITY` in packages/ui; **Proposed**, not yet a design token). |
| Accessibility | Modal: focus moves to the amount field and stays in the sheet; Android back and a visible Close button dismiss it, not only a swipe (WCAG 2.5.1, 2.5.7); focus returns to the trigger. The "left after this" amount is read out in words once typing pauses for 1s (**Proposed**). Never glass behind numbers (Plan §5.3). |
| Motion and haptics | Enter `medium` (300ms) `emphasizedDecelerate`; exit `short` (200ms) `emphasizedAccelerate`; Reduce Motion: fade over `short`. No decorative motion (Plan §5.2). Save: iOS **light impact**, Android **`Confirm`**. Failed save: error / `Reject`. |
| Research | [Doherty threshold][doherty] · [Apple motion][apple-motion] (no decorative motion on frequent actions) · [Android haptics][android-haptics] · [Baymard keypads][baymard-keypad] · [NN/g defaults][nng-defaults] |
| Screens | P-Entry (add a spend), P-AddSheet (option list), P-Balance, P-Deposit, P-Setup (salary date), P-BillEdit, P-CyclePicker, P-HowCalc, P-StreakSheet, P-BadgeSheet, P-MoneyType, P-NotifPrime, P-AnalyticsCard, P-RootWarning, P-Share. |

### 13. ConfirmSheet

| Field | Spec |
|---|---|
| Purpose | Confirm an action that spends coins, destroys data or can't be undone. |
| Anatomy | Title as a question ("Use 50 coins for a streak freeze?", following BRD §13.5) · body stating the consequence in plain words · the safe choice ("Cancel" or "Keep …") as the filled primary Button, first · the action below it: secondary, or the filled destructive Button. As built in `ConfirmSheet.tsx` (conflict-log 107, E21). |
| Variants | **Standard** (redeem coins: freeze, Wrap theme). **Destructive** (delete entry; delete goal, saying so if a goal reward will be reversed: only coins still unspent are taken back and the balance never goes below zero (BRD §13.4; owner decision, CL 34); log out; withdraw consent; delete account, followed by OTP, Plan §3 G). **Acknowledge** (one button): **not built**. |
| Behaviour | Neutral labels; the safe option is never hidden or styled as an afterthought. No countdowns or "today only" pressure (Plan §5.2). Account deletion explains what the law requires us to keep and the 30-day window (BRD §14.2; Plan §3 G). |
| States | Open. **Not built**: confirming (button loading) and error (Button has no loading state). |
| Tokens | As BottomSheet; destructive action uses the destructive filled Button. |
| Accessibility | Modal; focus on the title; initial focus never on the destructive action; Android back cancels. Covers WCAG 2.2 SC 3.3.4 for financial and data actions (accessibility.md §2). |
| Motion and haptics | As BottomSheet. No haptic. |
| Research | [CCPA dark patterns][ccpa] · [deceptive.design: confirmshaming][confirmshaming] · [NN/g deceptive patterns][nng-deceptive] |
| Screens | P-FreezeSheet, P-Themes, P-Entry, P-BillEdit, P-GoalDetail, P-CategoryMap, P-Reveal ("Start again"), P-You (log out), P-Privacy, P-Delete. |

### 14. Header

| Field | Spec |
|---|---|
| Purpose | Name the screen and hold its top-level actions. |
| Variants | **Home**: greeting by time of day ("Good morning, <first name>": morning 5–12, afternoon 12–17, evening 17–5; BRD §4.4) + CoinPill + StreakChip. Settings live in the You tab (Plan §4). **Tab root**: native large title (Spends, Goals, You). **Pushed screen**: native back + title. **Full-screen flow** (quiz, reveal, monthly read, check-in): Back or Close IconButton + StepProgress + optional "Do it later" (D2). |
| States | Default · scrolled (native collapse) · offline indicator ("No internet" line where a feature needs the network; BRD §18.3). |
| Tokens | Native bars use iOS 26 system materials (the only place Liquid Glass appears); title `ink`; tint `primary`. Custom headers sit on `bg`. |
| Accessibility | The screen title is a heading and the first thing read; focus moves to it on screen change. Back is labelled "Back". |
| Motion and haptics | Native transitions only. |
| Research | [Apple materials][apple-materials] · [NN/g Liquid Glass][nng-glass] · [NN/g wizards][nng-wizards] (Back keeps answers) |
| Screens | All. |

### 15. TabBar

| Field | Spec |
|---|---|
| Purpose | Top-level navigation: **Home · Spends · Goals · You** (Plan §4; the site's app preview uses the same four). |
| Anatomy | Expo Router native tabs: icon + label per tab. |
| Behaviour | iOS 26 system tab bar (Liquid Glass); Android Material bottom navigation. Hidden in full-screen flows: quiz, reveal, monthly read, check-in (Plan §4). Labels always shown. No promotional dots or badges: **Proposed** (CCPA lists nagging). |
| States | Selected · unselected · focused. |
| Tokens | Selected tint `primary` (6.0:1 on `bg`; dark 10.5:1); unselected uses the system colour (checked in G3). Icons: brand-and-tokens.md §7. |
| Accessibility | Native semantics; the platform's "tab, 2 of 4" count is fine. Large-text handling is the system's. |
| Motion and haptics | System default; nothing custom. |
| Research | [Apple materials][apple-materials] · [NN/g Liquid Glass][nng-glass] · Stack §1 (native tabs stable in Expo SDK 58) · [CCPA dark patterns][ccpa] |
| Screens | P-Home, P-Spends, P-Goals, P-You and the screens pushed inside them; hidden on full-screen flows (Screens, "Tab bar"). |

### 16. StepProgress

| Field | Spec |
|---|---|
| Purpose | Show position in the fixed 5-step quiz: "Step 2 of 5" (Plan §5.1 principle 1). |
| Anatomy | Five segments (4 high, `pill`, gap 4; Site `.lq-bar` uses 5px segments) + the text "Step 2 of 5" (`footnote`, `text.2`). |
| States | Done · current · upcoming. |
| Tokens | Done and current `primary`; upcoming `tint` (decorative: the text carries the meaning). |
| Accessibility | Segments hidden; "Step 2 of 5" is part of the question heading, as the site's screen-reader text does ("Step 2 of 5. …"). A step count is not a score. |
| Motion and haptics | Segment fills over `short`. No haptic. |
| Research | [GOV.UK question pages][govuk] (show the total only when it's reliable) · [NN/g wizards][nng-wizards] |
| Screens | P-Quiz1–P-Quiz5. P-CheckIn uses StoryCard progress segments instead. |

---

## C. Data and progress

### 17. PlanBar

| Field | Spec |
|---|---|
| Purpose | The monthly plan and plan-vs-actual as labelled horizontal bars with values printed (Plan §5.2 Reveal; §3 F). |
| Anatomy | Group title ("Your monthly plan") · one row per bucket: label (`headline`), value (`amountM`), optional line below (`footnote`: "% of salary" or "Planned ₹5,000 · Spent ₹3,200") · bar (8 high, `pill` track). |
| Variants | **Plan** (Essentials · Emergency · Lifestyle · Monthly Roll · Investing; Plan §3 A). **Plan vs actual** (actual solid, planned as an outline marker or hatch; Plan §3 rule 4). **Summary** (one bar: the quiz's live "spent / left" line, "₹X spent · ₹Y left", Site `levelquiz.js`; over salary → "₹5,000 more than your salary" in `ink`, with no red or alarm styling, PRD §4.3). **Essentials overspend** shown on its own with an "update your plan" suggestion (D5). |
| States | Default · provisional ("Provisional" label when answers were "Not sure"; Identity §3) · loading (Skeleton) · zero bucket (a real ₹0, distinct from unknown). |
| Tokens | Track `tint` (dark `surface.raised`); fill `primary` (5.3:1 against the track; dark 8.1:1); planned marker 2 `ink` line with a 2 `bg` gap on each side, so it stays visible on both the track and the fill; labels `ink`; lines below `text.2`. The "Planned ₹… · Spent ₹…" line under each bar is mandatory: the marker never carries the numbers alone. One fill for every bucket: each row has its own label (brand-and-tokens.md §3.8). |
| P-Insights | One line per bucket (interaction-pass.md IN3; CL 105): the name, and the "Planned · Spent" line beside it, or under it when both don't fit. The status has an icon: a check circle for "Within plan", an info circle for the rest (**Proposed**). Buckets with ₹0 planned and ₹0 spent fold into "Nothing planned or spent: …", which opens them. An unknown plan never folds. |
| Accessibility | Each row is one element: "Emergency, seven thousand five hundred rupees a month". The group title is a heading. Colour is never the only cue. |
| Motion and haptics | Reveal only: bars wipe in over `xlong` (700ms) after a 300ms delay (Site `levelquiz.css` `lq-wipe .7s … .3s`). Elsewhere static; changed values crossfade over `short`. Reduce Motion: no wipe. |
| Research | [NN/g chart types][nng-charts] · [Apple charting][apple-charts] · [WCAG 1.4.11][wcag-nontext] · [YNAB method][ynab] · [11:FS payday playbook][11fs-payday] |
| Screens | P-Quiz2 (summary), P-Reveal, P-Plan, P-Insights, P-Bucket, P-MonthlyRead. Home shows the money card, not a plan chart (PRD §6.2). |

### 18. BarChart

| Field | Spec |
|---|---|
| Purpose | Simple vertical bars over time: 6 months of spending with the highest highlighted (BRD §11.7), the last 3 months (BRD §12.4), average by weekday (BRD §12.5). |
| Anatomy | Title · bars (`sm` top corners) · value printed above each bar (`caption`, `ink`) · axis labels (`caption`, `text.3`) · optional "Highest" label. |
| States | Default · loading · not enough data (EmptyState line). |
| Tokens | Bars `tint` or `surface.blue`; highlighted bar `primary` + the word "Highest". Dark: `surface.raised` bars, `primary` highlight. Gridlines none or `border.subtle`. |
| Accessibility | Title + summary label ("Average spend by weekday. Highest on Saturday: one thousand one hundred fifty rupees"); the bars are also exposed as a list in reading order. When tappable, each bar is a button that says whether it's selected. Labels give the month in full. Above 100% text the columns widen with it and the chart scrolls sideways, so no amount or word is cut (accessibility.md §7). |
| Tappable (P-Bucket) | Interaction-pass.md IN2; CL 105. The whole column is the target. The selected bar is the `primary` one; "Highest" stays as a word. Below the bars: "Dec: ₹12,000 so far" and **See entries**. The newest cycle starts selected, and columns are at least 60 wide so amounts aren't cut; a year scrolls sideways, opening at the newest (**Proposed**). |
| Motion and haptics | None; bars appear in place. |
| Research | [NN/g chart types][nng-charts] · [Apple charting][apple-charts] · [Copilot Money][copilot] |
| Screens | P-StmtPattern (6 months), P-Bucket (last 3 months), P-DayMap (weekday averages), P-Insights, P-MonthlyRead. |

### 19. Ladder

> **Superseded look (2026-12-23):** the visuals of this section follow [direction-ac.md](direction-ac.md) (conflict-log 104). Data, copy and accessibility rules here still hold.

| Field | Spec |
|---|---|
| Purpose | Show the five money identities and where the user stands, on the quiz result (D3). |
| Anatomy | Five rows, one per identity: a 24 ring glyph (filled for passed and current, outlined for future), the short name (`callout`: Rookie, Grinder, Strategist, Money Master, High Roller), and "You're here" (`caption`) on the current row. A row opens a sheet with that identity's name and tagline only (conflict-log 98, Q38). **No numbers** (Plan §3 rule 1). |
| Variants | One vertical list at every size; a row wraps at large text. |
| States | **Future**: 2 `border.control` ring outline, `text.3` name. **Passed**: 6 `primary.light` ring, `text.2` name. **Current**: 6 `primary` ring, name in `primary.pressed` (dark `ink`) + "You're here". **Provisional**: adds the provisional note. |
| Tokens | As above; ring colour is supplementary: the ring's thickness and the words "You're here" carry the meaning. |
| Accessibility | A list labelled "Money levels: The Rookie, The Grinder, you're here, The Strategist, The Money Master, The High Roller."; each row is a button that reads its name ("The Grinder, you're here"). Never "level 2" or "2 of 5". Names come from config (D11). |
| Motion and haptics | On the fresh reveal the rows' rings light in order, 70ms apart, `medium` each; covered by the reveal's single success haptic. P-Level and Reduce Motion: final state. |
| Research | [Goal-gradient effect][goal-gradient] · [Nunes & Drèze: endowed progress][endowed] · Identity §2 |
| Screens | P-Reveal, P-Level. |

### 20. MoneyRings (was BridgeScene)

> **Superseded look (2026-12-23):** the visuals of this section follow [direction-ac.md](direction-ac.md) (conflict-log 104). Data, copy and accessibility rules here still hold.

| Field | Spec |
|---|---|
| Purpose | The ongoing story on Home: the identity decides how many planks are built; the user's highest-priority real gap decides the obstacle (Bridge §1–3; D3). |
| Anatomy | Five concentric rings of four arcs, drawn with react-native-svg ([direction-ac.md](direction-ac.md) §3.1). The identity, tagline, "Next: …" and the obstacle line are text beside or under it (direction-ac.md §3.2–3.3). |
| Props | `stage` (as before: `no_quiz` · `rookie` · `grinder` · `strategist` · `money_master` · `high_roller`, the only level value the API sends). `size`: `sm` 120, `lg` 240. `highlightNext`: boolean. `levelUpFrom`: the previous stage, on P-LevelUp only. `onLevelUpEnd`: called once as the tick completes. `paused`: settles it while its screen isn't focused. `a11yLabel`: words only. It fills the engine's count for the stage (`BRIDGE_PLANKS`: Rookie 2, Grinder 8, Strategist 12, Money Master 16, High Roller 20); with no quiz it fills none, although the engine's table says 8 (conflict-log 106). |
| Story states | **No quiz**: every ring empty, "Spends money without a clear monthly plan" (`unplanned`) + the "Find your money level" prompt card (D2). **Rookie** 2 · **Grinder** 8 · **Strategist** 12 · **Money Master** 16 · **High Roller** 20 (every ring full). The obstacle is the first applicable real gap in priority order (Bridge §2–3). "Not sure" never triggers a scene (Site `levelquiz.js`). |
| Variants | One. |
| States | Ready · level-up · settled (off-screen, unfocused or in the background: last frame, never replayed) · reduced motion. Loading and error: direction-ac.md §3.1. |
| Tokens | direction-ac.md §3.1: filled `primary`; passed rings `primary.light`; empty `tint` (dark `surface.raised`); next arc 2 `primary` outline. |
| Accessibility | One image element with a **words-only** label, e.g. "You're The Grinder. Next: build your emergency fund to one month's salary." (Plan §5.2). Never "12/20", "8 of 20" or "ring 3" (Plan §3 rule 1; Bridge §3: plank counts "are storytelling milestones, not visible financial scores"). The obstacle line is visible text, not only animation. |
| Motion and haptics | Runs once and rests. Level-up: direction-ac.md §3.4 (heading, arcs ≤ `hero`, ring glow, tick, one success haptic as the tick completes). Reduce Motion: new arcs fade in, already in their last frame. |
| Research | [Goal-gradient effect][goal-gradient] · [Nunes & Drèze][endowed] (the head start needs a stated reason) · [Apple charting][apple-charts] (accessibility labels) |
| Screens | P-Home (`sm`, level card), P-Level and P-LevelUp (`lg`). |

### 21. GoalProgress

| Field | Spec |
|---|---|
| Purpose | Progress to a goal: the emergency fund (a system goal fed by the plan) and custom goals (Plan §3 D). |
| Anatomy | Icon tile · goal name ("Saving for a new phone") · percent (`headline`) · bar (8, `pill`) with milestone ticks at 25, 50 and 75% · "₹6,000 of ₹15,000 · by Mar" (`subhead`) · pace ("₹75 a day") · optional "Add money" action (Journeys p.12). |
| Variants | **Compact** (P-Spends goal card, P-Goals). **Full** (P-GoalDetail with deposits and milestones). **Suggested** (the next milestone as a suggestion, e.g. "Emergency fund ₹50,000 → The Strategist", Plan §4 stage 4; never forced). |
| States | Not started (0%) · in progress · milestone reached ("50% done" tag) · achieved (100% + Goal Achiever badge) · deposit pending (offline). |
| Tokens | Track `tint`; fill `primary`; ticks are 2dp `ink` marks with a 2dp `bg` gap (shape, not colour). Dark: `surface.raised` track, `primary` fill. Text `ink`, `text.2`. |
| Accessibility | Progress-bar role with a value text: "Saving for a new phone: forty percent. Six thousand of fifteen thousand rupees, by March." Only real deposits count; a planned saving never counts as done (Plan §3 rule 4). |
| Motion and haptics | The bar grows over `medium`, `standard`, after a deposit; the deposit save itself is light impact / `Confirm`. No success haptic for milestones (Plan §5.5; §0.6 S1, resolved); the celebration sheet has none. Reduce Motion: instant. |
| Research | [Jupiter Pots][jupiter] · [Mobbin: progress indicators][mobbin-progress] · [Goal-gradient effect][goal-gradient] · [Duolingo: improving the streak][duolingo-improving] |
| Screens | P-Goals, P-GoalDetail (25/50/75/100% markers; the By when? slider sits below, interaction-pass.md GD1), P-Spends (goal card), P-GoalEdit (suggested), P-MonthlyRead. |

### 22. Heatmap (day map)

| Field | Spec |
|---|---|
| Purpose | Day-by-day spending for the current cycle (C4; BRD §12.5). |
| Anatomy | Title ("Your month, day by day") · weekday header S M T W T F S (BRD: S–S columns) · day cells with the date inside · legend "Less … More" using the same patterns · facts as text below: no-spend days vs last month, biggest weekday average, biggest day (BRD §12.5) · "List view" toggle. |
| Bands | From config (`insights.daymap_bands_inr = [300, 800]`, PRD §8.5): under ₹300; ₹300–799; ₹800 and above. A **no-spend day** is a day the user marked with "No spend today"; a day with nothing logged is not one (owner decision, CL 33; §0.6 S4). **Proposed — needs sign-off**, patterns so colour is never alone (Plan §5.2): **no-spend** = `bg` fill, `border.control` outline and a small check; **nothing logged** = `bg` fill, no outline, a short dash glyph in `text.3`; **low** = `tint` + a dot; **mid** = `surface.lavender` + a short bar; **high** = `primary` fill with the date in `onPrimary`. **Today**: 2 `ink` outline. **Future days**: dashed `border.control` outline (BRD; PRD §8.5). The legend names every state in words. |
| States | Loading · part of the cycle done · empty (EmptyState) · offline (cached) · list view. |
| Tokens | As above; dates `ink` (on `bg`, `tint`, lavender) or `onPrimary` (on high). Dark (**Proposed**): no-spend `surface` + `border.control` outline and check; nothing logged `bg` + `text.3` dash; low `surface.raised` + `text.3` dots; mid `surface.raised` + `text.3` hatch; high `primary` with an `onPrimary` date; today 2 `ink` outline. Low and mid share a fill, so the pattern carries the difference. |
| Accessibility | Each cell is a button: "Saturday 28 November: high spending day, one thousand four hundred twenty rupees. Opens that day's spends." No-spend days read "No-spend day"; days with nothing logged read "Nothing logged". **List view** gives the same data as a list and is what large text (1.3 times and up, `useLargeText`) opens, until the user picks a view (conflict-log 107, M11). Cells are 44 with 4 gaps so each hit area is 48 (12 side padding on narrow phones). In the calendar at large text a cell grows taller, so its date is never cut. |
| Motion and haptics | None; tapping a cell opens that day (native push). |
| Research | [NN/g chart types][nng-charts] · [Apple charting][apple-charts] · [WCAG 1.4.11][wcag-nontext] · Plan §5.2 (labels or patterns) |
| Screens | P-DayMap; a day opens P-EntryList for that day (PRD §8.5). |

### 23. RevealChecklist

| Field | Spec |
|---|---|
| Purpose | The short staged screen before the identity: real checks shown as lines, emergency fund, then insurance, then investing (Plan §5.2). |
| Anatomy | Three rows: status icon (pending ring → check) + label (`headline`). No progress bar and no percentage. Pattern from the Journeys' "Checking your eligibility" list (Journeys p.8: done, in progress, not started). |
| Behaviour | Total ≤ 2s; tap anywhere, or the visible Skip button, to skip. Shows only checks that really ran on the user's answers. |
| States | Running · skipped · done. |
| Tokens | `bg`; check icon `primary`; pending ring `border.control` (3.9:1 light, 7.8:1 dark; non-text); labels `ink`. |
| Accessibility | One polite announcement ("Checking your emergency fund, insurance and investing"), then focus moves to the identity heading. Lines are not announced one by one. |
| Motion and haptics | Timeline in motion-haptics.md §6.1. No haptic until the identity appears, then one success. |
| Research | [Growth.design: labour perception][growth-labor] · [NN/g progress indicators][nng-progress] |
| Screens | P-Reveal. |

---

## D. Habits and rewards

### 24. StreakChip

| Field | Spec |
|---|---|
| Purpose | The daily logging streak and the freezes held (D6). |
| Anatomy | Pill: flame icon + "12-day streak" (`callout`, tabular) · freeze indicator: a snowflake per held freeze (0–2) or "2 freezes ready". |
| Behaviour | One entry, or a "No spend today" marker, a day keeps the streak (Plan §5.2; PRD §9.5; CL 33). A held freeze applies itself on a missed day, and the next open says so ("Freeze used yesterday. Your streak is safe."). A broken streak gets a fresh-start message, never shame, and there is no repair (D6). No countdowns or pressure to buy freezes. A freeze costs 50 coins; hold at most 2 (D6). Values are server-authoritative; "pending" shows while syncing (Plan §6). |
| States | No streak yet ("Start a streak", PRD §6.2) · active (logged today) · not logged today (a plain reminder, no timer) · freeze used · fresh start · pending. |
| Tokens | Pill `tint` (dark `surface.raised`); text `ink`; icons `primary`. |
| Accessibility | "12-day streak. 2 streak freezes ready." Opens streak details in Rewards. A day count is a count, not a score. |
| Motion and haptics | The count crossfades over `short`; no celebration for a daily log beyond the save haptic. Reduce Motion: instant. |
| Research | [Duolingo: streaks and commitment][duolingo-streaks] · [Duolingo: streak builds habit][duolingo-habit] · [Decision Lab: streak creep][decisionlab] · [CCPA dark patterns][ccpa] |
| Screens | P-Home (opens P-StreakSheet), P-Rewards, P-CheckIn. |

### 25. CoinPill

| Field | Spec |
|---|---|
| Purpose | The coin balance; tapping it opens Coins (BRD §5, §13.2). |
| Anatomy | Pill: `CoinGlyph` 20 (direction-ac.md §3.6, **no ₹ sign**) + balance (`callout`, tabular). |
| Behaviour | Balance = sum of the ledger, refreshed when Home opens (BRD §5). Never shown as rupees or with ₹ (BRD §13.1). Never below zero: a reversed goal reward takes back only coins still unspent (owner decision, CL 34). Coins can't be bought, cashed out or linked to loans (Plan §3 rule 7). Server-authoritative: "+20 pending" while syncing (Plan §6). |
| States | Default · pending. Offline shows the last value the app has. **Not built** (checked in `home/HomeScreen.tsx` and `home/ui/CoinPill.tsx`, conflict-log 107, E22): the loading skeleton (Home hides the pill until the balance loads) and the offline clock icon. |
| Tokens | Pill `tint` (dark `surface.raised`); text `ink`; glyph decorative. |
| Accessibility | "420 coins. Opens rewards." Pending: "420 coins, 20 pending." |
| Motion and haptics | The number crossfades over `short`; no rolling counter. No haptic. |
| Research | [PRS: Online Gaming Act summary][prs] (money-convertible tokens count as stakes) |
| Screens | P-Home (opens P-Rewards), P-Rewards. |

### 26. Badge

> **Superseded look (2026-12-23):** the visuals of this section follow [direction-ac.md](direction-ac.md) (conflict-log 104). Data, copy and accessibility rules here still hold.

| Field | Spec |
|---|---|
| Purpose | Recognise healthy milestones: Goal Achiever, 7-Day Streak, No-Spend Hero, ₹10K Saver, A Grade, Squad Builder (Plan §3 E). |
| Anatomy | Rounded-square tile (56, `lg`; 96, `xl`, on P-BadgeSheet, **Proposed**) with a Material Symbols icon (direction-ac.md §3.7; Goal Achiever is always `flag`) · name (`subhead`) · line below (`caption`): "Earned 12 Nov" or "Locked" + how to earn it. 2-column grid on P-Rewards, at large text too (conflict-log 107, M15). |
| States | **Earned**: `tint` tile, `primary` icon. **Locked**: `surface.neutral` grey tile, `text.3` lock icon, the word "Locked" (BRD §13.6). No "New" tag in V1 (owner, 2026-12-23): earning one shows the I02 toast. |
| Tokens | Earned: `tint` + `primary` (dark `surface.raised` + `primary`). Locked: `surface.neutral` + `text.3` (light #ECECEE, 5.67:1; dark #36343A, 5.14:1). |
| Accessibility | "7-Day Streak badge, earned 12 November." / "No-Spend Hero badge, locked. Mark 8 no-spend days in a cycle to earn it." State in words, not only colour. |
| Motion and haptics | When earned: the tile scales in from 0.8 over `medium`, `emphasizedDecelerate`, with a Toast. No success haptic (Plan §5.5; §0.6 S1, resolved). Reduce Motion: fade. |
| Research | [Duolingo: streak builds habit][duolingo-habit] · Plan §5.1 principle 8 · BRD §13.6 |
| Screens | P-Rewards, P-BadgeSheet, P-GoalDetail, Toast. Not on P-You in V1 (conflict-log 107 C7) and not on P-Share (§0.6 S2, resolved). |

---

## E. Insight and story

### 27. InsightTile

| Field | Spec |
|---|---|
| Purpose | One plain-language fact about the user's money, with an optional next step (C4; BRD §12.6). |
| Anatomy | Icon · headline fact (`title3` or `amountM`): "4 days of work" · line: "went on food orders" · context (`footnote`): "You earn ≈ ₹1,067 a day" · optional action (chevron → filtered list) (Journeys p.16). |
| Variants | **Compact** (2-up grid). **Wide** (Home: one insight a day). **Suggestion** ("Move ₹1,500 from Lifestyle to your goal · it arrives a month early": budgeting moves only, never a product or security, Plan §3 rule 6). **Not enough data** ("Add a few more spends to unlock your insights", BRD §12.6). |
| Behaviour | Drawn from a pool with cooldowns; never the same insight back-to-back (Plan §4). Kind voice. |
| States | Default · loading · not enough data · dismissed. |
| Tokens | `surface.cool` (dark `surface`); headline `ink`; text `text.2`; icon `primary`. |
| Accessibility | One element that reads the whole sentence, amounts as words; the action is a hint. |
| Motion and haptics | Appears in place; the next day's insight crossfades over `short`. No haptic. |
| Research | [11:FS payday playbook][11fs-payday] · [Monzo tone][monzo-tone] · [NN/g: numbers as numerals][nng-numerals] |
| Screens | P-Home (insight slot), P-Insights, P-CheckIn, P-MonthlyRead. |

### 28. StoryCard

| Field | Spec |
|---|---|
| Purpose | Full-screen story cards: the monthly read (Wrap-style, 5 cards, Plan §3 F) and the first-open intro (3 cards, Plan §4 stage 0). |
| Anatomy | Progress segments (one per card) · Close · brand label · headline (`display` or `title1`) · supporting line · content: 2×2 stat tiles (Spent, Biggest day, Top category, No-spend days; Journeys p.16), report grade with "Fix one thing", money type, next month's milestone · on the last card: Share + Done. |
| Behaviour | A card appears only when there is enough data (the Spotify rule). The grade first appears on the 4th salary day, against a full 3-cycle average; until then the card says "Building your baseline" (owner decision 2026-12-06, CL 32; §0.6 S3). The read ends on next month's milestone (peak-end). Kind voice only (Monzo's "kindly relative"). No auto-advance (conflict-log 94); tap the right or left half, swipe, or use visible Next/Back buttons. A stat tile with a chevron opens the entries behind it, and its tap never turns the card; a swipe that starts on it does. |
| Variants | Monthly read (5) · Intro (3, skippable, shown once: "Salary aayi → Salary gayi → Let's roll") · Skip jumps to the last card (PRD §4.2) · Weekly check-in (up to 5 cards, PRD §9.6) · Money type reveal (P-MoneyTypeReveal). Backgrounds: the 3 Wrap themes (art-direction.md, A6). |
| States | Card n of N · loading · card skipped (not enough data) · offline (cached read). |
| Tokens | Theme background art; stat tiles are solid `surface.inverse` (dark `surface.raised`) with `text.onInverse`, never translucent; each theme's text colour is verified in its safe zone (art-direction.md §7). |
| Accessibility | Each card is announced like a screen, heading first; "Card 2 of 5" is a count and is fine. Amounts as words. Nothing is timed (WCAG 2.2 SC 2.2.2). Close is always available. |
| Motion and haptics | First card: `long` (450ms) entrance, `emphasizedDecelerate`. Card to card: `medium`, in the direction of travel. Reduce Motion: crossfade over `short`. A level-up inside the flow plays one success haptic; otherwise none. |
| Research | [Growth.design: Spotify Wrapped][growth-wrapped] · [Spotify Engineering][spotify-eng] · [Spotify: how Wrapped is made][spotify-newsroom] · [Monzo: writing Year in Monzo][monzo-2024] · [Peak-End rule][peak-end] |
| Screens | P-MonthlyRead, P-Intro, P-CheckIn, P-MoneyTypeReveal. |

### 29. ShareCard

| Field | Spec |
|---|---|
| Purpose | A shareable image of the user's identity and next milestone. |
| Anatomy | Fixed portrait canvas (**Proposed**: 1080×1920) · the selected Wrap theme · identity name (`display`) + its description (Identity §2, e.g. "Building your financial foundation.") · next milestone **in words** ("Next: building an emergency fund") · PaisaRoll mark + paisaroll.com. |
| Rules | **Never amounts**, salary, balances, percentages of salary or grade details (Plan §3 F; BRD §12.9; PRD §8.10). Content: identity and next milestone (Plan §3 F). The money type name and badges are not added (owner, 2026-12-07; §0.6 S2). P-MoneyTypeReveal shares a **money-type variant**: the money type name and its one-line description instead of the identity, with the same rules. Footer DIS-12, "paisaroll.com · Not financial advice." (Copy §7). No text baked into the art (Copy §10 rule 8). Font scaling is capped here and only here (`maxFontSizeMultiplier`); the layout is tested with the longest identity name and future Hindi. Adding the user's referral link: **Proposed — needs sign-off**. |
| States | Preview · generating · ready · shared (native share sheet) · error. |
| Tokens | Theme art; text colour per theme, verified ≥ 4.5:1 in the safe zone. |
| Accessibility | The preview image carries a label with the same words; sharing uses the native share sheet. |
| Motion and haptics | Preview fades in over `short`. No haptic. |
| Research | [Spotify Engineering][spotify-eng] (one card per story; variable-length text) · [Spotify: how Wrapped is made][spotify-newsroom] (private listening kept out; research.md marks the no-amounts rule as an inference) |
| Screens | P-Share, opened from P-Reveal, P-MonthlyRead, P-MoneyTypeReveal and P-LevelUp. |

---

## F. Entry

### 30. VoiceInputBar

| Field | Spec |
|---|---|
| Purpose | Add one or several spends by typing or speaking a message: "Aaj 240 ka lunch", "Lunch 250, auto 80" (C3, D7). It sits on Home and Spends (Plan §4). |
| Anatomy | Field "Type or say: 'Lunch 250'" · mic IconButton · add IconButton ("+" opens the add sheet) (Journeys p.14) · parsed preview sheet: one row per item (amount, editable category chip), "Left until salary after this", and "Save 2 spends" (BRD §11.3). |
| Behaviour | Rules-only parsing on the phone; no AI provider sees entries (D7). Voice uses on-device speech-to-text, then the same parser (BRD §11.3). Every result is editable before saving (Plan §8 risks). Microphone permission is asked on the first mic tap, with the benefit stated; typing always works without it. Works offline. Unlimited while Plus is off (Plan §2.3). The mic shows only where on-device recognition is available (conflict-log 96); no build has it yet, so the bar is the field and "+" today. The listening states and mic label apply once it does. |
| States | Idle · typing · listening · processing · preview · nothing understood (a row with an empty box and "Add an amount", PRD §6.9; VO2) · permission denied (explain + open Settings; typing still works) · offline. |
| Tokens | Bar `bg` (dark `surface.raised`), 1 border `border.control`, 2 `primary` when focused; `level2` when floating; mic icon `primary`; add button filled `primary`. |
| Accessibility | Mic labelled "Add by voice"; announces "Listening" and "Stopped". The transcript lands in the editable field. Preview rows read "Lunch, Food, two hundred fifty rupees". There is no voice-only path. |
| Motion and haptics | Listening: a soft pulse on the mic (`xlong`, alternating) that stops when listening ends; Reduce Motion: a still "Listening…" label. Save: light impact / `Confirm`. Nothing understood: error / `Reject`. |
| Research | [Doherty threshold][doherty] · [Hopper: permission requests][hopper] · [Android haptics][android-haptics] |
| Screens | P-Home, P-Spends, P-VoiceText, P-FirstSpend (with a coach mark). |

---

## G. Feedback and status

### 31. EmptyState

| Field | Spec |
|---|---|
| Purpose | Say what will appear here and offer one action, instead of a blank screen. |
| Anatomy | Optional picture: `art`, or `icon` when there is no `art` · title (`title3`) · one line (`body`, `text.2`) · one Button (M). |
| Art slot | `art` takes a light and a dark source and draws an 80 object on a 112 `tint` disc (`surface.raised` in dark). An `icon` is 48 in an 80 circle of the same colours. Screens that build their own offline, error or empty state use `ArtObject` (`apps/mobile`), which draws the same disc at `state` size; it also has `tile` (28 on 40, goal cards) and `identity` (120 on 168, P-Reveal). All sizes are **Proposed**. The pictures are the interim art of [interim-art.md](interim-art.md) (CL 97). |
| Examples | Spends: "No spends yet" + "Add today's first spend" (Journeys p.11: "Add what you spent today…"). Goals: a suggested goal, never forced. Insights: "Add a few more spends to unlock your insights" (BRD §12.6). Also Bills, Badges, Statement. Final copy comes from `docs/product/copy-style.md`. |
| States | Default · offline variant ("No internet" where the feature needs it; BRD §18.3). |
| Tokens | `bg`; text `ink` and `text.2`. |
| Accessibility | The title is a heading; the picture is hidden from screen readers. |
| Motion and haptics | The art fades in once over `short`, then stays still (**Proposed**); Reduce Motion: there at once. No haptic. |
| Research | [NN/g empty states][nng-empty] · [Duolingo: improving the streak][duolingo-improving] |
| Screens | P-Spends, P-EntryList, P-Goals, P-Insights, P-Bills, P-CoinHistory, P-Referral, P-SystemGate. |

### 32. Skeleton

| Field | Spec |
|---|---|
| Purpose | Placeholder shapes while a full screen loads for the first time (Plan §5.2 Home). |
| Anatomy | Blocks matching the final layout, with the same sizes and radii. |
| States | Loading · replaced. |
| Tokens | `tint` (dark `surface.raised`). |
| Accessibility | The container announces "Loading" once and exposes busy; the blocks are hidden. When content arrives, focus doesn't jump. In code: `Loaded` takes the word from `LoadingLabel`, which the app's root sets once, so every screen has it. |
| Motion and haptics | A slow opacity pulse, 1 ↔ 0.5 over `xlong` each way, `standard` easing, still under Reduce Motion (as built in WS3's `SkeletonBlock`). Content replaces the skeleton with a `short` crossfade. |
| Research | [NN/g skeleton screens][nng-skeleton] (full-page loads under 10 seconds) |
| Screens | P-Home, P-Spends, P-Insights, P-Rewards, P-Goals and every screen that loads server data (PRD §3.2). |

### 33. Toast

| Field | Spec |
|---|---|
| Purpose | A short confirmation or status after an action: "Saved ₹250" (BRD §10.5), "+20 coins for a 7-day streak" (BRD §15), "+75 coins for setup and your first goal" (Journeys p.11), offline and sync messages, errors with Retry. |
| Anatomy | Bar (`lg` radius, `level2`) · icon · text (`callout`) · optional action ("Undo", "Retry") · Close (the BRD's coins toast has one). |
| Icon slot | One decorative element, 24 high, before the text. Used by the tick on a saved entry (motion-haptics.md §5). A toast has an icon or an action, not both (**Proposed**). |
| Action | A label (`headline`, `accent.onInverse`, 48 target) after the text. Exactly one thing happens, once: the action, or the toast closing without it. For "Deleted ₹250 · Undo", Undo brings the entry back and nothing is sent; the delete is made only when the toast closes without Undo (CL 98, Q33). |
| Behaviour | One at a time (Queue, below). Sits above the tab bar and the add bar; never covers the focused field or the Save button. Waits while touched, then has its full time again (conflict-log 107, M16). **Proposed — needs sign-off:** stays at least 4s, and longer when a screen reader is on. A toast with an action ("Undo") stays 5s when no screen reader is on; while one is on, it stays until it is used or dismissed (CL 102; WCAG 2.2.1). Important information never lives only in a toast. |
| Queue | While an action toast is open, plain toasts wait behind it, so they never cut its time short, and then show in order. A new action toast doesn't wait: it replaces the open toast, and if that one had an action, it closes as if its time had passed (a second delete makes the first one final). With no action toast open, a new toast replaces the open one at once. A screen can also close an action toast early: marking "No spend today" first makes a delete that is waiting for Undo. All **Proposed**. |
| Not in the code yet | Read in `packages/ui/src/Toast.tsx` on 2026-12-24: staying longer for a plain toast with a screen reader on, Close outside the CL 102 case, the `level2` shadow, and any look but neutral. The CL 102 rule is built (`ws3/followups-b8`): with a screen reader on, an action toast stays until it is used or closed, with a Close button (**Proposed**) shown only then. |
| States | Neutral · reward · offline · error. |
| Tokens | Light: `surface.inverse` (`ink`) background, `text.onInverse` text (16.4:1), action `accent.onInverse` (lavender, 9.6:1). Dark: `surface.raised`, `ink` text, action `primary` (8.1:1). |
| Accessibility | Announced politely without taking focus (a status message); the action is reachable by screen readers. A message that stays on the screen (offline, a failed save) is `StatusText`: a live region on Android, an announcement on iOS, and an icon beside an error. |
| Motion and haptics | In: rise 8dp + fade over `short`, `emphasizedDecelerate`. Out: `short`, `emphasizedAccelerate`. Reduce Motion: fade only. No haptic of its own; the triggering event already had one. |
| Research | [Doherty threshold][doherty] |
| Screens | P-Home, P-Spends, P-Entry (after save), P-VoiceText ("Saved 2 spends"), P-Deposit, P-CheckIn (coins), P-StmtReview, P-FirstSpend. |

### 34. Disclaimer

| Field | Spec |
|---|---|
| Purpose | Keep regulatory and provisional notices visible where they apply (Plan §3 rule 6). |
| Variants | One per entry in the Copy §7 catalogue; the words are drafts until the legal review, a release gate (Plan §8). **DIS-1** general (not a bank, NBFC or SEBI-registered adviser) · **DIS-2** estimates · **DIS-3** investing line · **DIS-4** insurance · **DIS-5** provisional · **DIS-6** city references · **DIS-7** outside the reference range (over 60, other city) · **DIS-8** coins · **DIS-9** statement · **DIS-10** data promise · **DIS-11** EMI calculator · **DIS-12** share-card footer (drawn by ShareCard). |
| Anatomy | Info icon + text (`body`, `text.2`, 9.1:1) + link to the full terms. The core line is never collapsed behind "Read more". The link is **not built**: `Disclaimer.tsx` takes only the text, and no screen adds one beside it (conflict-log 107, E22). |
| States | Default only. |
| Tokens | On `bg` or `surface.cool`; dark `text.2`. |
| Accessibility | Read in normal order next to the content it qualifies; scales to 200%. |
| Motion and haptics | None. |
| Research | Plan §8 (SEBI and IRDAI boundaries) · [Monzo tone][monzo-tone] |
| Screens | P-Phone (DIS-10), P-Quiz3 (DIS-4), P-Reveal and P-HowCalc (DIS-1, 2, 3, 5, 6, 7), P-Plan, P-Level, P-Insights, P-Rewards and P-CoinHistory (DIS-8), P-StmtUpload (DIS-9), P-Privacy (DIS-10), P-Legal (DIS-1), P-EMI (DIS-11). |

---

## Pull-request checklist for a component

- [ ] Tokens only; no hex, rgb or ad-hoc sizes; every fg/bg pair declared for the contrast tests.
- [ ] Storybook stories for every state, in light and dark (G1).
- [ ] Role, label, state and value set; amounts go through `AmountText`; no scoring numbers in labels.
- [ ] Targets ≥ 48; works at 200% text; no truncated amounts.
- [ ] Reduce Motion path checked; haptics only through `haptic()` and only per the map.
- [ ] Screenshots on an Android emulator and an iOS simulator in both themes (CLAUDE.md §7).

[nng-deceptive]: https://www.nngroup.com/articles/deceptive-patterns/
[ccpa]: https://www.barandbench.com/law-firms/view-point/ccpa-steps-in-to-curb-dark-patterns
[confirmshaming]: https://deceptive.design/types/confirmshaming/
[hicks]: https://lawsofux.com/hicks-law/
[apple-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[android-a11y]: https://developer.android.com/guide/topics/ui/accessibility/apps
[govuk]: https://design-system.service.gov.uk/patterns/question-pages/
[nng-defaults]: https://www.nngroup.com/articles/the-power-of-defaults/
[apple-onboarding]: https://developer.apple.com/design/human-interface-guidelines/onboarding
[expo-haptics]: https://docs.expo.dev/versions/latest/sdk/haptics/
[nng-sliders]: https://www.nngroup.com/articles/gui-slider-controls/
[baymard-keypad]: https://baymard.com/blog/mobile-touch-keyboards
[nng-input]: https://www.nngroup.com/articles/mobile-input-checklist/
[baymard-validation]: https://baymard.com/blog/inline-form-validation
[nng-steppers]: https://www.nngroup.com/articles/input-steppers/
[wcag-drag]: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
[android-haptics]: https://developer.android.com/develop/ui/views/haptics/haptics-principles
[wcag-redundant]: https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html
[dpdp6]: https://dpdpa.com/dpdpa2023/chapter-2/section6.html
[dpdp-rules]: https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/
[nng-progressive]: https://www.nngroup.com/articles/progressive-disclosure/
[apple-charts]: https://developer.apple.com/design/human-interface-guidelines/charting-data
[copilot]: https://developer.apple.com/articles/copilot-money/
[nng-empty]: https://www.nngroup.com/articles/empty-state-interface-design/
[doherty]: https://lawsofux.com/doherty-threshold/
[apple-motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[apple-materials]: https://developer.apple.com/design/human-interface-guidelines/materials
[nng-glass]: https://www.nngroup.com/articles/liquid-glass/
[nng-wizards]: https://www.nngroup.com/articles/wizards/
[nng-charts]: https://www.nngroup.com/articles/choosing-chart-types/
[wcag-nontext]: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
[ynab]: https://ynab.com/method
[11fs-payday]: https://www.11fs.com/article/the-payday-playbook-designing-around-the-moment-money-lands
[goal-gradient]: https://lawsofux.com/goal-gradient-effect/
[endowed]: https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html
[jupiter]: https://jupiter.money/pots
[mobbin-progress]: https://mobbin.com/glossary/progress-indicator
[duolingo-improving]: https://blog.duolingo.com/improving-the-streak/
[growth-labor]: https://growth.design/case-studies/labor-perception-bias
[nng-progress]: https://www.nngroup.com/articles/progress-indicators/
[duolingo-streaks]: https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals
[duolingo-habit]: https://blog.duolingo.com/how-duolingo-streak-builds-habit/
[decisionlab]: https://thedecisionlab.com/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification
[prs]: https://prsindia.org/billtrack/prs-products/prs-bill-summary-1755751535
[monzo-tone]: https://monzo.com/tone-of-voice/
[nng-numerals]: https://www.nngroup.com/articles/web-writing-show-numbers-as-numerals/
[growth-wrapped]: https://growth.design/case-studies/spotify-wrapped-psychology
[spotify-eng]: https://engineering.atspotify.com/2020/9/spotify-unwrapped-2019-how-we-built-an-in-app-experience-just-for-you
[spotify-newsroom]: https://newsroom.spotify.com/2025-12-03/how-your-wrapped-is-made/
[monzo-2024]: https://monzo.com/blog/writing-year-in-monzo-2024
[peak-end]: https://lawsofux.com/peak-end-rule/
[hopper]: https://growth.design/case-studies/hopper-permission-requests-ux
[nng-skeleton]: https://www.nngroup.com/articles/skeleton-screens/
