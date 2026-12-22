# Art direction: brief for the 3D / Rive artist

> **Superseded look (2026-12-23):** the owner rejected the storybook style (conflict-log 101). The app's visual direction is now [direction-ac.md](direction-ac.md) (conflict-log 104). A1–A4 and A10 are retired unless the owner reopens them; §2.4 (tone), §7–9 (colour, reduced motion, budgets) still hold.

> **Brief cut down (2026-12-23, conflict-log 105):** the owner dropped the character and bridge pieces (A1–A4, A10) from the brief. The brief now covers the app icon, splash and empty-state art (A5–A9) and the category icons (A13). §3, §5–6 and every mention of the character or bridge are kept for the record only.

> **Status:** v0.1, 2026-12-06. Commission brief for the PaisaRoll app art (Plan D15: nothing usable exists yet, so new art is commissioned; engineering uses placeholders until it arrives). It is written to be sent to an artist as is, with §15's open items settled first. The tokens it refers to are in [brand-and-tokens.md](brand-and-tokens.md); motion timings in [motion-haptics.md](motion-haptics.md); the components that host the art in [components.md](components.md).

**How sources are cited.** Research claims link to URLs from [research.md](research.md). *Plan* = `docs/plans/master-plan.md`; *PRD* = `docs/product/prd-v1.md`; *Copy* = `docs/product/copy-style.md`; *Bridge* = `PaisaRoll_Bridge_Story_Logic.docx`; *Identity* = `PaisaRoll_V1_Financial_Identity.md`; *BRD* = `Shugyo-BRD.pdf`; *Site* = paisaroll.com files read on 2026-12-05; *Stack* = `docs/engineering/stack-research-2026-12.md`; *WS3 code* = branch `ws3/mobile-foundation`, read 2026-12-06. **Proposed — needs sign-off** marks anything the sources don't settle.

---

## 1. The job in one page

**PaisaRoll** is an Android and iOS app that helps salaried Indians, mostly aged 21–35, turn their monthly salary into a plan and a daily habit (PRD §1). A short quiz gives each user a **money identity** on a five-step ladder. On the Home screen a young man is building a **bridge** of 20 planks: how many planks are built comes from the identity, and the obstacle in front of him is the user's most important money gap (Bridge §1–3). When the user improves, planks are added in a short **level-up** moment.

You are asked for (A1–A4 and A10 struck out: dropped by the owner on 2026-12-23, conflict-log 105):

| ID | Deliverable | Format |
|---|---|---|
| ~~A1~~ | ~~Character rig~~ (dropped) | — |
| ~~A2~~ | ~~Bridge scene: planks 0–20, obstacles, celebrate~~ (dropped) | — |
| ~~A3~~ | ~~5 identity scenes~~ (dropped) | — |
| ~~A4~~ | ~~Ladder (5 levels)~~ (dropped) | — |
| A5 | Empty-state illustrations (about 8) | WebP stills |
| A6 | 3 Wrap backgrounds (monthly-read themes) | WebP stills |
| A7 | App icon (adapted from the existing mark) | Layered masters + exports |
| A8 | Splash mark | PNG, light and dark |
| A9 | Store screenshot art (backgrounds; the character poses went with A1) | Layered masters; composed by WS9 |
| ~~A10~~ | ~~Bridge static fallbacks~~ (dropped) | — |
| A11–A12 | Coin glyph, badge medallions: drawn in code instead ([direction-ac.md](direction-ac.md) §3.6–3.7) | — |
| A13 | Category icons | See §4.5 |

All of it must fit **about 4MB** so the app stays under 30MB (Plan §5.8; BRD §18.3), run smoothly on low-end Android phones (PRD §1), work in **light and dark** themes, and have a **reduced-motion** form. Art carries **no text and no numbers**: every word is live app text (Copy §10 rule 8).

## 2. The look

### 2.1 References

