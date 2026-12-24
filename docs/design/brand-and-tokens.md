# Brand and design tokens

> **Status:** v0, written 2026-12-05 from the approved master plan (§5). The values below are the ones `packages/design-tokens` uses. Do not change a value in a screen or component; propose a change through a `contract-change` issue (the orchestrator owns the token package, CLAUDE.md §8).
> **Read with:** [components.md](components.md) · [motion-haptics.md](motion-haptics.md) · [accessibility.md](accessibility.md) · [art-direction.md](art-direction.md) · [research.md](research.md)

**How sources are cited.** Research claims link to a URL from [research.md](research.md). Business sources are cited by file and section: *Plan* = `docs/plans/master-plan.md`; *BRD* = `Shugyo-BRD.pdf`; *Journeys* = `Shugyo-App-Journeys.pdf` (page); *Bridge* = `PaisaRoll_Bridge_Story_Logic.docx`; *Identity* = `PaisaRoll_V1_Financial_Identity.md`; *Site* = the live paisaroll.com, read on 2026-12-05 (`site.css`, `levelquiz.css`, `levelquiz.js`, `favicon.svg`). Ratios marked *(computed)* were worked out on 2026-12-05 with the WCAG 2.x relative-luminance formula. Anything marked **Proposed — needs sign-off** is a gap the sources don't settle.

---

## 1. Where the look comes from

| Input | What we take from it | What we don't take |
|---|---|---|
| Shugyo App Journeys + BRD (29 Nov) | Screen layouts and flows: the business-approved structure of every screen (Plan §5) | The orange/gold palette, cream background, 5-tab bar, loan/card/score screens, donut chart, 6-box OTP, PLUS locks (BRD §3.2; Plan C5, C6, §4) |
| paisaroll.com (live) | The brand in use: palette, Plus Jakarta Sans, pill buttons, 24px cards, violet slider, 5-step ladder, Hinglish voice (Site) | The quiz card's blurred translucent background (no glass in the content layer, §8); prefilled quiz amounts (Plan §5.2 forbids them); the 3D town and character (storybook look retired, conflict-log 101, 104) |
| `color.jpeg` | The core palette: `#FBFBFB` `#E8F9FF` `#C4D9FF` `#C5BAFF` (Plan C7) | — |

When sources disagree, the newest wins: PaisaRoll docs > paisaroll.com > Shugyo site v6.5 > Shugyo BRD/Journeys, and the owner's direct decisions override all of them (Plan C2). So the Shugyo BRD §3.2 colours (cream `#FBF4EE`, orange `#D9480F`, gold gradient, dark cards `#151515`) are replaced by the tokens below, while the Journeys layouts stay.

The candidate shades in research.md §C (for example `#5F43AB` and `#1F014D`) were starting points. The final values follow the live site (`--pr-orange2: #5B45E0`, `--pr-plum: #1B1640`, `--ink-2: #45416B`, `--muted: #5A5785` in `site.css`) and were re-checked for contrast.

## 2. Brand principles

| # | Principle | What it means on screen | Source |
|---|---|---|---|
| 1 | A coach, not a loan-selling machine | Calm, useful, honest. No sales banners, no partner products in V1 | Plan §1, C6; Site ("3 promises") |
| 2 | Plain, kind words with Hinglish warmth | Short sentences; money worries treated with care. Site examples: "Salary aayi. Salary gayi. Kahan gayi? Let's roll." · "Aaj 240 ka lunch". Copy rules live in `docs/product/copy-style.md` | [Monzo tone][monzo-tone]; Plan D10 |
| 3 | No judgment | No shame, comparisons, leaderboards or false urgency. A gap is "the next step" | Plan §3 rule 5; [11:FS][11fs-payday]; [CCPA list][ccpa] |
| 4 | Identity, never a score | Show who you are, why, and the next milestone. Never a number, rank, weight or numeric level | Identity §1, §4; Plan §3 rule 1 |
| 5 | Reward habits, never transactions | Celebrate saving and logging, never spending volume | [CNBC: Robinhood][cnbc-robinhood]; [Zerodha][zerodha] |
| 6 | Calm colour | Pastel surfaces, one violet action colour, deep-indigo ink for every word on a pastel | `color.jpeg`; Site `site.css` |
| 7 | Numbers are exact and readable | Tabular figures, Indian grouping (₹1,00,000), read aloud as words | Plan §5.4, §5.6 |
| 8 | Delight at the peaks only | Expressive moments at the reveal and the monthly read; frequent actions stay quiet | [Peak-End rule][peak-end]; [Apple motion][apple-motion] |
| 9 | Accessible in both themes | WCAG 2.2 AA in light and dark | Plan §5.6 |
| 10 | Collect less, say why | Ask only what the plan needs, and say how it helps | [Built for Mars][bfm]; [Growth.design][growth-grammarly] |

