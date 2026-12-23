# Accessibility audit (gate G3): results

> **Status:** draft 1, 2026-12-23. **Code level only.** Nothing here was run on a phone, so no pass A–F of the [audit plan](accessibility-audit-plan.md) is ticked and G3 is not signed off.
> **Read from:** `ws9/batch-8` at `d94efee`. **Standard:** [accessibility.md](../design/accessibility.md), WCAG 2.2 AA in both themes.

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

| Text or mark | Background | Size | Light | Dark | AA | Where |
|---|---|---|---|---|---|---|
| `error` | `tint` | normal | 4.32 | 8.40 | **Fail** | `destructiveText` Button while pressed. The fix is in code (`ws3/a11y-shell-ui`): label it `error.strong` while pressed, which is declared on `tint` |
| `success` | `tint` | normal | 4.82 | 8.05 | Pass | Income amount on a pressed EntryRow |
| `text.2` | `tint.pressed` | normal | 5.33 | 5.48 | Pass | "+20 pending" and the syncing clock on a pressed pill |
| `primary.light` | `bg` | nonText | 3.91 | 10.48 | Pass | Ladder rings already passed; MoneyRings draws them at 70%, over an empty track |
| `primary.light` | `surface.cool` | nonText | 3.74 | 9.61 | Pass | MoneyRings on the Home card |
| `border.control` | `tint` | nonText | 3.42 | 6.00 | Pass | Outlined chip or secondary Button while pressed |
| `text.3` | `bg` | nonText | 6.46 | 7.77 | Pass | Chevrons, dashes |
| `text.3` | `surface.cool` | nonText | 6.19 | 7.12 | Pass | Locked badge glyph |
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

| Mark | Against | Light | Dark | AA (3:1) | Note |
|---|---|---|---|---|---|
| MoneyRings, rings already passed: `primary.light` at 70% | the empty track (`tint`) | 2.30 | 4.80 | **Fail** | `direction-ac.md` §3.1 sets the 70%. The level is always in words beside the rings, so nothing is lost, but the rings are the picture of it. Owner question OQ-1 |
| The same | the Home card (`surface.cool`) | 2.44 | 5.37 | **Fail** | |
| The same | the screen (`bg`) | 2.50 | 5.68 | **Fail** | |
| `text.onInverse` on a pressed hero card (12% `tint`) | the blended fill | 12.01 | 11.08 | Pass | Text, 4.5 needed |
| `onDark.muted` on the same | | 7.53 | 8.42 | Pass | |
| `accent.onInverse` on the same | | 7.01 | 8.10 | Pass | |