The style is the live paisaroll.com site (Plan §5.8: the brief is written from the site's style).

| Reference on the site | What to take from it |
|---|---|
| Hero town (`city-d.webp`): a 3D isometric Indian town with districts named Finance District, Weekend Ave, Motor Lane, Food Street, Home Block and Mall Road | The world: soft, toy-like 3D, rounded forms, warm Indian street details, isometric camera |
| Rookie mascot (`mini-0.webp`; the CSS calls the character `.lq-boy`) | The character: a young Indian man in a lavender shirt, friendly, simple features |
| Small 3D category icons | Material and lighting for small objects |
| Brand mark (`favicon.svg`): an `ink` rounded square with a lavender coin carrying an `ink` ₹ and three lavender speed lines, a rolling rupee | The app icon's starting point (A7) |
| Ladder on the quiz result: five rising steps, the user's step lit, names only | The ladder (A4) |

The site's existing 3D files can't be used as delivered art (Plan D15). Whether their source files and licence can be obtained to match the character exactly is open (§15 item 2).

### 2.2 Colour

| Role | Light theme | Dark theme | Source |
|---|---|---|---|
| Backgrounds the art sits on | `bg` #FBFBFB, `surface.cool` #E8F9FF | `bg` #141218, `surface` #1D1B22 | brand-and-tokens.md §3.2–3.3 |
| Brand pastels | #E8F9FF, #C4D9FF, #C5BAFF (lavender), #EEEAFF | Pastels as accents and small highlights, not large fills | brand-and-tokens.md §3.1; research.md §C |
| Accent | `primary` #5B45E0 | #C5BAFF | brand-and-tokens.md §3 |
| Shadows and outlines | Deep indigo based on `ink` #1B1640, never black | Deeper indigo; no glowing edges | brand-and-tokens.md §9 |
| Skin tones | Natural, warm, consistent | The same skin tones under dusk light; never shifted to grey or purple | **Proposed** |

Saturated colours vibrate on dark backgrounds and pure white should be avoided (research.md §C, Material dark theme), so dark-theme art uses dusk lighting with soft highlights rather than bright pastel fields.

### 2.3 Light, materials and camera

- Soft daylight from the upper left with gentle ambient occlusion, as on the site (**Proposed** direction).
- Matte, slightly rounded materials; no chrome, glass, gold or glitter (gold and shine read as luxury and wealth display, §2.4).
- Isometric or near-isometric camera, consistent across A2–A4.
- Rendering in Rive: the 3D look is achieved with vector shading and, only where needed, small baked textures (§5).

### 2.4 Tone: what the art must and must not say

PaisaRoll is a calm money coach, not a game of chance and not a lender (Plan §3 rules 5–7; research.md §A.10, §F).

| Do | Don't | Source |
|---|---|---|
| Show progress, effort and calm problem-solving | Show fear, injury, tears, shame, debt collectors or disaster | Plan §3 rule 5; Copy §6 |
| Celebrate saving habits and level-ups | Celebrate spending: no confetti, shopping sprees or cash showers | Plan §5.7 #1; [CNBC on Robinhood][cnbc]; [Zerodha][zerodha] |
| Keep "The High Roller" calm and earned: a view across the finished bridge | Dice, chips, cards, roulette, slot machines, casinos, stacks of cash, champagne, flashy cars | research.md §F #13 ("High Roller" is a gambling term; name tested at G2, D11) |
| Draw a coin without any currency sign | ₹ or any currency sign on the in-app coin | BRD §13.1; Plan §3 rule 7 |
| Use generic objects | Real logos, banks, insurers, funds, apps, shop brands or vehicle makes | Plan §3 rule 6 |
| Generic first-aid kit for health | The red cross emblem | **Proposed** |
| Leave room for live text | Text, numbers, letters, plank counts or scores in the art | Copy §10 rule 8; Plan §3 rule 1 |
| No flashing | Anything flashing more than three times a second | [WCAG 2.3.1][wcag-flash] |

## 3. Character and story

### 3.1 The character

- A young Indian man, early to mid twenties, in a lavender shirt, as on the site's mascot. The Bridge document calls him "he" throughout.
- Friendly, simple features, readable at small sizes (the Home bridge card is about 360 × 240 points on a typical phone, **Proposed**).
- Moods needed (A1): **idle**, **happy**, **thinking**, **proud**; gestures: **wave**, **celebrate**. Moods are calm: "thinking" is the face for obstacles, never worry or fear.
- Turnaround (front, three-quarter, side, back) and an expression sheet are delivered at gate R1 (§12).
- **Open:** whether a woman character, or a choice of character, is wanted for V1 (§15 item 1). The website and the Bridge document show only the man.

### 3.2 The bridge

Plank counts by stage (Bridge §1; PRD §4.8). The API sends only the stage; the app converts it to planks (components.md §20).

| Stage | Planks | Story (Bridge §1) |
|---|---|---|
| No quiz yet | 8 | Spends money without a clear monthly plan (obstacle `unplanned`) |
| The Rookie | 2 | Your money journey begins |
| The Grinder | 8 | Building the foundation |
| The Strategist | 12 | Smarter moves |
| The Money Master | 16 | Protecting and growing |
| The High Roller | 20 | Successfully crosses the bridge |

Plank counts are storytelling milestones, not visible financial scores (Bridge §3): the art must never print or imply a count. Every integer 0–20 must render correctly, because a level-up builds planks one at a time (motion-haptics.md §6.2).

### 3.3 Obstacles

One obstacle shows at a time: the first that applies in this order (Bridge §2–3). The meaning to convey is the Bridge line; the second-person app copy is in Copy §3.1. The visual ideas are **Proposed** starting points for R2; each shows a gap the character can solve, never a disaster.

| Key | Bridge meaning | Proposed visual |
|---|---|---|
| `deficit` | His salary can't cover his monthly expenses | He holds a short stack of planks in front of a gap that needs more |
| `essentials` | Basic needs take most of his salary | Big rent and grocery crates fill the bridge deck, leaving little room |
| `debt` | Loan repayments eat into his salary | A heavy sack strapped to his back slows his steps |
| `health` | Medical bills could disrupt his plans | A loose, wobbly plank ahead with an unopened first-aid kit beside it |
| `term` | His family lacks protection if something happens | Light drizzle over his family's home on the far bank; a closed umbrella in his hand |
| `emergency` | Unexpected expenses could undo his progress | A gust rattles the newest planks; a coil of rope lies untied |
| `investing` | His money isn't growing fast enough | A sapling in a small pot on the deck, not yet planted |
| `lifestyle` | Unplanned purchases take his available money | Shopping parcels piled on the deck from Mall Road |
| `unplanned` | No quiz yet: spends without a clear monthly plan | Signposts point several ways; a folded map sticks out of his pocket |
| `none` | No gap (High Roller) | Clear path; he stands across the bridge |

"Not sure" answers never trigger an obstacle (Site `levelquiz.js`), so there is no "unknown" obstacle.

### 3.4 Identity scenes and ladder

Taglines are exact (Identity §2; Copy §3). Scenes are **Proposed** concepts, set in districts of the site's town.

| Identity (`identity` value) | Tagline | Proposed scene |
|---|---|---|
| The Rookie (`rookie`) | Your money journey begins. | Sunrise at the edge of town; he sets off with a small backpack and a map |
| The Grinder (`grinder`) | Building your financial foundation. | Home Block: he lays the first rows of bricks of a small house |
| The Strategist (`strategist`) | Making smarter moves with your money. | At a table with a town map and route markers, planning the week |
| The Money Master (`money_master`) | Protecting and growing your wealth. | Tending a healthy young tree under an open umbrella |
| The High Roller (`high_roller`) | You've taken control of your financial game. | Golden hour at a viewpoint across the finished bridge, a small flag planted; calm, no luxury props |

Names may change after the G2 user test (D11; names live in config), so no scene may depend on the name. The **ladder (A4)** shows five rising steps with the character on the current step and that step lit; names are app text below the art (components.md §19).

## 4. Deliverables

### 4.1 List

| ID | Item | Contents | Format | Used on |
|---|---|---|---|---|
| A1 | Character | Rig with the moods and gestures in §3.1; also the source for the copies nested in A2–A4 | `character.riv`, artboard `Character` | P-Intro story cards (**Proposed**); nested in A2–A4 |
| A2 | Bridge | Bridge with planks 0–20, every obstacle in §3.3, next-plank highlight, celebrate; character nested | `bridge.riv`, artboard `Bridge` | P-Home (bridge card), P-Level, P-LevelUp |
| A3 | Identity scenes | 5 scenes (§3.4) on one artboard, chosen by `identity`; entrance ≤ 1000ms then still | `identity.riv`, artboard `IdentityScene` | P-Reveal, P-LevelUp |
| A4 | Ladder | 5 steps, character on the current one, step-up and celebrate | `identity.riv`, artboard `Ladder` | P-Reveal, P-Level |
| A5 | Empty states | About 8 stills: no spends, no goals, insights not ready, no bills, no badges yet, statement upload, offline, something went wrong | WebP, transparent background | EmptyState on P-Spends, P-Goals, P-Insights, P-Bills, P-Rewards, P-StmtUpload, error states |
| A6 | Wrap backgrounds | 3 portrait backgrounds for the monthly-read themes: Classic (free) and two themes bought with 50 and 100 coins; Shugyo called them Sunset and Royal Night, final names open (Plan §2.4 Q4; PRD §9.4) | WebP, 1080 × 1920 (**Proposed**) | StoryCard and ShareCard on P-MonthlyRead, P-Share, P-Themes |
| A7 | App icon | Adapted from the brand mark (§2.1) — not a new logo | §4.2 | Stores, home screen |
| A8 | Splash mark | The mark alone, light and dark | PNG | P-Splash |
| A9 | Store screenshot art | Background art and 3–4 character poses rendered from A1; WS9 composes the screenshots with real app screens and fictional data | Layered masters + PNG | Play Store, App Store (WS9 owns store listing assets, Plan §10) |
| A10 | Bridge fallbacks | One still per plank state: 2, 8, 12, 16, 20 planks; no obstacle (the caption carries it); light, plus dark only where the light still fails on `bg` dark | WebP | BridgeScene when Rive can't load (PRD §4.8) |

**Not commissioned:** Lottie files (motion-haptics.md §10), audio, store video.

### 4.2 App icon and splash

| Item | Spec | Source |
|---|---|---|
| Mark | Keep the rolling rupee: `ink` square, lavender coin with `ink` ₹, three speed lines. The artist may add subtle depth to match the town, keeping it recognisable at 48px (**Proposed**) | brand-and-tokens.md §10 |
| Android | Adaptive icon: separate foreground, background and monochrome layers. The WS3 app config already expects these three files, with `#1B1640` as the background colour | WS3 code (`app.json`) |
| iOS | Square master; light, dark and tinted appearances as iOS 26 supports them, prepared for Apple's current icon tooling. Confirm the exact files at R0 | **Proposed**; verify at R0 |
| Stores | Play listing icon and App Store icon from the same master; sizes confirmed against the current store requirements at R0 | — |
| Splash | The mark centred on #FBFBFB (light) and #141218 (dark); static; shown only while loading (cold start < 2s). The WS3 config already uses these two colours with light and dark splash images | brand-and-tokens.md §10; PRD §3.4; WS3 code |
| Clear space | Leave room so nothing is clipped by Android's circular splash and icon masks | — |

### 4.3 Coin glyph (A11, Proposed)

> **Replaced (conflict-log 104):** the coin is drawn in code as a flat violet disc with a white leaf glyph ([direction-ac.md](direction-ac.md) rule 6, §3.6). The text below is kept for the record.

A small coin for the coin balance pill, coin history and rewards (components.md §25). Lavender coin with a simple emblem (a star, or the speed-line motif). **Never ₹ or any currency sign**, so coins can't be mistaken for money (BRD §13.1; Plan §3 rule 7; [PRS: Online Gaming Act][prs]). Readable at 16 and 24 points. SVG master + WebP.

### 4.4 Badges (A12): icon tiles, no art needed

The medallions are replaced by icon tiles that the app draws: a rounded square with a Material Symbols icon, earned or locked, for the six badges of PRD §9.7. The tile, its colours and the icon for each badge are in [direction-ac.md](direction-ac.md) §2 rule 7 and §3.7 (conflict-log 104). Nothing is commissioned for A12. As before, the ₹10K Saver tile carries no number or ₹: the name is app text.

### 4.5 Category icons (A13, Proposed)

Small 3D icons for the 11 categories in `docs/product/categories.md` §2, in the site's icon style. Only if the budget allows after A1–A10; otherwise the app uses Material Symbols Rounded (brand-and-tokens.md §7).

## 5. Rive technical rules

| # | Rule | Source |
|---|---|---|
| 1 | Target runtime: `@rive-app/react-native` 0.5.x (pre-1.0), Android and iOS | Stack §1 |
| 2 | **Data binding through View Models only.** State-machine inputs, events and text-run APIs are deprecated and throw from 0.5.0, so the files must not rely on them | Stack §1; Plan §5.8 |
| 3 | One state machine per artboard, named `Main` | **Proposed** |
| 4 | Each artboard has exactly one View Model, with a default instance named `default` holding the defaults in §6 | **Proposed** |
| 5 | Property and enum names are exactly as in §6 (camelCase) | **Proposed** |
| 6 | **Settle:** after an entrance or a trigger the scene comes to rest within 5s; no endless loops | [Rive best practices][rive-bp]; motion-haptics.md §9 |
| 7 | **Reduced motion:** every artboard honours `reduceMotion` (§8) | [Rive best practices][rive-bp] |
| 8 | No text runs, no embedded fonts, no audio | Copy §10 rule 8; size budget |
| 9 | Vector first. Baked textures only where vector can't give the look; compressed, at the smallest size that is sharp on a large phone; counted in the budget | §9 |
| 10 | Expensive effects (soft shadows, blurs, large meshes, many clipping layers) used sparingly and checked on the low-end Android device at R3 | **Proposed** |
| 11 | The artboard contains its own backdrop (sky, water, ground) so it reads as a scene inside the app's card; the app clips it to the card's 24-point corners | **Proposed** |
| 12 | Aspect ratios: Bridge 3:2; IdentityScene 1:1; Ladder 2:1; Character 1:1; fit "contain", centred | **Proposed** |
| 13 | Export from a paid Rive plan: free-plan exports show a Rive splash screen (Stack cites the Cadet plan at $9 a seat) | Stack §1 |
| 14 | Nested artboards (the character inside A2–A4) are driven by their parent; engineering sets only the top-level View Model | **Proposed**; confirm in the R0 spike |

## 6. View Model contract

These are the only properties engineering sets. Types are Rive View Model types. **Max time** is the timing contract: because events are deprecated, the app times haptics and focus against these limits (motion-haptics.md §9 rule 6).

### 6.1 `CharacterVM` (artboard `Character`; also nested in A2–A4)

| Property | Type | Values / range | Default | Meaning | Max time |
|---|---|---|---|---|---|
| `mood` | Enum | `idle`, `happy`, `thinking`, `proud` | `idle` | Face and pose; changes blend over about 300ms | 300ms |
| `wave` | Trigger | — | — | One wave, then back to `mood` | 1000ms |
| `celebrate` | Trigger | — | — | One cheer; peak within 150ms; back to `mood` | 1000ms |
| `isDark` | Boolean | — | `false` | Dark-theme palette and dusk lighting | Instant |
| `reduceMotion` | Boolean | — | `false` | No idle beats; triggers show their end pose without movement | Instant |

### 6.2 `BridgeVM` (artboard `Bridge`)

| Property | Type | Values / range | Default | Meaning | Max time |
|---|---|---|---|---|---|
| `planks` | Number (integer) | 0–20 | 0 | Built planks; the character stands on the last built plank; at 20 he is across. The app sends integers in range only | — |
| `animateBuild` | Boolean | — | `false` | When true, each plank that becomes built plays its build; when false, changes show at once (first load, Reduce Motion, resume) | — |
| (plank build) | — | — | — | One plank settling into place | 300ms each |
| `highlightNext` | Boolean | — | `false` | Gentle highlight on plank `planks + 1`: fades in once (`long`), then still. Ignored at 20 | 450ms |
| `obstacle` | Enum | `none`, `deficit`, `essentials`, `debt`, `health`, `term`, `emergency`, `investing`, `lifestyle`, `unplanned` | `none` | The obstacle scene (§3.3); changes crossfade | 300ms |
| `celebrate` | Trigger | — | — | Level-up celebration after the build; peak within 150ms | 1000ms |
| `isDark` | Boolean | — | `false` | As `CharacterVM` | Instant |
| `reduceMotion` | Boolean | — | `false` | Still scene; builds and celebrate show end states | Instant |
| `character` | View Model | `CharacterVM` | — | Nested character; the artboard sets its mood from the scene (thinking at an obstacle, proud when across) | — |

### 6.3 `IdentitySceneVM` (artboard `IdentityScene`)

| Property | Type | Values / range | Default | Meaning | Max time |
|---|---|---|---|---|---|
| `identity` | Enum | `rookie`, `grinder`, `strategist`, `moneyMaster`, `highRoller` | `rookie` | Which scene (§3.4). Rive enum values are camelCase; BridgeScene maps the API's snake_case keys (`money_master` → `moneyMaster`, `high_roller` → `highRoller`, `no_quiz` → plank count 8) | Instant |
| `play` | Trigger | — | — | Entrance, then still | 1000ms |
| `isDark` | Boolean | — | `false` | | Instant |
| `reduceMotion` | Boolean | — | `false` | Final still, no entrance | Instant |

### 6.4 `LadderVM` (artboard `Ladder`)

| Property | Type | Values / range | Default | Meaning | Max time |
|---|---|---|---|---|---|
| `level` | Enum | `rookie`, `grinder`, `strategist`, `moneyMaster`, `highRoller` | `rookie` | Current step lit, character on it; a change moves him one step at a time | 450ms per step |
| `celebrate` | Trigger | — | — | A short cheer on the new step; peak within 150ms | 1000ms |
| `isDark` | Boolean | — | `false` | | Instant |
| `reduceMotion` | Boolean | — | `false` | Changes jump; celebrate shows the end pose | Instant |

Contract changes after R2 need agreement from engineering (WS7) and a new contract version in the delivery note (§10).

## 7. Light, dark and colour checks

- Every Rive artboard switches palette with `isDark`; every still is checked on both `bg` values, and dark variants are delivered only where the light version fails (A5, A10) (PRD §3.2: every illustration has a dark variant or works in both).
- **Wrap backgrounds (A6) carry live text.** Each has three safe zones (**Proposed**, for a 1080 × 1920 canvas): top 200px for progress segments and Close; a central text zone (about 120–1300px) kept low in detail and narrow in tone; bottom 360px for buttons. In the text zone the darkest and lightest pixels must both give at least 4.5:1 with the theme's text colour (`ink` #1B1640 or #FBFBFB), checked on the actual image. Stat tiles sit on solid colour (components.md §28), so they don't depend on the art.
- Theme names and colours: Classic stays in the core palette; the two paid themes are re-coloured to the PaisaRoll palette (Plan §2.4 Q4). Their names are open (§15 item 4).
- Nothing in the art may be the only carrier of meaning: the app always shows the obstacle and identity in words (components.md §20).

## 8. Reduced-motion forms

| Asset | Normal | `reduceMotion = true` or a still |
|---|---|---|
| A1 character | Moods blend, gestures play | Mood shown as a still pose; triggers show their end pose |
| A2 bridge | Plank builds, highlight fade, obstacle crossfade, celebrate | All at once; celebrate shows the proud pose |
| A3 identity scene | Entrance ≤ 1000ms | Final still |
| A4 ladder | Step-by-step move, cheer | Jump to the new step; end pose |
| A10 fallbacks | — | Already still |

The app also crossfades instead of sliding around the art (motion-haptics.md §8).

## 9. Size and performance budgets

Total art ≤ about 4MB (Plan §5.8). Per-file budgets are **Proposed — needs sign-off**; each runtime file's budget includes its nested character.

| File(s) | Budget |
|---|---|
| `bridge.riv` | ≤ 1.2MB |
| `identity.riv` (identity scenes + ladder) | ≤ 1.2MB |
| `character.riv` | ≤ 0.5MB |
| A10 bridge fallbacks (5, light; dark only if needed) | ≤ 0.2MB total |
| A5 empty states (about 8) | ≤ 0.35MB total |
| A6 Wrap backgrounds (3) | ≤ 0.45MB total |
| A7 icon + A8 splash (in the app bundle) | ≤ 0.1MB |
| **Total in the app** | **≤ 4MB** |
| A9 store art | Not in the app bundle |
| A11–A13 (if commissioned) | Must fit inside the total, by trimming elsewhere |

**Runtime targets (Proposed):** no visible dropped frames on the low-end Android test device during a level-up; every scene settles within 5s; the bridge doesn't delay Home (Home content shows first, PRD §3.4 screen load < 1s); measured at R3.

**Alternative to agree at the R0 spike:** one runtime file holding all four artboards, loaded once, instead of three files that each carry a copy of the character. Choose by measured size, load time and memory on the low-end device.

## 10. Files, naming and delivery

| Item | Rule |
|---|---|
| File names | kebab-case: `character.riv`, `bridge.riv`, `identity.riv`, `empty-spends.webp`, `empty-spends-dark.webp`, `wrap-bg-classic.webp`, `bridge-fallback-p08-light.webp`, `icon-android-foreground.png`, `splash-mark-dark.png` |
| Artboards | `Character`, `Bridge`, `IdentityScene`, `Ladder` |
| State machines | `Main` |
| Stills | WebP at 3× for the largest slot they fill, transparent background where the app supplies the colour |
| Delivery note | Each file with version, size, View Model contract version, and a list of anything third-party (none is allowed without a commercial licence named in the note) |
| Where | Delivered to a shared folder; engineering commits them to the mobile app's assets (path set by WS3) |

## 11. Handoff checklist (every delivery)

- [ ] File names, artboards and the `Main` state machine as in §10.
- [ ] View Models, property names, types, enum values and defaults exactly as §6; a `default` instance on each artboard.
- [ ] No state-machine inputs, events, text runs, embedded fonts or audio.
- [ ] Every plank count 0–20 renders; every obstacle renders; the character stands on the last plank.
- [ ] Max times in §6 respected; celebrate peaks within 150ms; everything settles within 5s.
- [ ] `isDark` and `reduceMotion` work on every artboard.
- [ ] No text, numbers, ₹ on the coin, logos, casino imagery, flashing, fear or shame imagery (§2.4).
- [ ] Sizes within §9; exported from a paid Rive plan (no Rive splash).
- [ ] Stills checked on #FBFBFB and #141218; Wrap backgrounds pass the §7 safe-zone check.
- [ ] Source files included (§14).

## 12. Review gates

| Gate | What is reviewed | Exit criteria | Reviewers |
|---|---|---|---|
| R0 Kick-off | Brief walkthrough, contract, Rive plan and workspace, schedule. **Spike:** a stub `.riv` with the four View Models and placeholder shapes, loaded in the app on the low-end Android device and an iPhone | Every property type in §6 binds on both platforms; file layout (§9 alternative) chosen; icon files confirmed (§4.2) | Owner, WS3/WS7 |
| R1 Style | 2–3 style frames (town, bridge, one identity scene) in light and dark; character turnaround and expression sheet | Matches the site's look; tone rules (§2.4) met | Owner (brand), WS7 |
| R2 Story | Storyboards or animatics for every obstacle, a level-up, each identity scene and the ladder; reduced-motion stills | Timings within §6; obstacle visuals agreed; contract frozen | Owner, WS7, accessibility (WS9) |
| R3 On device | `bridge.riv` working in the app with the real contract; size, frame rate and memory measured on the low-end Android device | Budgets (§9) met or a plan agreed; low-end fallback threshold set (motion-haptics.md §13 item 9) | WS7, WS9 |
| R4 Final | All deliverables, fallbacks, stills, icon, splash, store art | §11 checklist passes | WS7, WS9 |
| R5 Sign-off | The complete set in the app, both themes, Reduce Motion on and off | Brand (owner), engineering, accessibility and compliance (no product names, no casino imagery, coins without ₹) all sign | Owner, WS7, WS9, compliance |

Timing against the plan's gates (**Proposed**): G1 and G2 use placeholders; R3 before G3 so the accessibility audit sees real art; R5 before the Play closed-beta build (Plan §11).

## 13. What engineering does until the art arrives

Since 2026-12-23 the money level, coin and badges are no longer placeholders waiting for art: they are the A + C components of [direction-ac.md](direction-ac.md) §3 (conflict-log 104), drawn in code. The rest still stands in behind the same interfaces (Plan §5.8; D15).

| Asset | What the app uses |
|---|---|
| Bridge (A2) | `MoneyRings` (direction-ac.md §3.1), with the same props as `BridgeScene` plus `size` |
| Identity scenes (A3) | The interim picture for each identity ([interim-art.md](interim-art.md)) |
| Ladder (A4) | The five-row ladder with ring glyphs (direction-ac.md §3.5) |
| Coin glyph (A11) | `CoinGlyph`, the flat leaf coin (direction-ac.md §3.6) |
| Badges (A12) | `BadgeArt`, the icon tiles (direction-ac.md §3.7) |
| Empty states (A5) | The interim pictures, in `EmptyState`'s art slot (components.md §31) |
| Wrap backgrounds (A6) | Solid token colours |
| Icon and splash (A7, A8) | The current WS3 placeholders built from the site mark (`app.json` already points at them) |

**Contract checks** (only if the owner reopens the Rive art; there is no `.riv` file today): a development-only screen loads each `.riv`, binds every property in §6 and reports any missing name or wrong type; it runs in Maestro on Android and iOS at R3 and R4 and whenever a `.riv` changes (**Proposed**). A CI check fails the build if any art file exceeds its §9 budget (Plan §8 risks: size budget enforced in CI).

## 14. Commercial and legal (Proposed — needs sign-off)

- Work for hire, or a full assignment of copyright and all rights to PaisaRoll, worldwide, for every deliverable and its sources.
- Sources delivered: the Rive project (moved into a PaisaRoll-owned Rive workspace, or exported as an editor backup), any 3D or paint source files, and fonts or textures with their licences (none third-party without a commercial licence).
- The artist may show the work in a portfolio only after public launch and only with the owner's written OK.
- PaisaRoll pays for the paid Rive plan needed for production exports (Stack §1).

## 15. Open items

| # | Item | Owner |
|---|---|---|
| 1 | ~~One male character (site, Bridge document) or also a woman / a choice of character~~ Closed: the character was dropped (conflict-log 105) | Owner |
| 2 | ~~Can the site's 3D source files and licence be obtained, so the character matches exactly?~~ Closed: the character was dropped (conflict-log 105) | Owner / website team |
| 3 | Per-file budgets (§9) and the one-file vs three-file layout | R0 spike |
| 4 | Final names and colours of the two paid Wrap themes | Business (Plan §2.4 Q4) |
| 5 | ~~"The High Roller" scene stays neutral whatever G2 decides about the name (D11)~~ Closed: identity scenes (A3) were dropped (conflict-log 105) | Owner after G2 |
| 6 | ~~Proposed additions A11–A13 (coin glyph, badges, category icons)~~ Decided: A13 stays in the brief; the coin and badges are drawn in code (direction-ac.md §3.6–3.7; conflict-log 104–105) | Owner |
| 7 | ~~Obstacle and identity scene concepts (§3.3–3.4)~~ Closed: A2–A3 were dropped (conflict-log 105) | Owner at R2 |
| 8 | Contract terms and IP (§14) | Owner / counsel |

[cnbc]: https://www.cnbc.com/2021/03/31/robinhood-gets-rid-of-confetti-feature-amid-scrutiny-over-gamification.html
[zerodha]: https://zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps
[wcag-flash]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[prs]: https://prsindia.org/billtrack/prs-products/prs-bill-summary-1755751535
[rive-bp]: https://rive.app/docs/getting-started/best-practices