## 3. Colour

### 3.1 Core palette

The four `color.jpeg` colours all fail 3:1 against white and reach only 1.04–1.71:1 against each other (research.md §C). **They are surfaces, never text, icons, or the only thing that identifies a control or chart mark.** Behind dark text they all pass AAA, so a pastel surface with `ink` text is fine.

### 3.2 Light theme tokens

| Token | Hex | Role | Text allowed on it | Notes |
|---|---|---|---|---|
| `bg` | `#FBFBFB` | App background; also the text colour on `ink` cards (16.4:1) | All text tokens except `muted` (large only) | Site `--pr-cream` |
| `surface.cool` | `#E8F9FF` | Cards | `ink` 15.7, `text.2` 8.7, `text.3` 6.2, `primary` 5.8 *(computed)* | Very light: follows `bg` rules |
| `surface.blue` | `#C4D9FF` | Secondary container; labelled chart fills | `ink` 11.9, `text.2` 6.6 *(computed)* | `primary` text only 4.36:1 ✗ |
| `surface.lavender` | `#C5BAFF` | Primary container; highlights; accent text on `ink` cards (9.6:1) | `ink` 9.6, `text.2` 5.3 | Violet text on it only 3.5:1 ✗; `text.3` 3.8:1 ✗ |
| `surface.neutral` | `#ECECEE` | Locked badge tiles (owner, 2026-12-23) | `text.3` 5.67 | Not for cards or pastel accents |
| `tint` | `#EEEAFF` | Subtle fills: tracks, icon tiles, skeletons, pressed states | `ink` 14.4, `text.2` 8.0, `text.3` 5.7, `primary` 5.3 *(computed)* | `error` text only 4.32:1 ✗: use `error.strong` (6.2) |
| `primary` | `#5B45E0` | Buttons, links, selected states, focus ring on light backgrounds | `onPrimary` only (6.2:1) | 6.0:1 on `bg` |
| `primary.pressed` | `#4B36C8` | Pressed state of `primary`; current-level label on the ladder | `onPrimary` 7.9 *(computed)* | 7.6:1 on `bg` *(computed)* |
| `primary.light` | `#7B66FF` | Decoration and large text only | `onPrimary` for large text only (4.05:1) | 3.9:1 on `bg` *(computed)*: never body text |
| `onPrimary` | `#FFFFFF` | Text and icons on `primary`, `primary.pressed`, `error` fills | — | |
| `ink` | `#1B1640` | Headings, amounts, **all text on pastels**; dark ("ink") cards | — | 16.4:1 on `bg` |
| `text.2` | `#45416B` | Secondary text | — | 9.1:1 on `bg`; 5.3:1 on lavender |
| `text.3` | `#5A5785` | Tertiary text, light backgrounds only | — | 6.5:1 on `bg`; 3.8:1 on lavender ✗ |
| `muted` | `#7D79AD` | Large text and non-text only: control borders, slider tracks, decorative icons | — | 3.9:1 on `bg` |
| `onDark.muted` | `#C9C6E8` | Secondary text on `ink` cards | — | 10.3:1 on `ink` |
| `border.subtle` | `#E4E1F2` | Hairlines, dividers, card outlines (derived) | — | 1.24:1 on `bg` *(computed)*: decorative only, never a control's only boundary |
| `success` | `#0B7559` | Success, always with an icon and text | — | 5.5:1 on `bg` |
| `warning` | `#8A5601` | Warnings, always with an icon and text | — | 5.9:1 on `bg` *(computed)* |
| `error` | `#C93A30` | Error text, error borders, destructive fills (white label 5.1:1 *(computed)*) | — | 4.9:1 on `bg` |
| `error.strong` | `#A3291F` | Error text on `tint`/`surface.blue`; pressed destructive | — | 7.0:1 on `bg` *(computed)* |

### 3.3 Dark theme tokens

