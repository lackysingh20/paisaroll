# Visual direction A + C: calm screens, rings for the money level

> **Status:** Decided by the owner, 2026-12-23 (conflict-log 104, which settles row 101). This page supersedes the *look* of the bridge, character, ladder, coin and badge art in [art-direction.md](art-direction.md) §2–4 and §13 and in [components.md](components.md) §19, §20 and §26. The data behind them does not change: stages, obstacles, plank counts, badge rules, copy rules and accessibility labels stay as those pages define them. Mockup: [mockups/direction-ac.png](mockups/direction-ac.png).

## 1. Why

The owner rejected the storybook bridge (a person on a wooden bridge, house, tree) as reading like a children's book (conflict-log 101). Research on adult finance apps (Copilot, Apple Card, CRED, Robinhood, Monzo, Revolut) found:

- They show progress as bars, rings and segmented tracks, never as landscapes.
- They lead with one calm number.
- They keep big animations for rare moments; Robinhood removed confetti after regulator criticism.

Three directions were mocked: A "Quiet Ledger", B "Soft Prism" and C "Orbit". The owner liked A and C and found B kitsch. This page is the merge of A and C.

## 2. The rules

1. **Everyday screens are from A.** Calm cards on `bg`, the number first, one violet action colour, no scenery.
2. **The money level is from C.** Five concentric rings, one per identity. The innermost ring is The Rookie and the outermost is The High Roller. Each ring is drawn as four arcs with small gaps, so 20 arcs in all.
3. **Arcs replace planks one for one.** The arc count per stage is the plank count of components.md §20: no quiz 0 (every ring empty, conflict-log row 106), Rookie 2, Grinder 8, Strategist 12, Money Master 16, High Roller 20. Arcs fill from the innermost ring outward, clockwise from 12 o'clock.
4. **No numbers.** Nothing on screen or in a label counts arcs or rings ("12 of 20", "ring 3"). The rings are one image element with the existing words-only label (components.md §20, Accessibility).
5. **The obstacle is words.** The obstacle line and "Next: …" are shown as text under or beside the rings with a small Material Symbols icon. No props or scenery.
6. **One coin.** The coin is a flat violet disc (`primary.light` to `primary`) with a white leaf glyph. It has no ₹ or other currency sign and no text, and is the same everywhere: the Home pill, Rewards, coin history and check-in.
7. **Badges are icon tiles.** A rounded-square tile, 56 dp, radius `lg`. Earned: `tint` fill and a `primary` Material Symbols icon. Locked: `surface.neutral` grey fill (owner, 2026-12-23) and a `text.3` lock icon, with the word "Locked" kept (components.md §26).
8. **No new library.** Everything is drawn with react-native-svg (ADR 0312) and Reanimated. No Skia and no Rive file. Lottie (ADR 0313) stays only where conflict-log 97 and 100 already allow it.
9. **Tone (art-direction.md §2.4 still holds).** No confetti, coin showers, cash, sparkles, gloss, gradients beyond the coin's, faces or characters. Nothing flashes. Everything settles within 5 s.

## 3. Components

### 3.1 `MoneyRings` (packages/ui), replacing the BridgeScene placeholder

| Field | Spec |
|---|---|
| Props | The same as BridgeScene: `stage`, `highlightNext`, `levelUpFrom`, `a11yLabel`, plus `size` (`sm` 120 dp on the Home card, `lg` 240 dp on P-Level and P-LevelUp). |
| Drawing | 5 rings. On `lg` the radii run evenly from 36% to 100% of the half-size. Stroke is 8 dp on `lg` and 5 dp on `sm`, with round caps and about 10° gaps between arcs. |
| Colours | Filled arcs in `primary`. Rings already passed in full are `primary.light` at full strength (conflict-log 107, M12: at 70% they were under 3:1 in the light theme). Empty arcs are `tint` (dark theme: `surface.raised`). The next arc gets a 2 dp `primary` outline when `highlightNext`. |
| Centre | Empty, except on P-LevelUp, where a tick is drawn in. |
| No quiz | Every ring empty in `tint`, with the existing no-quiz copy and "Find your money level" card (D2). |
| States | Loading (empty rings) · ready · level-up · reduced motion · error. Error and loading keep the card's height so nothing jumps. |

