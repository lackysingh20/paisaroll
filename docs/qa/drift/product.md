# Drift: product

_Lane D, 2026-12-23. Drafted on `ws9/batch-8` 9c418ba; applied on `ws9/batch-9` 2e90beb._

Docs: [`screens.md`](../../product/screens.md), [`journeys.md`](../../product/journeys.md), [`prd-v1.md`](../../product/prd-v1.md). Code: `apps/mobile`. In the tables, "app/" means `apps/mobile/src/app/` and "features/" means `apps/mobile/src/features/`. Line numbers are those of 9c418ba, before this branch's fixes. Newest decisions applied: conflict-log 97–106 and `docs/design/direction-ac.md`. A state marked "not verified" was not read in the code; it does not mean the state is missing.

## What lane D did

| Row | Action | Where |
|---|---|---|
| 1–7, 10–18 | DOC-FIX applied to `screens.md` (routes, retired bridge → money rings, P-Licences row, counts 72 app screens / 86 total) | `docs/drift-product` (this branch) |
| 8 (route) | DOC-FIX applied: P-HowCalc route is a sheet inside P-Reveal | `docs/drift-product` (this branch) |
| 26, 27, 29 (journeys) | DOC-FIX applied to `journeys.md` | `docs/drift-product` (this branch) |
| 28–36 | DOC-FIX applied to `prd-v1.md` (row 36 also marks PQ-34's date picker as decided by conflict-log 106) | `docs/drift-product` (this branch) |
| 8 (entry points), 9, 19, 20 | OWNER-Q: not applied, even where the draft recommends a doc fix | Listed in [README.md](README.md) |
| 21–25, 37 | CODE-FIX: left to the owning workstream (WS7, WS8) | Listed in [README.md](README.md) |

No DOC-FIX row was skipped.

## 1. Drift table

| # | Doc § | Doc says | Code does (file:line evidence) | Which is right & why | Action |
|---|---|---|---|---|---|
| 1 | screens.md L5 (header) | "Routes are suggestions … They don't depend on the current `apps/mobile` files (still the Expo template)." | 72 route files under `app/` implement the screens, and `core/telemetry/screens.ts` maps each route to its P-ID (e.g. :30 `'(flows)/level-up': 'P-LevelUp'`, :66 `insights/money-type/reveal`) | Code. The app is no longer the template | DOC-FIX. In L5, change "**Routes** are suggestions for Expo Router, written as logical paths by screen name. They don't depend on the current `apps/mobile` files (still the Expo template)." to "**Routes** are the Expo Router paths in `apps/mobile/src/app` (screen-view names: `apps/mobile/src/core/telemetry/screens.ts`). Where a built path differs from the logical one, the Route cell gives the built path." |
| 2 | screens.md L64 P-Home Route | `/(tabs)/home` | `app/(tabs)/index.tsx` (path `/`, which is also the launch gate); `app/home.tsx:4-11` is only a `paisaroll://home` link that dismisses to `/` | Code (WS-3 link table, `docs/plans/status/WS-3.md` ~L816) | DOC-FIX: `` `/(tabs)/home` `` → `` `/(tabs)` index (`/`); `paisaroll://home` → `/home` dismisses to it `` |
| 3 | screens.md L29 P-Splash Route | `/` (index redirect) | No splash route. The launch gate is `app/(tabs)/index.tsx:13-26` (`useLaunchTarget` → Redirect, or `ResumeOverWelcome` for quiz/reveal) | Code | DOC-FIX: `` `/` (index redirect) `` → `` launch gate in `/(tabs)` index (`features/home/launch.ts`) `` |
| 4 | screens.md L30 P-SystemGate Route | `/system-gate` (modal, not dismissible) | No route. `SystemGateBoundary` replaces every route (`app/_layout.tsx:78-80`; `core/shell/SystemGate.tsx:2-3,56`) | Code (PRD §12.1 only needs it to block the app) | DOC-FIX: `` `/system-gate` (modal, not dismissible) `` → `none: \`SystemGateBoundary\` in the root layout stands in for every route (not dismissible)` |
| 5 | screens.md L41 P-Consent Route | `/(auth)/consent` | `app/(auth)/consents.tsx` | Code | DOC-FIX: `` `/(auth)/consent` `` → `` `/(auth)/consents` `` |
| 6 | screens.md L42 P-Name Route + components + states | Route `/(auth)/name`; "TextField (name, email, invite code)"; "Er (validation, invalid invite code)" | `app/(auth)/profile.tsx` asks only for name and email (:1-50). The invite field is on P-Consent: `app/(auth)/consents.tsx` imports `cleanReferralInput/getPendingReferral/normalizeReferralCode`. e2e `j09-referral`: "P-Consent shows the invite field open → P-Name" | Code. PRD §5.4 item 4 also puts the invite code on P-Consent | DOC-FIX in L42: Route `` `/(auth)/name` `` → `` `/(auth)/profile` ``; States `Er (validation, invalid invite code), O` → `Er (validation), O`; Components `TextField (name, email, invite code), Button` → `TextField (name, email), Button`. In P-Consent's components (L41), append `, TextField (invite code, collapsed)` |
| 7 | screens.md L48–52 P-Quiz1–5 Routes | `/quiz/1` … `/quiz/5` | A single route, `app/(flows)/quiz.tsx`. The step is internal state (`features/quiz/QuizScreen.tsx:69-74`), and the reveal reopens step 1 with `/quiz?step=1` (`features/reveal/RevealScreen.tsx:265`) | Code | DOC-FIX: L48 `` `/quiz/1` (modal stack) `` → `` `/quiz` (full-screen flow; step 1; `?step=1` opens it) ``. In L49–52, `` `/quiz/2` ``…`` `/quiz/5` `` → `` `/quiz` (step 2) ``…`` `/quiz` (step 5) `` |
| 8 | screens.md L54 P-HowCalc Route + entry points | `/reveal/how` (sheet); entries "P-Reveal · P-Plan · P-Level" | No route. `HowCalcSheet` is used only by `features/reveal/RevealScreen.tsx:49`. P-Plan and P-Level have no link to it (the only pushes in `features/bridge/PlanScreen.tsx` are :100 `/quiz`, :153 `/setup` and :161 `/plan/inputs`; `LevelScreen.tsx` pushes :98, :139, :141, :145) | Route: code. Entry points: PRD §4.6 and §4.8 do not list a P-HowCalc link, so only screens.md asks for one | Route: DOC-FIX `` `/reveal/how` (sheet) `` → `sheet inside P-Reveal (no route)`. Entry points: OWNER-Q. Recommendation: DOC-FIX entries to `P-Reveal` only, because the PRD (the behaviour spec) does not ask for a link from P-Plan or P-Level |
| 9 | screens.md L55 P-Plan entry/exit | Entries "P-Level · P-Insights header · P-You · Home money card 'See plan'"; exits "P-PlanInputs · P-HowCalc · P-Bucket" | Only P-Level opens `/plan` (`LevelScreen.tsx:141`), plus `dismissTo('/plan')` after a P-PlanInputs save (`PlanInputsScreen.tsx:190`). P-You has no plan row (`features/you/YouScreen.tsx:86-181`; it has `/level` and `/plan/inputs`). Home's money card opens P-Spends, `/entries` and `/insights/bucket/lifestyle` (`features/spends/ui/MoneyCard.tsx:78-79,174`). P-Insights opens `/plan/inputs/2` (`InsightsView.tsx:184`), not `/plan`. No P-Bucket or P-HowCalc exit | PRD §6.2 row 5 says the money card goes to P-Spends, so "money card See plan" contradicts the PRD itself. PRD §4.6 lists no P-Bucket or P-HowCalc exit | OWNER-Q. Recommendation: DOC-FIX, setting Entry points to `P-Level · after a P-PlanInputs save` and Exits to `P-PlanInputs · P-Quiz1 (no quiz) · P-Setup`. Ask whether P-You should get a "Your plan" row (that would be a CODE-FIX for WS8 `features/you/`) |
| 10 | screens.md L57 P-Level | Name "Your level (bridge detail + ladder)"; entry "Home bridge"; components "BridgeScene, Ladder, …" | `features/bridge/LevelScreen.tsx:10,79` render `MoneyRings`; Home's `LevelCard` opens it (`features/home/HomeScreen.tsx:429`) | Code: CL 104 and direction-ac.md §3.3 retired the bridge | DOC-FIX in L57: `Your level (bridge detail + ladder)` → `Your level (money rings + ladder)`; `Home bridge` → `Home level card`; `BridgeScene, Ladder,` → `MoneyRings (lg), Ladder,` |
| 11 | screens.md L58 P-LevelUp components + entries | "BridgeScene (planks animate)"; entries include "after an EF deposit" | `LevelUpScreen.tsx:14,127` use `MoneyRings`. EF deposit: see row 24 | Components: code (CL 104, direction-ac §3.4) | DOC-FIX: `BridgeScene (planks animate), Button` → `MoneyRings (lg; new arcs fill, tick), Button` |
| 12 | screens.md L64 P-Home exits/states/components | "P-Level (bridge)"; states "P (bridge chip) … no-quiz bridge"; components "BridgeScene" | `features/home/ui/LevelCard.tsx:7,51` use `MoneyRings`. No quiz means every ring is empty (`packages/ui/src/MoneyRings.tsx:82` `stage === 'no_quiz' ? 0`) | Code: CL 104, CL 106 item 1 | DOC-FIX in L64: `P-Level (bridge)` → `P-Level (level card)`; `P (bridge chip)` → `P (level card chip)`; `no-quiz bridge` → `no quiz (empty rings + "Find your money level")`; `BridgeScene` → `MoneyRings (sm)` |
| 13 | screens.md L67–68 P-NotifPrime, P-AnalyticsCard Routes | `/notifications-prime` (sheet), `/analytics-consent` (sheet) | Neither has a route. Both are sheets owned by Home: `features/home/HomeScreen.tsx:83` `AnalyticsSheet`, :87 `RemindersSheet`; `features/home/ui/AnalyticsSheet.tsx`, `ui/RemindersSheet.tsx` | Code | DOC-FIX: `` `/notifications-prime` (sheet) `` → `sheet on P-Home (\`RemindersSheet\`, no route)`; `` `/analytics-consent` (sheet) `` → `sheet on P-Home (\`AnalyticsSheet\`, no route)` |
| 14 | screens.md L93 P-GoalEdit components | "SegmentedControl (3/6/12 months) + date" | No date picker on P-GoalEdit (`docs/plans/status/WS-8.md:854`) | Code: CL 106 item 19 ("no date picker on P-GoalEdit in V1") | DOC-FIX: `SegmentedControl (3/6/12 months) + date` → `SegmentedControl (3/6/12 months; no date picker in V1, conflict-log 106)` |
| 15 | screens.md L100 P-Insights Route | `/(tabs)/spends/insights` | `app/(tabs)/spends.tsx:1-6` reads `?view=insights`; Home and P-MoneyTypeReveal push `/spends?view=insights` (`HomeScreen.tsx:529`, `MoneyTypeRevealScreen.tsx:70`) | Code | DOC-FIX: `` `/(tabs)/spends/insights` `` → `` `/(tabs)/spends?view=insights` `` |
| 16 | screens.md L107 P-MonthlyRead Route | `/monthly-read/[cycleId]` (modal) | `app/(flows)/monthly-read.tsx` takes `?cycle=&from=`; `app/(flows)/monthly-read/[cycleId].tsx` only redirects to it | Code | DOC-FIX: `` `/monthly-read/[cycleId]` (modal) `` → `` `/monthly-read?cycle=` (full-screen flow; `/monthly-read/[cycleId]` redirects, N11) `` |
| 17 | screens.md L109 P-CheckIn Route | `/check-in/[weekId]` (modal) | `app/(flows)/check-in.tsx`. `app/(flows)/check-in/[weekId].tsx:1-7` redirects to `/check-in?from=push` and ignores the id | Code | DOC-FIX: `` `/check-in/[weekId]` (modal) `` → `` `/check-in` (full-screen flow; `/check-in/[weekId]` redirects to the current check-in, N14) `` |
| 18 | screens.md §9 (no row) | No P-Licences screen; counts "71 app screens · 11 admin screens · 3 web pages = 85" | `app/you/licences.tsx` → `features/you/LicencesScreen.tsx`, opened from P-Legal (`features/you/LegalScreen.tsx:45`) | Code: CL 97 ("credited in asset-credits.md and on You → Licences") | DOC-FIX: after the P-Legal row add `` \| P-Licences \| Licences \| `/you/licences` \| — \| P-Legal \| Back \| O \| ListRow \| §10.9 \| ``. In L7 change `**71** app screens · 11 admin screens · 3 web pages = **85**` → `**72** app screens · 11 admin screens · 3 web pages = **86**` |
| 19 | screens.md §10 L143–144; PRD §12.3 L1151-1156 | P-Plus and P-PlusActive are "built, hidden" against RevenueCat | No `plus` route in `app/`. No RevenueCat or `plus_enabled` in `apps/mobile/src` (grep: only `features/motion.test.tsx` mentions Plus). RevenueCat exists only on the api (`apps/api/src/modules/billing/`) | Unclear. The plan (C5) says it is built; the app has no screens | OWNER-Q. Recommendation: DOC-FIX to "**Not built in the app**: the api's RevenueCat webhook is inert (PRD §12.3 item 4); the screens wait until Plus is scheduled". Otherwise it is a CODE-FIX for WS8 |
| 20 | PRD §3.7 item 2, §12.1 item 3, §12.9 platform acceptance; screens.md L31; journeys J1 step 1 | P-RootWarning is shown once on a rooted or jailbroken device | Not built. No root signal anywhere in `apps/mobile/src` (grep `root|jailbr|isRooted`: 0 hits). `docs/plans/status/WS-3.md:428` "P-RootWarning not built" | The doc is authoritative, but building it needs a new dependency or a contract change | OWNER-Q. Recommendation (WS-3.md:428): have the api return Play Integrity's device verdict from device registration (a contract change, Android only), and show no warning on iOS. Until then, mark the PRD acceptance item as waiting |
| 21 | PRD §4.4 row 9; §4.13 AC 11; journeys J1 "Branches" bullet 3; screens.md P-Reveal exits "P-Share" | Share on WhatsApp → P-Share (identity + milestone) | Not built. `features/reveal/RevealScreen.tsx:6` says "Share on WhatsApp waits for WS8's P-Share"; reveal strings have no share key; `features/insights/ShareScreen.tsx:21` handles only `kind === 'money-type'` | The doc is authoritative; nothing supersedes it (CL 67 defines the card's content) | CODE-FIX. WS8 owns `features/insights/ShareScreen.tsx` (identity variant); WS7 owns `features/reveal/RevealScreen.tsx` (the button). Failing test in `features/reveal/reveal.test.tsx`: "a finished reveal shows Share on WhatsApp, which opens `/share/identity`, and the card has no ₹" |
| 22 | PRD §8.9 (P-MonthlyRead → P-Share), screens.md L107 exits "P-Share" | Share from the monthly read | Not built: `features/insights/MonthlyReadScreen.tsx:8-9` "Not built: … Share (P-Share has no identity card yet)" | Doc | CODE-FIX: WS8 `features/insights/`. Test in `monthly-read.test.tsx`: "the last card offers Share, which opens P-Share with no amounts" |
| 23 | journeys J6 step 3; PRD §8.7 ("Story card on first unlock"); screens.md L105 entry "First unlock (plan §4 stage 8)" | P-MoneyTypeReveal opens in the app on the next open after unlock; N16 only if the user is not in the app | Only the N16 link reaches `/insights/money-type/reveal` (`core/telemetry/screens.ts:66`; WS-3.md:816). No code in `features/` or `core/` pushes it (grep `money-type/reveal`: no navigation). There is also no e2e flow for J6 | Doc (journeys AR8, notifications G9 in-app first) | CODE-FIX: WS8 `features/insights/` + Home prompt. Test: "after `money_type_unlocked`, the next Home open shows P-MoneyTypeReveal once, and never again" |
| 24 | PRD §7.7 AC 7; journeys J16 step 6; screens.md L58 entry "after an EF deposit" | An emergency-fund deposit that raises the level shows P-LevelUp in the app (N20 only in the background) | `features/goals/DepositScreen.tsx` never routes to `/level-up` (grep `identity|assessment|level`: 0 hits). The only `/level-up` pushes are `PlanInputsScreen.tsx:189` and `MonthlyReadScreen.tsx:150`. N20's link exists (WS-3.md:818) | Doc; no CL supersedes it | CODE-FIX: WS8 `features/goals/`. Test in `features/goals/add-money.test.tsx`: "an EF deposit whose response carries a higher identity replaces the screen with `/level-up?from=<old>`" |
| 25 | journeys J7 "Branches" bullet 3 ("Monthly read for an earlier month: P-Insights → 'Your month' list; read-only") | A list of past reads | `InsightsView.tsx:342` opens only `/monthly-read?from=insights` (the month so far). `WS-8.md:528`: "Not built: … a list of past reads". Only the N11 link passes a `cycle` | Doc | CODE-FIX: WS8 `features/insights/InsightsView.tsx`. Test: "P-Insights lists closed cycles; tapping one opens `/monthly-read?cycle=<start>` read-only" |
| 26 | journeys L18, L67, L91, L95, L107, L118 | "no-quiz bridge"; "the bridge (8 planks for The Grinder)"; "no-quiz bridge: 8 of 20 planks"; "the bridge at the real identity's plank count"; "Home's bridge card"; "Bridge card." | `LevelCard` with `MoneyRings`; no quiz = 0 arcs (`MoneyRings.tsx:82`) | Code: CL 104, CL 106 item 1, direction-ac §2 rule 3 | DOC-FIX. L18 `P-Home (no-quiz bridge)` → `P-Home (empty money rings)`. L67 `the bridge (8 planks for The Grinder, PR-BR §1)` → `the money level card (rings with 8 arcs filled for The Grinder, direction-ac.md §2)`. L91 `Sees the **no-quiz bridge**: 8 of 20 planks, obstacle` → `Sees the money level card with **every ring empty** (conflict-log 106), obstacle`. L95 `Sees the bridge at the real identity's plank count` → `Sees the money rings filled to the real identity's arc count`. L107 `Home's bridge card` → `Home's money level card`. L118 `Bridge card.` → `Money level card (direction-ac.md §3.2).` |
| 27 | journeys L25 (index J9), L204 (J9 step 5) | "On **P-Name**, the invite field is pre-filled…" | The invite field is on P-Consent (row 6 evidence; e2e `j09-referral`) | Code; PRD §5.4 item 4 | DOC-FIX. L204 `On **P-Name**, the invite field` → `On **P-Consent**, the invite field`. L25 `P-Referral, W-02, P-Name` → `P-Referral, W-02, P-Consent` |
| 28 | PRD §5.10 AC 6 (L486) | "**when** P-Name opens, **then** the invite field is expanded and shows the code" | Invite field on P-Consent (`app/(auth)/consents.tsx`) | Code; PRD §5.4 item 4 in the same document | DOC-FIX: `**when** P-Name opens` → `**when** P-Consent opens` |
| 29 | PRD §9.8 L964; journeys L198 | Code card "6 characters, **Proposed**"; "6-character code (**Proposed** length)" | `apps/mobile/src/core/auth/referral.ts:5-7` `CODE_LENGTH = 8`, `/^[2-9A-HJ-NP-Z]{8}$/` | Code: CL 79, PQ-14 Decided, ADR 0200, PRD §5.4 item 4 | DOC-FIX. L964 `The user's code (6 characters, **Proposed**)` → `The user's code (8 characters, conflict-log 79; ADR 0200)`. L198 `the user's 6-character code (**Proposed** length)` → `the user's 8-character code (conflict-log 79)` |
| 30 | PRD §3.1 R1 (L90) | "Identity names, ladder position and plank art only. Bridge never shows "12/20"." | MoneyRings has no numbers (direction-ac §2 rule 4) | Code: CL 104 | DOC-FIX: `Identity names, ladder position and plank art only. Bridge never shows "12/20".` → `Identity names, ladder position and the money rings only. The rings never show "12 of 20" or "ring 3" (direction-ac.md §2 rule 4).` |
| 31 | PRD §4.8 (L314, L318, L323, L324) | Heading "P-Level (bridge detail)"; BridgeScene plank art "no-quiz 8 …"; No-quiz state "8 planks"; "Static fallback: If Rive art isn't loaded…" | `LevelScreen.tsx:79` uses MoneyRings (react-native-svg, no Rive) | Code: CL 104, CL 105 (A1–A4 dropped), CL 106 item 1 | DOC-FIX. L314 `### 4.8 P-Level (bridge detail)` → `### 4.8 P-Level (money rings)`. L318 row → `\| MoneyRings \| Five rings of four arcs; arcs filled for the identity's stage (no quiz 0, Rookie 2, Grinder 8, Strategist 12, Money Master 16, High Roller 20); next arc outlined; obstacle in words. The API sends only the stage key; arc counts live in the renderer \| direction-ac.md §2–3; conflict-log 104, 106 \|`. L323 `8 planks;` → `Every ring empty;`. Delete L324 (Static fallback/Rive), citing CL 104 (no Rive file) |
| 32 | PRD §4.9 (L328) | "planks animate from the old to the new stage (450–1000 ms…)" | `LevelUpScreen.tsx:127` MoneyRings level-up | Code: direction-ac §3.4 | DOC-FIX: `planks animate from the old to the new stage (450–1000 ms, plan §5.5)` → `the new arcs of the money rings fill, the closed ring glows once and a tick draws in (direction-ac.md §3.4; ≤ 1000 ms)` |
| 33 | PRD §4.11 (L360), §4.14 (L384) | "All charts and BridgeScene have dark variants"; deps "BridgeScene placeholder), art (Rive bridge, D15; placeholders until delivered)" | MoneyRings ships with dark colours (direction-ac §3.1 Colours) | Code: CL 104 | DOC-FIX. L360 `BridgeScene` → `MoneyRings`. L384 `BridgeScene placeholder), art (Rive bridge, D15; placeholders until delivered)` → `MoneyRings), art per direction-ac.md (no Rive bridge, conflict-log 104/105)` |
| 34 | PRD §6.2 row 7 (L527) | "Bridge card \| Mini BridgeScene … No quiz: 8 planks + …" | `features/home/ui/LevelCard.tsx` (rings sm, name, tagline, "Next:", a "Next step" row) | Code: direction-ac §3.2, CL 106 item 1 | DOC-FIX: `\| 7 \| Bridge card \| Mini BridgeScene, identity name, obstacle line, "Next: {milestone}" → P-Level. No quiz: 8 planks + the persistent **Find your money level** card \|` → `\| 7 \| Money level card \| MoneyRings (sm), identity name, tagline, "Next: {next step}", and a "Next step" row with the obstacle → P-Level (direction-ac.md §3.2). No quiz: every ring empty + the persistent **Find your money level** card (conflict-log 106) \|` |
| 35 | PRD §14.1 item 7 (L1265) | "a new assessment updates P-Home's bridge, …" | LevelCard | Code: CL 104 | DOC-FIX: `P-Home's bridge` → `P-Home's money level card` |
| 36 | PRD §7.4 (L737) | "By when \| 3 / 6 / 12 months (default 6) or **Pick a date** (**Proposed**)" | No date picker (WS-8.md:854) | Code: CL 106 item 19 | DOC-FIX: `3 / 6 / 12 months (default 6) or **Pick a date** (**Proposed**)` → `3 / 6 / 12 months (default 6); no date picker in V1 (conflict-log 106)`. Also mark PQ-34 (L1413) "date picker" part as answered by CL 106 |
| 37 | Code comment vs code | `features/home/HomeScreen.tsx:6` "Still to come (WS-7 status): what changed, the bridge card, the contextual card slot, P-FirstSpend." | All four are built: :77/:240 `whatChanged`, :429 `LevelCard`, `model/context-card.ts`, :263 `useFirstSpend` | The code is right and the comment is stale | CODE-FIX (comment only, WS7 `features/home/HomeScreen.tsx`). No test needed: delete the line, or reword it to "Level card: direction-ac.md §3.2" |

---

## 2. Screen inventory: 71 app screens (screens.md §1–§10)

Built = route or sheet present with the doc's main behaviour. Partly = present but a listed exit, entry or element is missing. "Drift #" points to §1.

| ID | Doc route | Actual route / file | Built | Drift notes |
|---|---|---|---|---|
| P-Splash | `/` | `app/(tabs)/index.tsx` launch gate (`features/home/launch.ts`) | built | Route wording (#3). Resumes quiz/reveal (`index.tsx:13-21`) |
| P-SystemGate | `/system-gate` | `core/shell/SystemGate.tsx` via `app/_layout.tsx:78` | built | Not a route (#4). Tests `core/shell/system-gate.test.tsx` |
| P-RootWarning | `/root-warning` | — | not built | #20 |
| P-Intro | `/(onboarding)/intro` | `app/(onboarding)/intro.tsx` → `features/intro/IntroScreen.tsx` | built | Exits match (:101 `/quiz`, :106 phone skip/login) |
| P-Welcome | `/(onboarding)/welcome` | `app/(onboarding)/welcome.tsx` → `WelcomeScreen.tsx` | built | Banner variants present (`WelcomeScreen.tsx:5,27`; `welcome-banners.test.tsx`) |
| P-Phone | `/(auth)/phone` | `app/(auth)/phone.tsx` | built | Matches |
| P-OTP | `/(auth)/otp` | `app/(auth)/otp.tsx` | built | Screen capture blocked (:`usePreventScreenCapture`) |
| P-Consent | `/(auth)/consent` | `app/(auth)/consents.tsx` | built | Path name (#5); has the invite field (#6) |
| P-Name | `/(auth)/name` | `app/(auth)/profile.tsx` | built | Path name and invite field (#6). Exit is Home → P-Setup (`profile.tsx` doc comment); same outcome as the doc |
| P-Quiz1 | `/quiz/1` | `app/(flows)/quiz.tsx` (step 1) | built | One route (#7). Under-18 block `QuizScreen.tsx:149` |
| P-Quiz2 | `/quiz/2` | same, step 2 | built | #7 |
| P-Quiz3 | `/quiz/3` | same, step 3 | built | #7 |
| P-Quiz4 | `/quiz/4` | same, step 4 | built | #7 |
| P-Quiz5 | `/quiz/5` | same, step 5 | built | #7. → `/reveal?fresh=1` (`QuizScreen.tsx:140`) |
| P-Reveal | `/reveal` | `app/(flows)/reveal.tsx` → `RevealScreen.tsx` | partly | Share on WhatsApp → P-Share missing (#21). Bridge copy `crossed` already updated (`reveal/strings/en.ts:88`, CL 105) |
| P-HowCalc | `/reveal/how` | sheet `features/reveal/ui/HowCalcSheet.tsx` | built | No route; only P-Reveal opens it (#8) |
| P-Plan | `/plan` | `app/plan/index.tsx` → `features/bridge/PlanScreen.tsx` | built | Entry and exit drift (#9) |
| P-PlanInputs | `/plan/inputs` → `/[step]` | `app/plan/inputs/index.tsx`, `[step].tsx` | built | Changed sheet → `/level-up` or `/plan` (`PlanInputsScreen.tsx:189-190,224`) |
| P-Level | `/level` | `app/level.tsx` → `LevelScreen.tsx` | built | Bridge wording (#10). No-quiz state (:98) |
| P-LevelUp | `/level-up` | `app/(flows)/level-up.tsx` | partly | Rings (#11). Entry after an EF deposit missing (#24). Invite sheet on Done (`LevelUpScreen.tsx:94,165`) |
| P-Home | `/(tabs)/home` | `app/(tabs)/index.tsx` → `HomeScreen.tsx` | built | Route (#2); bridge wording (#12); stale comment (#37) |
| P-Setup | `/setup` · `/you/salary` | `app/setup.tsx`, `app/you/salary.tsx` (`SalaryEditScreen`) | built | → `/goals/new?suggested=emergency` (`SetupScreen.tsx:121`); statement link :193 |
| P-FirstSpend | overlay on Home | `HomeScreen.tsx:263-270,398-405` | built | Matches |
| P-NotifPrime | `/notifications-prime` | `features/home/ui/RemindersSheet.tsx` | built | No route (#13) |
| P-AnalyticsCard | `/analytics-consent` | `features/home/ui/AnalyticsSheet.tsx` | built | No route (#13) |
| P-Spends | `/(tabs)/spends` | `app/(tabs)/spends.tsx` → `SpendsScreen.tsx` | built | Exits match (:92-97, :127, :174, :186, :197) |
| P-AddSheet | `/add` | `app/add.tsx` + in-screen copy on Home/Spends | built | Not set up → Home (`add.tsx` :`Redirect /home`) |
| P-Entry | `/entry/new?type=` · `/entry/[id]` | `app/entry/new.tsx`, `entry/[id].tsx` | built | formSheet (`_layout.tsx`) |
| P-VoiceText | `/voice` | `app/voice.tsx` | built | `?text=` prefill (`voice.tsx`) |
| P-Balance | `/balance` | `app/balance.tsx` | built | — |
| P-EntryList | `/entries?…` | `app/entries.tsx` (cycle, category, bucket, day) | built | Bucket filter as CL 106 item 18 (`CycleBars.tsx:75-77`) |
| P-CyclePicker | `/cycles` | `app/cycles.tsx` | built | — |
| P-StmtUpload | `/statement/upload` | `app/statement/upload.tsx` | built | Entries from the add sheet, setup and suggestion (`?from=`) |
| P-StmtPattern | `/statement/[id]/pattern` | `app/statement/[id]/pattern.tsx` | built | States L/Er not verified |
| P-StmtReview | `/statement/[id]/review` | `app/statement/[id]/review.tsx` | built | Apply → `/spends` (`StmtReviewScreen.tsx:125`) |
| P-Bills | `/bills` | `app/bills/index.tsx` | built | Mark paid sheet (`BillsScreen.tsx:243-266`) |
| P-BillEdit | `/bills/new` · `/bills/[id]` | `app/bills/new.tsx` (prefill from P-EMI), `[id].tsx` | built | — |
| P-Goals | `/(tabs)/goals` | `app/(tabs)/goals.tsx` | built | — |
| P-GoalDetail | `/goals/[id]` | `app/goals/[id]/index.tsx` | built | — |
| P-GoalEdit | `/goals/new?…` · `/goals/[id]/edit` | `app/goals/new.tsx`, `[id]/edit.tsx` | built | Date picker wording (#14, #36) |
| P-Deposit | `/goals/[id]/deposit?mode=` | `app/goals/[id]/deposit.tsx` | partly | No level-up after an EF deposit (#24). Offline queue built (CL 103; `deposit-queue.test.tsx`) |
| P-Insights | `/(tabs)/spends/insights` | `app/(tabs)/spends.tsx?view=insights` → `InsightsView.tsx` | partly | Route (#15). No past-reads list (#25) |
| P-Bucket | `/insights/bucket/[bucket]` | `app/insights/bucket/[bucket].tsx` | built | Category → entries; Move → `/categories` (CL 98 Q34) |
| P-CategoryMap | `/categories` | `app/categories.tsx` | built | Entry from P-You present (`YouScreen.tsx:116`) |
| P-DayMap | `/insights/daymap` | `app/insights/daymap.tsx` | built | — |
| P-MoneyType | `/insights/money-type` (sheet) | `app/insights/money-type/index.tsx` | built | Presented as a screen, not a sheet (not in the root SHEET list, `_layout.tsx`). Minor; not raised |
| P-MoneyTypeReveal | `/insights/money-type/reveal` | `app/insights/money-type/reveal.tsx` | partly | No in-app first-unlock trigger (#23) |
| P-Grade | `/insights/grade` | `app/insights/grade.tsx` | built | — |
| P-MonthlyRead | `/monthly-read/[cycleId]` | `app/(flows)/monthly-read.tsx` (+ redirect) | partly | Route (#16). Share missing (#22). Wrap art pending (A6). `levelTeaser` copy updated (CL 105; `insights/strings/en.ts:353`) |
| P-Share | `/share/[kind]` | `app/share/[kind].tsx` → `ShareScreen.tsx` | partly | Money-type variant only (`ShareScreen.tsx:21`) (#21, #22) |
| P-CheckIn | `/check-in/[weekId]` | `app/(flows)/check-in.tsx` (+ redirect) | built | Route (#17). Freeze link :198 |
| P-Rewards | `/rewards` | `app/rewards/index.tsx` | built | Exits match (`RewardsScreen.tsx:170-307`) |
| P-CoinHistory | `/rewards/history` | `app/rewards/history.tsx` | built | — |
| P-Themes | `/rewards/themes` | `app/rewards/themes.tsx` | built | — |
| P-FreezeSheet | `/rewards/freeze` | `app/rewards/freeze.tsx` (transparentModal) | built | — |
| P-StreakSheet | `/rewards/streak` | `app/rewards/streak.tsx` | built | → freeze (`StreakSheet.tsx:42`) |
| P-BadgeSheet | `/rewards/badge/[code]` | `app/rewards/badge/[code].tsx` | built | Earned/locked (CL 106 items 2–3 not re-verified here) |
| P-Referral | `/invite` | `app/invite.tsx` → `features/you/ReferralScreen.tsx` | built | Copy code built (expo-clipboard, ADR 0801) |
| P-You | `/(tabs)/you` | `app/(tabs)/you.tsx` | built | No plan row (#9) |
| P-ProfileEdit | `/you/profile` | `app/you/profile.tsx` | built | → `/you/phone` (`ProfileEditScreen.tsx:109`) |
| P-PhoneChange | `/you/phone` | `app/you/phone.tsx` | built | O state not verified |
| P-Reminders | `/you/reminders` | `app/you/reminders.tsx` | built | — |
| P-Privacy | `/you/privacy` | `app/you/privacy/index.tsx` | built | → export/delete (`PrivacyScreen.tsx:148,235,240`) |
| P-Export | `/you/privacy/export` | `app/you/privacy/export.tsx` | built | — |
| P-Delete | `/you/privacy/delete` | `app/you/privacy/delete.tsx` | built | Unsynced warning (e2e `j13-unsynced-warning`) |
| P-Help | `/you/help` | `app/you/help/index.tsx` | built | Opens signed out (CL 99; `core/shell/help-signed-out.test.tsx`) |
| P-FAQ | `/you/help/[faqId]` | `app/you/help/[faqId].tsx` | built | — |
| P-Legal | `/you/legal` | `app/you/legal.tsx` | built | Links to the unlisted P-Licences (#18) |
| P-EMI | `/tools/emi` | `app/tools/emi.tsx` | built | → `/bills/new` (`EmiScreen.tsx:244`) |
| P-Plus | `/plus` | — | not built | #19 |
| P-PlusActive | `/plus/active` | — | not built | #19 |

Routes with no screens.md row: `app/you/licences.tsx` (#18); `app/storybook.tsx` (dev only, ADR 0310); `app/r/[code].tsx` (the app side of W-02); `app/home.tsx`, `app/(flows)/check-in/[weekId].tsx`, `app/(flows)/monthly-read/[cycleId].tsx` (link redirects, #2/#16/#17).

**Retired-bridge references in screens.md:** L57 (P-Level), L58 (P-LevelUp) and L64 (P-Home). All three are covered by #10–#12. No screen names the character, shield medallions or gold coin.

---

## 3. Journeys J1–J20

| J | Code path / e2e | Verdict | Notes |
|---|---|---|---|
| J1 | `j01-first-open`, `j01-quiz-branches`, `j01-returning-number`. Intro → `/quiz` → `/reveal` → phone (save) → otp → consents → profile → Home → `/setup` → `/goals/new?suggested=emergency` → Home (AnalyticsSheet, FirstSpend, RemindersSheet) | drift | Step 1: no P-RootWarning (#20). Step 22: bridge wording (#26). Branch "Share on WhatsApp": not built (#21). Step 15→16 goes through Home (`profile.tsx` comment); same outcome |
| J2 | `j02-skip-path`; `/phone?from=skip` (`QuizScreen.tsx:122`, `IntroScreen.tsx:106`) | drift | Steps 6 and 10: planks → empty rings (#26, CL 106 item 1) |
| J3 | `j03-provisional`, `j03-other-city` | match | Provisional chip → P-PlanInputs (`InsightsView.tsx:184` `/plan/inputs/2`). L107 wording (#26) |
| J4 | `j04-*` (8 flows) | match | No-spend chip (CL 98 Q35), delete + Undo (CL 98 Q33). L118 wording (#26) |
| J5 | `j05-checkin`, `j05-checkin-offline`, `j05-freeze` | match | Freeze from the check-in (`CheckInScreen.tsx:198`) |
| J6 | no e2e flow | drift | Step 3 in-app first unlock not built (#23) |
| J7 | `j07-salary-day`, `j07-monthly-read`, `j07-invite-once`, `j07-level-up-clock`, `j07-late-entries` | partly | Steps 7–10 match (`MonthlyReadScreen.tsx:149` → level-up; InviteSheet). Branch "earlier month list" not built (#25) |
| J8 | `j08-balance-outdated` | match | — |
| J9 | `j09-referral` (friend side) | drift | Step 5 says P-Name; the code and e2e use P-Consent (#27). Step 1 code length (#29) |
| J10 | `j10-suggestion`, `j10-statement`, `j10-statement-delete` | match | Upload → pattern → review → `/spends` |
| J11 | `j11-returning` (case C) | match | Cases B, D and E banners exist (`WelcomeScreen.tsx`); not each one verified by e2e |
| J12 | `j12-offline`, `j04-pending-coins` | match | Deposits queue offline (CL 103) |
| J13 | `j13-delete`, `j13-unsynced-warning` | match | Web W-01 not in this checkout's app scope |
| J14 | `j14-export` | match | — |
| J15 | `j15-plan-inputs`, `j15-salary-change` | match | P-You "Plan inputs" → `/plan/inputs` (`YouScreen.tsx:92`); ChangedSheet → level-up or `/plan` |
| J16 | `j16-goals`, `j16-card-add-money` | drift | Step 6: no in-app P-LevelUp after an EF deposit (#24) |
| J17 | `j17-bills` | match | Mark paid sheet with an editable amount (`BillsScreen.tsx:255`) |
| J18 | `j18-missed-day` | match | Fresh-start card (`home/model/context-card.ts`) |
| J19 | `j19-voice-text`, `j19-parser-prompt` | match | — |
| J20 | `j20-under-18`, `j20-consent-tick` | match | Step 3 (an existing account edited to under 18) not checked |

`e2e/sweeps/flow-order.mjs` checks only that every `flowsOrder` name resolves to a flow picked up by the config's globs. It encodes no journey step order, so it gives no journey drift evidence.

---

## 4. PRD v1, section by section

| PRD § | Requirement group | Status | Evidence / note |
|---|---|---|---|
| §2.1–2.4 | Scope | partly | Plus "built but off" is not built in the app (#19) |
| §3.1 | R1–R9 product rules | built (UI); wording drift | R1 text names plank art (#30). Sweeps `e2e/sweeps/no-score.mjs`, `copy-words.mjs`, `android-manifest.mjs` exist |
| §3.2 | Standard states | partly | Skeleton → content fade built (`packages/ui/src/Loaded.tsx:2`, CL 99). Per-screen states not verified exhaustively |
| §3.3 | Accessibility and motion | built (spot) | `e2e/sweeps/a11y.mjs`; Reduce Motion in LevelUp/MoneyRings |
| §3.4 | Performance targets | not verified | `e2e/sweeps/bundle-size.mjs` exists; no timing evidence read |
| §3.5–3.6 | Money format, copy i18n | built | Per-feature `strings/en.ts`; engine formatter (`StmtPatternScreen.tsx` imports `formatInr`) |
| §3.7 | Security on screens | partly | OTP capture blocked (`otp.tsx`). Root warning not built (#20). Pinning: not verified (WS-3.md:694 lists it as a follow-up) |
| §3.8 | Navigation | built | 4 native tabs (`app/(tabs)/_layout.tsx`); Insights is a segment; push deep links (`core/push/notification-taps.ts`) |
| §4.2 | P-Intro, P-Welcome | built | — |
| §4.3 | Quiz | built | Single route (#7) |
| §4.4 | P-Reveal | partly | Row 9 Share missing (#21) |
| §4.5 | P-HowCalc | built | Reveal only (#8) |
| §4.6–4.7 | P-Plan, P-PlanInputs | built | — |
| §4.8–4.9 | P-Level, P-LevelUp | built; doc stale | Bridge/plank/Rive text (#31, #32) |
| §4.10–4.12 | Rules, states, events | not verified | Engine/server-side; outside this pass |
| §4.13 | Acceptance 1–12 | partly | AC 11 (share card) can't pass while the reveal has no share (#21); AC 9 via `PlanInputsScreen.tsx:189`; AC 6 `j20-under-18`; AC 12 not verified |
| §5.2–5.5 | Phone, OTP, Consent, Name | built | Invite on P-Consent, matching §5.4 |
| §5.6 | P-AnalyticsCard | built | `AnalyticsSheet.tsx` |
| §5.7–5.8 | Sessions, edge cases | built (spot) | Welcome banners; `useLeaveWhenSignedOut` |
| §5.10 | Acceptance 1–9 | built; doc drift | AC 6 names P-Name (#28) |
| §6.2 | P-Home | built; doc stale | Row 7 bridge (#34) |
| §6.3–6.5 | Setup, FirstSpend, NotifPrime | built | — |
| §6.6–6.12 | Spends, AddSheet, Entry, Voice, Balance, EntryList, Cycles | built | — |
| §6.13–6.15 | Statements | built | e2e `j10-statement` |
| §6.16–6.17 | Bills | built | e2e `j17-bills` |
| §6.18–6.19 | Core logic, acceptance | not verified (maths) | Engine/api; the J4/J8/J12 e2e flows cover AC 2 and AC 4 paths |
| §7.2–7.5 | Goals screens | built; doc drift | Date picker (#36) |
| §7.7 | Acceptance 1–8 | partly | AC 7 in-app level-up after an EF deposit not built (#24) |
| §8.2–8.6, 8.8 | Insights, Bucket, CategoryMap, DayMap, MoneyType, Grade | built | WS-8.md:138 |
| §8.7 | P-MoneyTypeReveal | partly | No first-unlock trigger in the app (#23) |
| §8.9 | P-MonthlyRead | partly | Share missing (#22); Wrap theme art pending; past-reads list (#25) |
| §8.10 | P-Share | partly | Money-type variant only |
| §8.11 | Insight pool | not verified | `GET /insights/summary` tiles were listed as not built in WS-6.md:109; not re-checked |
| §8.12 | Acceptance 1–7 | partly | AC 5 can be checked only for the money-type card |
| §9.2–9.8 | Rewards, history, themes, streak/freeze, check-in, badges, referrals | built | Code length text (#29) |
| §9.9–9.10 | Coin rules, acceptance | not verified (server) | — |
| §10.2–10.9 | You, profile, phone, reminders, privacy, export, delete, help, legal | built | Licences screen not inventoried (#18) |
| §10.10 | Acceptance 1–6 | built (spot) | `j13-delete`, `j14-export`; AC 5/6 not verified |
| §11 | EMI calculator | built | `EmiScreen.tsx` → BillEdit prefill |
| §12.1 | Bootstrap, gate, root warning | partly | Root warning not built (#20) |
| §12.2, 12.5–12.8 | Config, push, offline, analytics, theme | built (spot) | `ConfigProvider`, `OutboxProvider`, `TelemetryProvider` in `app/_layout.tsx` |
| §12.3 | Plus (built, hidden) | not built (app) | #19 |
| §12.4 | Phase 2 hooks | not verified | Server |
| §12.9 | Store and release; platform acceptance | partly | Root-device clause fails (#20) |
| §13.2–13.11 | Admin A-01…A-11 | built, with gaps | `apps/admin/src` routes `/users`, `/users/$id`, `/privacy-requests`, `/referrals/review`, `/config`, `/content`, `/audit`, `/staff`. A-05 Retry not built (WS-10.md:332); config versions route not built (WS-10.md:359) |
| §14 | Cross-feature rules, config keys | doc stale | §14.1 item 7 bridge (#35) |

---

## 5. Counts

Screens (71): **built 61 · partly 7 · not built 3**.
- Partly: P-Reveal, P-LevelUp, P-Deposit, P-Insights, P-MoneyTypeReveal, P-MonthlyRead, P-Share.
- Not built: P-RootWarning, P-Plus, P-PlusActive.
- Unlisted built screen: P-Licences (#18).

Journeys (20): **match 14 · drift 5 · partly 1**.
- Drift: J1, J2, J6, J9, J16.
- Partly: J7.
- Match: J3, J4, J5, J8, J10–J15, J17–J20.
- J6 has no e2e flow.

PRD groups (table §4): see the per-row status. The confirmed requirement gaps are the reveal share (§4.4/4.13), the in-app level-up after an EF deposit (§7.7 AC 7), the first-unlock trigger for the money-type reveal (§8.7), the monthly read's share and past reads (§8.9), P-Share variants (§8.10), the root warning (§3.7/§12.1/§12.9) and Plus (§12.3).

Drift table, 37 rows, by action:
- **DOC-FIX: 27** (#1–7, #10–18, #26–36)
- **CODE-FIX: 6** (#21–25, #37; #37 is a stale code comment only)
- **OWNER-Q: 3** (#9, #19, #20)
- **Mixed: 1** (#8: route = DOC-FIX, entry points = OWNER-Q)
- **OK-NOTE: 0** (matches are recorded in §2–§4)