These are research candidates (research.md §C, from Material's role tones), verified by the contrast tests in `packages/design-tokens` (Plan §5.3). The phone's setting decides the theme (Plan D8).

| Token | Hex | Role | Check |
|---|---|---|---|
| `bg` | `#141218` | App background | — |
| `surface` | `#1D1B22` | Cards | `ink` 13.2:1 *(computed)* |
| `surface.raised` | `#2B2930` | Raised surfaces: sheets, hero cards, containers | `ink` 11.1:1, `text.3` 6.0:1 *(computed)* |
| `ink` | `#E6E0E9` | Headings, amounts, body text (not pure white) | 14.3:1 on `bg` |
| `text.2` | `#CAC4D0` | Secondary text | 10.9:1 on `bg` *(computed)* |
| `text.3` | `#ABA5B5` | Tertiary text; control borders in dark | 7.8:1 on `bg` *(computed)* |
| `primary` | `#C5BAFF` | Buttons, links, selected states, focus ring | 10.5:1 on `bg`; label `#381E72` 7.4:1 |
| `onPrimary` | `#381E72` | Text and icons on `primary` | 7.4:1 |
| `primary.pressed` | `#B3A6FF` | Pressed state | label 6.2:1 *(computed)* |
| `border.subtle` | `#49454F` | Hairlines and dividers only | 2.0:1 on `bg` *(computed)*: decorative only |
| `success` | `#7CD591` | With icon and text | 10.4:1 on `bg` *(computed)* |
| `warning` | `#EEB154` | With icon and text | 9.8:1 on `bg` |
| `error` | `#F2B8B5` | With icon and text; destructive fill uses `bg` as its label (10.9:1 *(computed)*) | 10.9:1 on `bg` |

Dark-mode rules (research.md §C):
- Pastels become accents, not large fills. Avoid pure-white text ([Material dark-theme codelab][material-dark]).
- Show elevation with lighter surfaces, not shadows: `bg` → `surface` → `surface.raised` ([Apple dark mode][apple-dark]).
- Apple asks for at least 4.5:1 and to "strive for" 7:1 on small text. Every dark text token clears 7:1 on `bg` and `surface`; `text.3` drops to 6.0:1 on `surface.raised` *(computed)*, so keep `text.3` off raised surfaces for small text where possible.
- Light mode reads better for most people, so both themes are first-class ([NN/g dark mode][nng-dark]).

### 3.4 Theme resolution: one name, two values

The dark candidate set has fewer roles than the light set. Components use **one name per role** and the token package resolves it per theme. Light-only names resolve to the dark values below, and six aliases cover roles that flip between themes or that the dark set lacks. **Proposed — needs sign-off** (no new hex values; every entry points at an existing token).

| Name used in components | Light | Dark | Why |
|---|---|---|---|
| `surface.cool` (cards) | `#E8F9FF` | `surface` `#1D1B22` | Cards |
| `surface.blue`, `surface.lavender`, `tint` | pastel value | `surface.raised` `#2B2930` | Pastels are accents in dark, not fills |
| `primary.light` | `#7B66FF` | `primary` `#C5BAFF` | Decoration |
| `surface.neutral` | `#ECECEE` | `surface.neutral` `#36343A` | Its own dark grey, so a locked tile differs from an earned one (`tint` → `#2B2930`); `text.3` on it 5.14:1 |
| `muted` | `#7D79AD` | `text.3` `#ABA5B5` | Non-text 3:1 role |
| `onDark.muted` | `#C9C6E8` | `text.2` `#CAC4D0` | Secondary text on hero cards |
| `error.strong` | `#A3291F` | `error` `#F2B8B5` | No separate strong red in dark |
| **alias** `surface.inverse` (hero/"ink" cards) | `ink` `#1B1640` | `surface.raised` `#2B2930` | `ink` flips to a light colour in dark, so hero cards need their own role |
| **alias** `text.onInverse` | `#FBFBFB` (the `bg` value) | `ink` `#E6E0E9` | Primary text on hero cards |
| **alias** `accent.onInverse` | `surface.lavender` | `primary` | Accent headings on hero cards (Site `.lq-miss-h` uses lavender on ink) |
| **alias** `border.control` | `muted` | `text.3` | 3:1 boundary for inputs, chips, outlined buttons; dark `border.subtle` is only 2.0:1 |
| **alias** `onError` | `onPrimary` `#FFFFFF` | `bg` `#141218` | Label on destructive fills: 5.1:1 on `error` and 7.3:1 on pressed `error.strong` in light; 10.9:1 on `error` in dark ([components.md](components.md) §1) |
| **alias** `tint.pressed` | `surface.lavender` | `border.subtle` `#49454F` | Pressed fill of the tonal IconButton and, in dark, of a row on a sheet (the sheet is `tint` there). Dark `surface.lavender` is the rest fill, so pressed needs its own value. The step from rest is 1.51:1 in light and 1.54:1 in dark; `ink` on it is 9.6:1 and 7.2:1 *(computed)* |

### 3.5 Allowed pairings

✓ = all text (≥4.5:1) · L = large text and non-text only (3.0–4.49:1) · ✗ = not allowed (<3:1). *(computed)*

**Light**

| Background ↓ · Foreground → | `ink` | `text.2` | `text.3` | `muted` | `primary` | `primary.pressed` | `success` | `warning` | `error` | `error.strong` | `onPrimary` | `onDark.muted` | `surface.lavender` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `bg` | ✓ 16.4 | ✓ 9.1 | ✓ 6.5 | L 3.9 | ✓ 6.0 | ✓ 7.6 | ✓ 5.5 | ✓ 5.9 | ✓ 4.9 | ✓ 7.0 | ✗ 1.0 | ✗ 1.6 | ✗ 1.7 |
| `surface.cool` | ✓ 15.7 | ✓ 8.7 | ✓ 6.2 | L 3.7 | ✓ 5.8 | ✓ 7.3 | ✓ 5.2 | ✓ 5.7 | ✓ 4.7 | ✓ 6.7 | ✗ 1.1 | ✗ 1.5 | ✗ 1.6 |
| `tint` | ✓ 14.4 | ✓ 8.0 | ✓ 5.7 | L 3.4 | ✓ 5.3 | ✓ 6.7 | ✓ 4.8 | ✓ 5.2 | L 4.3 | ✓ 6.2 | ✗ 1.2 | ✗ 1.4 | ✗ 1.5 |
| `surface.blue` | ✓ 11.9 | ✓ 6.6 | ✓ 4.7 | ✗ 2.8 | L 4.4 | ✓ 5.5 | L 4.0 | L 4.3 | L 3.6 | ✓ 5.1 | ✗ 1.4 | ✗ 1.2 | ✗ 1.2 |
| `surface.lavender` | ✓ 9.6 | ✓ 5.3 | L 3.8 | ✗ 2.3 | L 3.5 | L 4.45 | L 3.2 | L 3.5 | ✗ 2.9 | L 4.1 | ✗ 1.8 | ✗ 1.1 | — |
| `primary` | ✗ 2.7 | ✗ 1.5 | ✗ 1.1 | ✗ 1.5 | — | ✗ 1.3 | ✗ 1.1 | ✗ 1.0 | ✗ 1.2 | ✗ 1.2 | ✓ 6.2 | L 3.8 | L 3.5 |
| `ink` | — | ✗ 1.8 | ✗ 2.5 | L 4.2 | ✗ 2.7 | ✗ 2.2 | ✗ 2.99 | ✗ 2.8 | L 3.3 | ✗ 2.3 | ✓ 17.0 | ✓ 10.3 | ✓ 9.6 |

**Dark**

| Background ↓ · Foreground → | `ink` | `text.2` | `text.3` | `primary` | `primary.pressed` | `success` | `warning` | `error` | `onPrimary` | `border.subtle` |
|---|---|---|---|---|---|---|---|---|---|---|
| `bg` | ✓ 14.3 | ✓ 10.9 | ✓ 7.8 | ✓ 10.5 | ✓ 8.7 | ✓ 10.4 | ✓ 9.8 | ✓ 10.9 | ✗ 1.4 | ✗ 2.0 |
| `surface` | ✓ 13.2 | ✓ 10.0 | ✓ 7.1 | ✓ 9.6 | ✓ 8.0 | ✓ 9.6 | ✓ 9.0 | ✓ 10.0 | ✗ 1.3 | ✗ 1.8 |
| `surface.raised` | ✓ 11.1 | ✓ 8.4 | ✓ 6.0 | ✓ 8.1 | ✓ 6.7 | ✓ 8.1 | ✓ 7.6 | ✓ 8.4 | ✗ 1.1 | ✗ 1.5 |
| `primary` | ✗ 1.4 | ✗ 1.0 | ✗ 1.3 | — | ✗ 1.2 | ✗ 1.0 | ✗ 1.1 | ✗ 1.0 | ✓ 7.4 | ✓ 5.3 |

`surface.neutral` (locked badge tiles only): `ink`, `text.2` and `text.3` pass (packages/design-tokens `pairs.ts`).

**Rules that override the numbers**
1. **Text on `surface.blue` and `surface.lavender` is `ink`.** `text.2` is allowed for secondary text (5.3–6.6:1). No violet, `text.3`, `muted` or semantic-colour text on lavender, even where the ratio says L (Plan §5.3).
2. `surface.cool` and `tint` are near-white and follow the `bg` rules, except `error` text on `tint` (use `error.strong`). **Proposed clarification — needs sign-off:** Plan §5.3 says "text on any pastel is `ink`"; this doc reads that as applying to blue and lavender, because cards on `surface.cool` need secondary text.
3. `primary.light` and `muted` never carry body text.
4. On `ink` cards, text is `#FBFBFB`, `onDark.muted` or `surface.lavender` (9.6:1); buttons use the inverse button (lavender fill, `ink` label), because `primary` on `ink` is only 2.7:1 ([components.md](components.md) §1).
5. Text over illustrations or Wrap backgrounds sits on a solid token surface or in a tested safe zone ([art-direction.md](art-direction.md) §7).

### 3.6 Contrast rules

| Item | Minimum | Source |
|---|---|---|
| Normal text | 4.5:1 | [WCAG 1.4.3][wcag-contrast] |
| Large text | 3:1. Large = at least 18pt, or 14pt bold. Treating 1dp ≈ 1 CSS px, these type tokens count as large: `display`, `title1`, `title2`, `amountXL`, `amountL`, `amountM`. `title3` (20/600) is treated as normal text | [WCAG 1.4.3][wcag-contrast] |
| Controls, focus indicators, state indicators, chart marks | 3:1 against adjacent colours | [WCAG 1.4.11][wcag-nontext] |
| Disabled controls | Exempt; shown at opacity 0.38 and never the only place information appears | [WCAG 1.4.3][wcag-contrast] |
| Small text in dark mode | Aim for 7:1 | [Apple dark mode][apple-dark] |

- **Every declared foreground/background pair has a contrast unit test** in `packages/design-tokens`, run in CI, with its size class (normal, large, non-text). A pair that isn't declared can't be used (Plan §5.3, §7 `ci.yml`). Until they move into `packages/design-tokens`, the pairs that list lacks are declared and tested in `packages/ui/test/pairs.test.tsx`, which also fails when a component's story draws text in an undeclared pair (conflict-log 107, M14).
- **Increase Contrast.** Apple asks for an Increase Contrast variant of every custom colour ([Apple colour][apple-color]). v0 has none. **Proposed — needs sign-off:** generate them in the Phase 0 ramp work below.
- **Ramps.** Full shade ramps are generated in a perceptual colour space (Material Color Utilities HCT or [Leonardo][leonardo]) from the brand hues, then contrast-checked (Plan §5.3). In HCT a tone gap of 40 guarantees 3:1 and 50 guarantees 4.5:1 ([MCU][mcu-contrast]). Fixed ramps of 8–10 greys and 5–10 shades per hue are the usual target ([Refactoring UI][refactoring-ui]).

### 3.7 Semantic colours

`success`, `warning` and `error` always appear with an icon **and** a word (Apple colour guidance, research.md §C). Green and red are never the only difference between two states. Status words come from the engine and copy docs (for example the BRD's "Healthy / Okay / Low", BRD §12.1).

### 3.8 Chart colour rules

| Rule | Detail | Source |
|---|---|---|
| Never pastel colour alone | The pastels reach only 1.04–1.71:1 against each other. Separate series with direct labels or patterns | Plan §5.2; research.md §C |
| Print the values | Labelled horizontal bars with the value printed. Printed values relax the contrast needed between segments | research.md §B Plan; [WCAG 1.4.11][wcag-nontext] |
| One colour per chart by default | Each bar has its own label, so one fill is enough: `primary` on a `tint` track (5.3:1) in light; `primary` on `surface.raised` (8.1:1) in dark | *(computed)* |
| Emphasis has a text twin | A highlighted bar (for example the highest month, BRD §11.7) gets `primary` **and** a word ("Highest") while the others use `tint`/`surface.blue` | [Apple charting][apple-charts] |
| Planned vs actual | Actual = solid fill; planned = outline or hatch pattern; both labelled. A planned investment never counts as done | Plan §3 rule 4 |
| No pies or donuts | Bars and lines only. This replaces the Journeys' Home donut (Journeys p.2); BRD §12 already says "No donut charts" | [NN/g chart types][nng-charts]; BRD §12 |
| Title and text alternative | Every chart has a descriptive title and an accessibility label ([accessibility.md](accessibility.md) §5) | [Apple charting][apple-charts] |
| Grid and axes | `border.subtle`, decorative only | — |

**Series palette — Proposed — needs sign-off.** paisaroll.com uses a series palette (`--s1 #5B45E0`, `--s2 #3A9BDC`, `--s3 #12A37F`, `--leak #C93A30`) that is not in the V1 token set. `#3A9BDC` is only 2.94:1 on `bg`, and `#3A9BDC` vs `#12A37F` is 1.05:1 *(computed)*, so it could only ever be used with labels. V1 charts use the single-colour rule above until the ramp work produces a checked series set.

## 4. Typography

### 4.1 Family and weights

- **Plus Jakarta Sans**, matching the site (`--font-body`, `--font-display`). Tabular figures exist from v2.600 ([GitHub][pjs]).
- **Phase 0 checks the ₹ glyph (U+20B9).** research.md couldn't confirm it. If it's missing, amounts (the ₹ sign and the digits together) use **Inter**, which has ₹, tabular figures and an OFL licence ([Inter][inter]).
- **Weights:** 400, 500, 600, 700, 800 only. No Light or Thin ([Apple typography][apple-type]).
- **Hindi later:** Mukta (Devanagari + Latin, tabular figures, OFL) ([Fontsource][mukta]). The scale will need re-checking with Devanagari before the Hindi UI.
- **Bold Text (iOS):** custom fonts must support Dynamic Type and Bold Text ([Apple typography][apple-type]). **Proposed:** when iOS Bold Text is on, step each weight up one level (400→500, 500→600, 600→700, 700→800).
- Native tab and navigation bars keep the system font.

### 4.2 Type scale

| Token | Size/line (dp) | Weight | Large text? | Use |
|---|---|---|---|---|
| `display` | 34/41 | 800 | Yes | Identity name on the reveal ("The Grinder"); monthly-read headline |
| `title1` | 28/34 | 700 | Yes | Screen titles; quiz questions; full-screen flow headings |
| `title2` | 22/28 | 700 | Yes | Section headings; sheet titles |
| `title3` | 20/25 | 600 | No | Card titles; empty-state titles |
| `headline` | 17/22 | 600 | No | List-row titles; button labels (large, medium); field values that need emphasis |
| `body` | 16/24 | 400 | No | Body copy; text typed into fields |
| `callout` | 15/20 | 500 | No | Chip labels; small button labels; secondary emphasis |
| `subhead` | 14/20 | 500 | No | Field labels; list-row subtitles; section labels |
| `footnote` | 13/18 | 400 | No | Helper text; disclaimers; timestamps |
| `caption` | 12/16 | 500 | No | "You're here" on the ladder; chart axis labels; legends; badge sublabels. The smallest size in the app |
| `amountXL` | 40/48 | 800 | Yes | The hero amount (₹ a day, left until salary) |
| `amountL` | 28/34 | 700 | Yes | Card amounts (goal target, plan total, reveal amounts); the keypad amount box |
| `amountM` | 20/26 | 700 | Yes | List and bar values; amount box text |

### 4.3 Numbers

- `fontVariant: ['tabular-nums']` on every amount, so digits line up and don't jump when values change ([RN text style props][rn-textstyle]).
- Money is stored as integer paise and shown as rounded rupees with Indian grouping: ₹1,23,457 (Plan §3 rule 4).
- **Own INR formatter** in the engine with tests: ₹1,23,457 · 1.2L · 2.5Cr. Hermes doesn't support compact `Intl` notation on iOS, and Android behaviour varies by OS version ([Hermes Intl][hermes-intl]); `en-IN` grouping is documented by [MDN][mdn-intl].
- Compact forms (1.2L) only where space is tight (chart labels, tiles). Never in a field being edited or where the exact value matters.
- Amounts never truncate with an ellipsis. At large text sizes the layout wraps (label above value) instead.
- Screen readers hear amounts as words ([accessibility.md](accessibility.md) §4).

### 4.4 Scaling

- Font scaling stays on (`allowFontScaling` is the React Native default). Cap it with `maxFontSizeMultiplier` **only** on share cards, which are fixed images ([RN Text][rn-text]; Plan §5.4).
- Layouts are tested at 200% ([accessibility.md](accessibility.md) §7). The Shugyo BRD asked for 1.3× (BRD §18.3); the approved plan's 200% supersedes it.

## 5. Spacing, layout, radii and targets

### 5.1 Spacing (4-pt grid)

Values: `0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64` (dp). **Proposed defaults** (screens may deviate with a reason in their spec):

| Use | Value |
|---|---|
| Screen side padding | 16 (12 on screens narrower than 380dp where a 7-column grid needs room, e.g. the heatmap) |
| Card padding | 16 (20 for hero cards) |
| Gap between cards | 12 |
| Gap between sections | 24 (32 before a new topic on long screens) |
| Gap between chips, and between a label and its field | 8 |
| Icon-to-text gap | 8 (4 inside chips) |
| List-row vertical padding | 12 |
| Hairline gaps (progress segments) | 2–4 |

**One-screen layouts.** The Shugyo BRD wants every screen to fit a 390×844 screen without scrolling, with long lists moving to "See all" pages (BRD §3.2). Keep that at the default text size. At larger text sizes screens scroll, because 200% text can't fit one screen (conflict-log 35, settled).

### 5.2 Radii

| Token | Value | Use |
|---|---|---|
| `xs` | 6 | Small tags and status labels |
| `sm` | 8 | Progress bars' inner shapes, heatmap cells |
| `md` | 12 | Icon tiles; small thumbnails |
| `lg` | 16 | Text fields, list groups, small cards, info notes (Site `--radius-sm: 16px`) |
| `xl` | 24 | Cards, sheets (top corners), story cards (Site `--radius: 24px`, `.card`) |
| `pill` | 999 | Buttons, chips, segmented controls, coin pill, streak chip, tracks (Site `.btn`, `.lq-chip`) |

The site's buttons are pills (`.btn { border-radius: var(--r-pill) }`). The Shugyo BRD's 18px button radius (BRD §3.2) is superseded under Plan C2.

### 5.3 Touch targets and disabled state

- **Minimum touch target: 48** (dp/pt) on both platforms. That meets Apple's 44pt and Android's 48dp ([Apple accessibility][apple-a11y]; [Android accessibility][android-a11y]) and is double WCAG 2.2's 24px minimum ([WCAG 2.5.8][wcag-target]). Smaller visuals get `hitSlop`; hit areas never overlap.
- **Disabled opacity: 0.38**, applied to the whole control.

## 6. Elevation

| Level | Light | Dark | Use |
|---|---|---|---|
| 0 | none | `bg` | Screen background |
| `level1` | `0 1 2 rgba(27,22,64,0.06)` | `surface` | Cards at rest (Site `.card` uses a similar 1–2px shadow) |
| `level2` | `0 4 12 rgba(27,22,64,0.08)` | `surface.raised` | Floating elements: add bar, toasts |
| `level3` | `0 8 24 rgba(27,22,64,0.12)` | `surface.raised` | Sheets, dialogs, menus |

Shadows are tinted with `ink` (27, 22, 64), as on the site. In dark mode there are no shadows; elevation is shown by lighter surfaces (research.md §C; [Apple dark mode][apple-dark]).

## 7. Iconography

| Rule | Detail | Source |
|---|---|---|
| Set | **Material Symbols Rounded**, as the business specified. The licence goes in the dependency ADR | BRD §3.2 |
| Sizes | 24 default; 20 in dense rows; 16 inline with `footnote` text. Interactive icons always sit in a 48 target | Token 48 |
| Style | Outlined by default; filled for the selected tab or an active state | — |
| Colour | `ink` or `text.2` by default; `primary` for interactive emphasis; semantic colours for status; `onPrimary` on primary fills. `muted` (3.9:1) is the lightest allowed icon colour on light surfaces. **Never pastel icons on light surfaces** | Plan §5.7 #7; [WCAG 1.4.11][wcag-nontext] |
| Meaning | An icon is paired with a text label, except universal controls (back, close, add, more), which carry an accessibility label | [Apple accessibility][apple-a11y] |
| Category icons | One icon per category (Plan D4 and conflict-log 61, 11 categories: Food, Eating out, Travel, Shopping, Bills, Rent, Family, EMIs, Health, Fun, Other), the same everywhere (chips, rows, insights); names in categories.md §2 (Food `grocery`, Eating out `restaurant`). The Journeys show the starting set: fork and knife for Food (now Eating out's `restaurant`), bus for Travel, bag for Shopping, receipt for Bills, home for Rent, dots for Other | Journeys p.12, p.14 |
| Icon tiles | 40×40, `md` radius, `tint` fill with a `primary` icon (5.3:1) in light; `surface.raised` with a `primary` icon (8.1:1) in dark | Journeys rows *(computed)* |
| 3D icons | paisaroll.com uses small 3D category icons. They are A13 of the art brief, which stays in it (conflict-log 105; [art-direction.md](art-direction.md) §4.5); until then Material Symbols Rounded | Site |
| Tab bar on iOS | SF Symbols in the iOS system tab bar; Material Symbols Rounded everywhere else (conflict-log 93) | Plan §4 |

## 8. Liquid Glass and system materials (iOS 26)

| Rule | Source |
|---|---|
| Liquid Glass appears **only in the native tab bar and navigation bars** that iOS draws itself (Expo Router native tabs) | Plan §4, §5.3 |
| Never in the content layer: no glass cards, sheets, buttons or overlays of our own | [Apple materials][apple-materials] |
| **Never behind numbers.** If a native sheet would render translucent, give it an opaque `bg` fill, because sheets show amounts | Plan §5.3, §5.7 #9 |
| No pastel tints on glass: NN/g found legibility and contrast failures in iOS 26, and pastels would make them worse | [NN/g Liquid Glass][nng-glass] |
| Android uses Material system bars. No blur imitation | Plan §5.3 |
| The site's quiz card uses a blurred translucent panel (`.lq-card` `backdrop-filter`). The app does not copy it | [Apple materials][apple-materials] |

## 9. Illustration and 3D art

The look is direction A + C ([direction-ac.md](direction-ac.md), conflict-log 104): calm cards and no scenery or characters; the money level, the coin and the badges are drawn in code. Interim pictures are in [interim-art.md](interim-art.md) (conflict-log 97); the art brief (A5–A9, A13) is [art-direction.md](art-direction.md). Rules that touch tokens:
- Art never carries text, numbers or scores. All words are UI text, so they translate, scale and reach screen readers (Identity §1; Plan §3 rule 1).
- Art sits on `bg` or `surface.cool` in light and `bg` or `surface` in dark, and is checked on both.
- All art and animation files together ≤ 4 MB; each Lottie file ≤ 50 KB (conflict-log 100).

## 10. App icon and splash notes

- **Icon:** adapt the existing brand mark rather than invent a new one. The site's mark (`favicon.svg`) is an `ink` rounded square with a lavender (`#C5BAFF`) coin carrying a ₹ drawn in `ink`, and three lavender speed lines to its left: a rolling rupee. Deliverables and platform variants: [art-direction.md](art-direction.md) §4.
- **Splash:** static. The mark centred on `#FBFBFB` (light) or `#141218` (dark). It stays only as long as loading takes, with no animation or theatre (Plan §5.7 #4; cold start < 2s, Plan §11).
- The site's web manifest already uses `theme_color #1B1640` and `background_color #FBFBFB`, which matches.

## 11. How tokens are consumed

1. **Components never use raw hex, rgb or pixel values.** They read semantic names (`bg`, `ink`, `primary`, `surface.inverse`…) from the theme. **Proposed — needs sign-off:** an ESLint rule that rejects hex colour literals outside `packages/design-tokens` (the ESLint config is orchestrator-owned).
2. **One theme hook** resolves names for the current scheme. The scheme follows the phone (`useColorScheme`) and updates live; there is no in-app theme setting (Plan D8; research.md §B Settings).
3. **Token groups:** colour (light, dark, aliases §3.4), type (family, size, line height, weight, and `fontVariant` on amount tokens), spacing, radii, elevation (light shadows; dark surface mapping), motion (durations in ms, cubic-bezier easings: [motion-haptics.md](motion-haptics.md) §2–3), touch target, disabled opacity.
4. **Declared pairs:** each component's foreground/background pairs are listed in the token package with a size class, and CI tests them (§3.6).
5. **Storybook** shows every component and state in both themes; that is gate G1 (Plan §5.8).
6. **Changes:** open a `contract-change` issue; the orchestrator updates the package; components never patch a value locally (CLAUDE.md §8).

## 12. Open items

| # | Item | Status |
|---|---|---|
| 1 | Theme resolution for light-only names and the six aliases (§3.4) | Proposed — needs sign-off |
| 2 | Reading of "text on pastels is ink" as blue + lavender only (§3.5) | Proposed clarification — needs sign-off |
| 3 | Chart series palette (§3.8) | Proposed — needs sign-off after ramp work |
| 4 | Increase Contrast variants (§3.6) | Proposed — needs sign-off |
| 5 | ₹ glyph in Plus Jakarta Sans (§4.1) | Phase 0 check |
| 6 | iOS Bold Text weight step (§4.1) | Proposed — needs sign-off |
| 7 | Scrolling allowed at large text despite the BRD's one-screen rule (§5.1) | Settled: conflict-log 35 |
| 8 | SF Symbols in the iOS tab bar (§7) | Decided: conflict-log 93 |
| 9 | Hex-literal lint rule (§11) | Proposed — needs sign-off |

[monzo-tone]: https://monzo.com/tone-of-voice/
[11fs-payday]: https://www.11fs.com/article/the-payday-playbook-designing-around-the-moment-money-lands
[ccpa]: https://www.barandbench.com/law-firms/view-point/ccpa-steps-in-to-curb-dark-patterns
[cnbc-robinhood]: https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html
[zerodha]: https://zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps
[peak-end]: https://lawsofux.com/peak-end-rule/
[apple-motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[bfm]: https://builtformars.com/case-studies/opening-12-bank-accounts
[growth-grammarly]: https://growth.design/case-studies/grammarly-onboarding-survey
[material-dark]: https://codelabs.developers.google.com/codelabs/design-material-darktheme/
[apple-dark]: https://developer.apple.com/design/human-interface-guidelines/dark-mode
[nng-dark]: https://www.nngroup.com/articles/dark-mode/
[wcag-contrast]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
[wcag-nontext]: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
[wcag-target]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
[apple-color]: https://developer.apple.com/design/human-interface-guidelines/color
[leonardo]: https://leonardocolor.io/
[mcu-contrast]: https://github.com/material-foundation/material-color-utilities/blob/main/concepts/contrast_for_accessibility.md
[refactoring-ui]: https://www.refactoringui.com/previews/building-your-color-palette
[apple-charts]: https://developer.apple.com/design/human-interface-guidelines/charting-data
[nng-charts]: https://www.nngroup.com/articles/choosing-chart-types/
[pjs]: https://github.com/tokotype/PlusJakartaSans
[inter]: https://rsms.me/inter/
[apple-type]: https://developer.apple.com/design/human-interface-guidelines/typography
[mukta]: https://fontsource.org/fonts/mukta/about
[rn-textstyle]: https://reactnative.dev/docs/text-style-props
[hermes-intl]: https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md
[mdn-intl]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat
[rn-text]: https://reactnative.dev/docs/text
[apple-a11y]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[android-a11y]: https://developer.android.com/guide/topics/ui/accessibility/apps
[apple-materials]: https://developer.apple.com/design/human-interface-guidelines/materials
[nng-glass]: https://www.nngroup.com/articles/liquid-glass/