### 3.2 Home level card (P-Home, PRD §6.2 row 7)

The rings (`sm`) sit on the left. On the right:
- "YOUR MONEY LEVEL" (`caption`, upper case);
- the heading "You are {identity}" (`title2`);
- the identity tagline;
- one line, "Next: {next step}".

Under the card is a "Next step" row with the obstacle icon and line, which opens P-Level. This is the mockup's layout. The whole card is one button with the existing label.

### 3.3 P-Level

The rings at `lg` at the top, then the identity name and tagline, then the existing content of P-Level (the obstacle, next step and plan link). The ladder (§3.5) stays below.

### 3.4 P-LevelUp

These timings replace motion-haptics.md §6.2's plank steps, inside the same `hero` ceiling.

| Order | Step | Timing |
|---|---|---|
| 1 | The heading "NEW MONEY LEVEL" and the identity name fade in | `long` |
| 2 | The new arcs fill clockwise, ring by ring | Together ≤ 1000 ms (`hero`) |
| 3 | The newly closed ring glows once: a soft `primary` halo fading in and out | `long` |
| 4 | The tick draws in the centre; the one success haptic fires as the tick completes | `medium` |
| 5 | The tagline and "See what's next" appear | — |

- The `celebrate` played-flag rule (motion-haptics.md §6) still applies.
- Never shown for a level-down.
- Reduce Motion: the final frame with the tick, a fade only, and the haptic still fires once.

### 3.5 Ladder (components.md §19)

Five rows, one per identity, each with:
- a small 24 dp ring glyph: filled for passed and current, outlined for future;
- the short name;
- "You're here" on the current row.

Tapping a row shows its name and tagline only (Q38, conflict-log 98). There are no numbers. The horizontal rungs are retired.

### 3.6 Coin (`CoinGlyph`, packages/ui)

The flat leaf coin of rule 6, at sizes 16, 20, 24 and 48 dp. It is used by the Home coin pill, Rewards (48 dp, beside the balance and "no cash value"), coin history rows and check-in.

### 3.7 Badge tiles (`BadgeArt`, packages/ui)

The tile of rule 7, laid out in a 2-column grid on P-Rewards with the name under each tile. Icons, all Material Symbols:

| Badge | Icon |
|---|---|
| Goal Achiever | `flag` |
| 7-Day Streak | `local_fire_department` |
| No-Spend Hero | `pause_circle` |
| ₹10K Saver | `savings` |
| A Grade | `workspace_premium` |
| Squad Builder | `group` |

- Earning a badge: the tile scales in over `medium`, with a Toast and no haptic (unchanged).
- No "New" tag in V1 (owner, 2026-12-23): it needs a "viewed" rule and adds a nudge. Earning a badge still shows the I02 toast.

### 3.8 Streak strip

The 7-day strip of circles already built in batch 7 (`StreakStrip`) is direction A as it stands. No change.

## 4. What is retired

- `Character.tsx` and the bridge scene (`BridgeScene`, `Obstacle`, `scene-palette`) from `ws7/bridge-v2`.
- The shield medallions and the gold coin from `ws8/coin-badges-ladder`.
- The Rive commission deliverables A1–A4 and A10 (art-direction.md §1), unless the owner reopens them.

The logic in those branches is kept and moved onto the new components:
- obstacle keys;
- Reduce Motion handling;
- the level-up order and its played flag;
- the tappable ladder;
- the Jest resolver for Reanimated.

## 5. Copy that names the bridge (Decided: conflict-log 105)

Two strings name the bridge, which is no longer drawn:

| File | Before | Decided |
|---|---|---|
| `reveal/strings/en.ts` `crossed` | "You've crossed the bridge. Keep it this way." | "You're at the top level. Keep it this way." |
| `insights/strings/en.ts` `levelTeaser` | "Something changed on your bridge…" | "Something changed in your money level…" |

The owner approved both strings on 2026-12-23 (conflict-log 105).
