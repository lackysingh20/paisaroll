# WS-1 status: Financial engine (`@paisaroll/engine`)

_Branch `ws1/engine-followups` · worktree `../paisaroll-ws1-followups` · last updated 2026-12-12_

## Milestone

**Follow-ups after M3 and the engine-spec reconciliation (2026-12-11): done, except the open §20 items.** M1–M3 are merged into `main`.
- Done on `ws1/engine-followups`, not pushed:
  - the two functions WS6 stands in for (`eating_out`, `entryDateStatus`)
  - every review follow-up
  - CL 70 (S-15)
  - the owner's answers to Q1–Q3 (WS1-39 … WS1-41)
  - from the engine-spec reconciliation: the U+2212 minus, `ENGINE_VERSION`, and every §17 golden vector asserted by its ID (125 new tests, all pass, no engine change)
- Still open in §20: D-2, D-3 and D-16 (see the table). The vector sweep's spec fixes (request 9) are on `main` (`22d417a`).
- The re-based thresholds R1–R13 and WS1-23 … WS1-38 are still `PROPOSED` and waiting for business sign-off.

The old branch `ws1/engine` and folder `../paisaroll-ws1` carry business files removed from history. Never use them again.

## Follow-ups after M3 (2026-12-10)

| Item | Commit | Where | Evidence |
|---|---|---|---|
| `eating_out` in Lifestyle, after `food` (contract order); swiggy, zomato and restaurant move from Food (CL 61). Eating out beats Food in one part (PROPOSED, G28) | `8f54f44` | `src/categories.ts`, `data/categories/v1/categories.json` | `test/categories.test.ts`: CAT-1 … CAT-3; `test/parser.test.ts`: P-13 … P-15. Two old tests asserted the pre-CL 61 rule (exactly 10 categories; swiggy is Food); they now assert CL 61, as spec D-17 asks |
| `entryDateStatus(entryDate, receivedOn, salaryDay)` → `current \| late_closed \| cycle_closed \| entry_date_in_future`; `LATE_ENTRY_DAYS = 7`, last accepted day salary day + 6 (PROPOSED, G26) (CL 63) | `8f54f44` | `src/tracker.ts` | T-10 … T-15, P-18; property against the cycle rule |
| "No spend today" taps count in the salary-credit look-back (CL 33, D-24): `currentBalance({ …, noSpendLoggedOn })` | `9ffdf05` | `src/tracker.ts` | T-4, T-5, T-5a |
| A salary change applies from the next salary day (SH §10.7 edge cases): `currentBalance({ …, salaryChanges })`; the credit on salary day s uses the latest change saved before s | `9ffdf05`, `79e4ade` | `src/tracker.ts` | Mid-cycle change, change on salary day, several changes, any order, change before the balance |
| Parser: day words are a `Map`, so "constructor 50" is an item, not a date word | `3211d5c` | `src/parser.ts` | constructor, toString, hasOwnProperty, valueOf |
| `weekly_checkin` (10 coins, per week ref, habit; PROPOSED habit status) | `4ef5ceb` | `src/habits/coins.ts` | Earn table test; once per ref; ref required |
| `goal_milestone`: `milestoneRewards` gives 25/50/75 only, and only for a target of ₹2,000 or more (PRD §9.9, Proposed there) | `4ef5ceb` | `src/goals.ts` | ₹1,999 / ₹2,000 edge; no grant at 100% |
| CL 70: `clearNoSpendMark` clears the mark and reverses that day's no-spend coins under CL 34; the streak day stays | `77b76dc` | `src/habits/no-spend.ts` | S-15; same day; late entry; partly and fully spent coins; no earn; no mark; no double reversal |
| D-1: U+2212 minus in `formatInr` and `formatInrCompact` | `0872c1e` | `src/money.ts` | F-2, F-3. The two old negative cases now expect U+2212 (copy-style §8) |
| `ENGINE_VERSION` = `0.2.0`, equal to `package.json` (engine-spec §1.4; WS6 asked for it) | `819e104` | `src/version.ts` | `test/version.test.ts` |
| First grade (CL 32; owner, Q1): code kept; salary days count after setup | `08516e8` | `test/grade.test.ts` | GR-1 (setup on a salary day, salary day 1 and 31) and GR-1a timelines |
| Day map (owner, Q2): the contract's `DayCell.band` keys; with no daily plan, SH's fixed ₹300 / ₹800 bands on the day's spend; `unavailable` removed | `29848fb` | `src/analytics/buckets.ts`, `src/analytics/config.ts` | DM-1; `no_spend` / `nothing_logged`; `future`; R10 bands unchanged |
| No-spend monthly limit (owner, Q3): a day frees its slot only when all its coins were taken back; a cleared day never counts for No-Spend Hero | `698c07e` | `src/habits/coins.ts` (`fullReversalFreesSlot`) | Full reversal frees; partly or fully spent doesn't; Hero after a clear |

Commands run after the last change:

```
$ uv run scripts/xlsx-export/export.py --check                       → data/benchmarks up to date
$ pnpm turbo run lint typecheck test --filter=@paisaroll/engine --force → Tasks: 3 successful, 3 total
 Test Files  24 passed (24)
      Tests  379 passed (379)
allocation.ts / assessment/score.ts / assessment/identity.ts   100 (enforced)
categories, tracker, parser, goals, no-spend, buckets, grade, version   100
coins.ts branches 98.59: the old expiringWithin branch (line 206), not new code
All files  statements 99.68, branches 99.74, functions 100, lines 99.73
$ pnpm exec prettier --check packages/engine data/categories          → clean
```

### Engine-spec §20 reconciliation

| # | Topic | Outcome |
|---|---|---|
| D-1 | Minus sign | **Done** (`0872c1e`): U+2212 |
| D-2 | Compact below ₹1 lakh | Open. copy-style §8 shows "₹25K" on axes and chips; the engine shows "₹45,000" below a lakh. Owner or design to say whether K is settled; the digits rule is open |
| D-3 | `**` vs repeated squaring in the EMI | Open (WS1 + orchestrator). **WS1 proposes adopting repeated squaring**: plain multiplication rounds the same on Hermes and V8, `**` depends on each engine's `pow`. E-1 … E-6 stay as they are |
| D-4 | Score arithmetic at band floors | Owner. Kept: bit-identical to the site (decision 3) |
| D-5 … D-8, D-10 | Change requests | Kept: the site's behaviour until the owner or business decides (CL 31) |
| D-9 | Follow-up questions apart from the top 3 | Owner or product. Kept |
| D-11, D-13 | Grade start, coin reversal | Resolved before this pass |
| D-12 | Strength key for the personal reason | Needs a contract field first (orchestrator). WS7 is waiting for it |
| D-14 | vs usual with fewer than 3 cycles | Business. Kept (WS1-22) |
| D-15, D-18 | Several numbers in one part; "&", "+", sau, hazaar | Owner or product. Kept |
| D-16 | Commas between digits | Open (WS1 + orchestrator). **WS1 proposes the spec's reading**: only valid groupings, so "Lunch 250,80 auto" gives ₹250 and ₹80, not ₹25,080 (P-12) |
| D-17 | Eating out | **Done** (`8f54f44`) |
| D-19 | Entry date window | **Done** (`8f54f44`); boundary still PROPOSED (G26) |
| D-20 | Which entries move a typed balance | Sync doc to align (orchestrator). The engine already follows the spec |
| D-22 | "and" in amount words | Copy and engine owners. Kept: no "and" |
| D-23 | `balance_below_goal` | Kept until CL 40 is signed off |
| D-24 | Salary-credit look-back | **Done** (`9ffdf05`) |

### §17 golden-vector sweep (2026-12-11)

Every §17 vector is now asserted by its ID, with the spec's inputs and expected values. Where §20 records a split, the test asserts WS1's value and names the D-item.

| File | Sections | Result |
|---|---|---|
| `test/golden/spec-vectors.tracker.test.ts` | §17.8 (D5-1 … D5-8, S-1 … S-14, S-16, S-17), §17.10 (T-1 … T-3, T-6 … T-9, T-16), §17.12 (C-1 … C-8, G-1 … G-10, RF-1 … RF-3), §17.13 (IN-1 … IN-4, MT-1 … MT-4, GR-2, GR-3), §17.14 (P-1 … P-12, P-14, P-16, P-17, CAT-2), §17.15 (E-1 … E-6, F-1, F-4 … F-6) | 90 tests, all pass; no engine change needed |
| `test/golden/spec-vectors.assessment.test.ts` | §17.2 (both rows), §17.4 (caps, base identity and bridge; PR-ID §5 lifestyle and investing), §17.5 (band edges; every §17.6 plan equals `allocate()`), §17.6 (I1 … I12), §17.7 (BR-2, BR-3, BR-5, BR-7), §17.9 (B-2 … B-11), §17.11 (M-1 … M-4) | 35 tests, all pass; no engine change needed |
| Vectors already asserted elsewhere | §17.1 (16 scenarios) and the §17.3 rows that point at them, the plan §11 example, BR-1 and the planks (`allocation.golden.test.ts`, `assessment.golden.test.ts`); B-1, B-12 (`benchmarks.test.ts`); S-15, T-4, T-5, T-5a, T-10 … T-15, P-13, P-15, P-18, CAT-1, CAT-3, GR-1, GR-1a, DM-1, F-2, F-3 | Unchanged |

WS1's value asserted (the spec's reading waits on the D-item): I11 (D-6), I12 (D-7), M-4 (D-8), G-9 (D-23), IN-4 (D-14), P-11 (D-15), P-12 (D-16), P-16 and P-17 (D-18), F-5 (D-2).

Spec issues found (request 9, **done** on `main` in `22d417a`):

- **S-9 and S-10 were used twice in §17.8:** the logged-date and no-spend rows are now S-16 and S-17, and the tests use those IDs.
- **MT-1 and MT-2:** Foodie 1.133 is Food at 34% against SH's 30%. WS1 reads Foodie at 40% (R11, PROPOSED), so Food at 34% doesn't qualify; both outcomes are the same either way. The rows could say so.
- **T-16 and §13.7 rule 5:** the spec says "the engine returns a `lateEntries: true` flag and the recomputed facts", but the engine has no monthly read: WS1's brief doesn't list it and WS6's does (item 12). The test asserts the engine's parts: `late_closed` on day 3, the recomputed attribution (Lifestyle ₹6,800, Roll used ₹1,800, closing ₹700), and the closing that becomes the current opening (₹1,500 → ₹700). The read's flag, the locked money type and the locked grade are the caller's. Who owns the read needs a decision.
- **S-11** (23:59:59 vs 00:00:00 IST) isn't engine behaviour: the engine takes `LocalDate`, and the caller turns a save time into its IST date (§12.2 rule 2).

### Notes for WS6 (follow-ups)

- **`entryDateStatus`:** WS6's shim returns `ok`; `current` and `late_closed` both mean `ok`.
- **Coins:** `earn` a `no_spend_day` dated on the tap's day; `clearNoSpendMark` finds the coins by that date. `weekly_checkin` needs a ref (the check-in week). Pay `goal_milestone` only for what `milestoneRewards` returns.
- **Taps after a CL 70 clear:** keep the cleared tap in the streak and in `noSpendLoggedOn`. Drop the day from the no-spend count, No-Spend Hero and the day map.
- **`salaryChanges`:** each change's `on` is the IST date the salary edit was saved.
- **Day map:** `dayBand(expenses, perDay, remaps, { noSpend, future })` returns the contract's `DayCell.band` directly. Pass `noSpend` only for a day whose mark still stands.

## Done (with evidence)

### M1

| Deliverable | Where | Evidence |
|---|---|---|
| Package: ESM, source-only (`exports` → `src/index.ts`), Vitest + fast-check, `lint` / `typecheck` / `test` scripts | `packages/engine/package.json` | Commands below |
| Purity enforced by types: `src/` compiles with no Node/DOM types; tests use `tsconfig.test.json` | `packages/engine/tsconfig*.json` | ADR 0101 |
| Money: branded `Paise`, basis-point rates, exact half-up integer rounding, `₹1,00,000`, compact `₹1.2L` / `₹2.5Cr` (no `Intl`), amount-to-words (Indian system) | `src/money.ts` | `test/money.test.ts` |
| Workbook export: 5 JSON files, each with source sha256 + `benchmark_version`; reproducible; formula cross-checks; `--check` mode | `scripts/xlsx-export/`, `data/benchmarks/v1/` | ADR 0100; byte-identical across runs |
| Benchmarks: city/age lookup, 405 anchors, salary band, reference essentials with linear interpolation, nearest-anchor extrapolation flag, unsupported flags | `src/benchmarks.ts` | `test/benchmarks.test.ts` |
| EMI calculator + SH §9 presets + salary-share tip | `src/emi.ts` | `test/emi.test.ts` (BRD check value ₹3,571 / ₹1,426 / ₹21,426) |
| Parity with paisaroll.com on salary references (5,000 random profiles) | `test/parity/` | `benchmarks.parity.test.ts` |

Commands run after the last change:

```
$ uv run scripts/xlsx-export/export.py --check
data/benchmarks up to date
$ pnpm --filter @paisaroll/engine run lint        # eslint .  → clean
$ pnpm --filter @paisaroll/engine run typecheck   # tsc (src) && tsc (tests) → clean
$ pnpm --filter @paisaroll/engine run test
 Test Files  4 passed (4)
      Tests  86 passed (86)
All files  | 98.26 stmts | 99.13 branch | 100 funcs | 98.54 lines
```

### M2

| Deliverable | Where | Evidence |
|---|---|---|
| Allocation + deficit (PR-BRD §03) | `src/allocation.ts` | 16 workbook scenarios golden (`test/golden/allocation.golden.test.ts`); properties: non-negative, sums to salary or deficit, caps never exceeded |
| Monthly Roll lifecycle (PR-BRD §04) and D5 attribution | `src/roll.ts` | BRD §08 Roll rows; D5 goldens (lifestyle draws Roll, essentials separate, excess beyond Roll, Roll never negative, no access to emergency/investment money); properties |
| Answers model `known \| unknown \| not_applicable` | `src/assessment/answers.ts` | `test/assessment.test.ts` |
| Score: N/A normalisation, partial credit, provisional / unassessable components (PR-BRD §06) | `src/assessment/score.ts` | Band edges at exactly 1.0 / 1.1 / 1.25 / 1.5; every branch; internal score bit-identical to the site |
| Identity caps: most restrictive wins, unrounded score, income never decides (PR-ID §3) | `src/assessment/identity.ts` | One golden per cap row; 1× / 3× / 6× edges; score exactly 80 → The Money Master |
| Top-3 next steps (PR-BRD §07) | `src/assessment/steps.ts` | Rank order, max 3, confirm steps for unknowns |
| Next milestone + ETA | `src/assessment/milestone.ts` | Master plan §11: ₹50,000 → The Strategist, 7 months |
| Bridge stage + obstacle; no-quiz state | `src/assessment/bridge.ts`, `src/bridge-scene.ts` (render-only subpath `@paisaroll/engine/bridge-scene`) | PR-Bridge table, full priority ladder, 30% debt edge, "Not sure never triggers a scene" |
| Public vs internal types | `src/assessment/types.ts` | Compile-time guard: adding `score`, `level`, `planks` etc. anywhere in the public result fails `tsc` (verified by deliberately adding one); runtime key scan over random results |
| Parity with paisaroll.com | `test/parity/` | 15 recorded fixtures (every identity, all 9 obstacles + crossing); 20,000 UI-reachable random quizzes incl. obstacle via the site's own `levelquiz.js`; 20,000 engine-level inputs (unknown salary, out-of-range age/city, Roll opening/spend). Mutation-checked: planted bugs in score and caps are caught |

Commands run after the last change:

```
$ uv run scripts/xlsx-export/export.py --check     → data/benchmarks up to date
$ pnpm --filter @paisaroll/engine run lint          → clean
$ pnpm --filter @paisaroll/engine run typecheck     → clean (src + tests)
$ pnpm --filter @paisaroll/engine run test
 Test Files  10 passed (10)
      Tests  208 passed (208)
allocation.ts            branches 100 statements 100
assessment/score.ts      branches 100 statements 100
assessment/identity.ts   branches 100 statements 100
total branches 99.75
```


### M3

| Deliverable | Where | Evidence |
|---|---|---|
| Category → bucket roll-up with user remaps (D4, master plan §2.3); WS5's words and Hinglish seed words in the dictionary | `src/categories.ts`, `data/categories/v1/categories.json` | `test/categories.test.ts`: the data file has exactly the 10 categories and 5 buckets; no keyword is in two categories |
| Text parser, rules only (D7), English and Hinglish | `src/parser.ts` | `test/parser.test.ts`: "Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol"; grouping, ₹/Rs/k; date words carry forward; unparsed parts returned; property: never throws, amounts within ₹1–₹10,00,000 |
| Tracker: cycle (salary day 29–31 clamps), balance, 5-day salary-credit rule, outdated state, left until salary, ₹ a day (SH §10.7) | `src/tracker.ts`, `src/dates.ts` | `test/tracker.test.ts`, `test/dates.test.ts`; property: every day is in exactly one cycle |
| Streak and freeze (D6) | `src/habits/streak.ts` | `test/golden/streak.golden.test.ts`: 50 coins, at most 2, auto-used, no repair, weekly reward skips frozen days; properties |
| Coins: V1 earn table, 200-a-day habit cap, 12-month FIFO expiry, ledger-only balance; a reversal takes back only the reward's unspent coins (conflict log 34) | `src/habits/coins.ts` | `test/coins.test.ts`; property (with random reversals): balance = ledger sum and never below zero, lots never negative, spends never overdraw |
| No-spend days: "No spend today" for today only, with no expense logged; 5 coins once a day, 8 a month; No-Spend Hero at 8 in a cycle (conflict log 33) | `src/habits/no-spend.ts`, `src/habits/coins.ts` | `test/no-spend.test.ts` |
| Referral eligibility (master plan §2.3) | `src/habits/referral.ts` | `test/goals.test.ts` golden |
| Goals: monthly and daily targets, 25/50/75/100% milestones, reward anti-fraud and 30-day reversal (SH §10.2, §13.4) | `src/goals.ts` | `test/goals.test.ts`: each §13.4 check at its edge; property: the monthly target meets the goal by its date and is the smallest whole-rupee amount that does |
| Insights: days of work, vs usual (SH §12.6) | `src/insights.ts` | `test/insights.test.ts` |
| Bucket plans, bucket and Saved health, money set aside, the lifestyle coin rule, day-map bands (R1–R4, R9, R10) | `src/analytics/buckets.ts` | `test/buckets.test.ts`: every band at its edge; unknown answers → unavailable, never judged on ₹0; property: set-aside never negative or above the two plan lines |
| Report card: categories against the user's own 3-cycle average, spend-weighted overall grade, "fix one thing"; "building your baseline" until 3 full cycles (SH §12.8, conflict log 32) | `src/analytics/grade.ts` | `test/grade.test.ts`: each category band at its edge, every overall band edge, mid-cycle "so far" |
| Money type: 15 types and the 7 selection steps (SH §12.7, R5–R7, R11–R13) | `src/analytics/money-type.ts` | `test/money-type.test.ts`: each type qualifies and fails, steps 1, 3, 4, 5, 6, 7 at their edges; strengths stay in `internal` |
| Goal tip (SH §12.6, R8) | `src/analytics/goal-tip.ts` | `test/goal-tip.test.ts`, including exactly 14 days sooner |
| Every re-based threshold as `PROPOSED` config | `src/analytics/config.ts` | |

Mutation-checked: planted bugs in the salary-credit window, freeze use, expired-lot skipping and goal age (first pass), and 12 in the analytics and no-spend rules (essentials and Roll bands, day-map dark edge, grade edges, same-day cut-off, Saving 90% rule, repeat rule, weekend days, small-spend edge, fixed buckets, goal-tip 14 days, No-Spend Hero count) are each caught. The last 4 of those 12 got through until edge tests were added.

Commands run after the last change:

```
$ uv run scripts/xlsx-export/export.py --check                  → data/benchmarks up to date
$ pnpm turbo run lint typecheck test --filter=@paisaroll/engine --force → Tasks: 3 successful, 3 total
 Test Files  23 passed (23)
      Tests  345 passed (345)
allocation.ts / assessment/score.ts / assessment/identity.ts   100 (enforced)
every M3 module 100, except coins.ts branches 98.36 (line 190)
All files  statements 99.67, branches 99.73, functions 100, lines 99.71
$ pnpm exec prettier --check packages/engine data/categories      → clean
$ shasum -a 256 test/parity/site/{identity-engine.cjs,levelquiz.js} → 65f29c58…, 591d57ca… (unchanged)
```

Thresholds in `vitest.config.ts` fail the run if allocation, score or identity drop below 100%. The two 20,000-run parity property tests now have a 60-second timeout: under Turbo they could pass Vitest's 5-second default (runs and assertions unchanged).

### Notes for downstream sessions (WS6, WS7)

- `assess(answers, opts)` returns `{ result, internal }`. Return or sync only `result`. Store `internal` (score, caps, components) server-side for audit; never send it.
- The engine returns keys and amounts, not English copy (D10: strings externalised). The live site's wording in `levelquiz.js` / `identity-engine.js` is the reference for the i18n strings.
- Identity names and lines: `IDENTITIES` (config, D11). Plank counts: `@paisaroll/engine/bridge-scene`, for the scene renderer only.
- Unlike the site, the public result has no numeric `identity.level`, no salary-band anchors and no reference essentials (thresholds).
- `moneyType(input)` also returns `{ result, internal }`: send only `result`. Its `proof` holds the facts for the proof line (amounts in paise, shares in basis points, counts); the copy is the app's.
- The app supplies, per expense, the local hour it was spent (`hour`, for Night Owl) and a `subscription` flag (Auto-Pay Fan). The report card and Comeback Kid take the user's earlier **full** cycles, oldest first.
- `bucketHealth`, `dayBand` and the report card return `unavailable` / `building_baseline` states: show those, never a guess.

## Next

1. D-3 and D-16, if the orchestrator agrees with WS1's proposals.
2. Business sign-off on R1–R13 and WS1-13 … WS1-38; change config values as decided.

## Blocked

Nothing.

## Decisions recorded (owner, 2026-12-05)

1. **Gap rules follow the live site.** Where the PaisaRoll docs are silent, the engine follows paisaroll.com's `identity-engine.js` / `levelquiz.js`. Each such rule is config labelled `PROPOSED` and listed below for business sign-off.
2. **Bridge exposes a stage key only.** Public results carry `no_quiz | rookie | … | high_roller`; plank counts live in a separate table only the scene renderer imports.
3. **Site engine vendored for parity** at `packages/engine/test/parity/site/identity-engine.cjs` (sha256 `65f29c58…`, see `SOURCE.md`).
4. **xlsx reader:** Python + openpyxl via uv (ADR 0100).
5. **Levelquiz vendored too** (owner approval 2026-12-05): `test/parity/site/levelquiz.js` (sha256 `591d57ca…`), so obstacle parity runs the site's real code.
6. **City anchors use the exact formula.** The workbook's cached values were calculated in floating point, so on 20 of 405 rows (Kolkata, Jaipur, Nagpur, Surat; factor 0.7; exact halves) they are ₹1,000 lower than `ROUND(Mumbai × factor / 1000) × 1000`. Example: Mumbai ₹45,000 × 0.7 = ₹31,500 → ₹32,000, but the workbook stores ₹31,000. The engine uses the exact value, which matches the live site; the export keeps `workbook_cached_inr` on those rows.

## Decisions recorded (orchestrator and owner, 2026-12-06)

7. **Go on R1–R12** (orchestrator): build as `PROPOSED` config; master plan §2.3 approved the principle. R13 was added while building (see below) and needs the same sign-off.
8. **No-spend day** (owner, conflict log 33): the user taps "No spend today"; it is that day's streak entry and earns 5 coins (8 a month); 8 in a cycle earns No-Spend Hero; a day with nothing logged earns nothing.
9. **First grade** (owner, conflict log 32): on the 4th salary day, against a full 3-cycle average; before that, "building your baseline". Letter bands are `PROPOSED`.
10. **Goal-reward reversal** (owner, conflict log 34): only the coins still unspent; the balance never goes below zero.

## Decisions recorded (owner, 2026-12-10)

11. **A spend on a "No spend today" day** (owner, conflict log 70; WS1-33): the mark is cleared and that day's no-spend coins are reversed under CL 34. The streak day stays counted. Built: `clearNoSpendMark` (`77b76dc`).
12. **First grade** (owner, WS1-39): keep the code. Salary days are counted after tracker setup, never from the setup day, so the first grade comes on the 4th salary day, or the 5th after a mid-cycle join.
13. **Day-map keys** (owner, WS1-40): exactly the contract's `DayCell.band` keys. No `unavailable`: with no daily plan, SH's fixed ₹300 / ₹800 bands. No contract change.
14. **No-spend monthly limit** (owner, WS1-41): it counts days whose coins stand. A day cleared under CL 70 frees its slot only when all its coins were taken back. A cleared day never counts for No-Spend Hero.

## Open questions

For the orchestrator to move into `docs/business/open-questions.md`. All are built as config labelled `PROPOSED`.

| # | Question | Proposed (from the live site unless noted) |
|---|---|---|
| WS1-1 | Workbook anchor rounding (decision 6): the business should correct the 20 cached values in the next workbook version | Exact formula (owner-approved; needs business confirmation) |
| WS1-2 | Investment score target: the docs say "applicable reference target" without defining it | The plan's investment capacity; only salary-funded investing counts (`score.ts`) |
| WS1-3 | "Not sure" answers in scoring | 0 points with the weight kept; result provisional (`score.ts`) |
| WS1-4 | Caps beyond PR-ID's table | Applicable family health missing → at most The Money Master; any unknown expense, premium or investment → at most The Money Master ("unconfirmed") (`identity.ts`) |
| WS1-5 | Own health cover answered "N/A" | Read as unknown: own cover always applies (`assess.ts`) |
| WS1-6 | "High debt burden" bridge obstacle (Q2) | EMIs above 30% of salary; exactly 30% is not high debt (`config.ts` `bridge.debtShareBps`) |
| WS1-7 | "Lifestyle overspending" bridge obstacle (Q2) | Lifestyle above the plan's lifestyle amount (`bridge.ts`) |
| WS1-8 | Obstacle when no gap is confirmed (e.g. only "Not sure" answers) | `unplanned`: the no-quiz story, "Spends money without a clear monthly plan" |
| WS1-9 | Lifestyle score "1 = repeated excess": at quiz time there's no history | 1 point for any lifestyle excess beyond the Roll (the site's single-snapshot reading). Revisit with tracker history in M3 |
| WS1-10 | Unknown expenses or premium (the app's D1 "Not sure"; the site's UI can't produce this) | Left out of M; plan provisional and flagged; cash flow 0 of 25 points, weight kept; "unconfirmed" cap. The site's unreachable code path would award points (engine extension) |
| WS1-11 | Unknown salary on the bridge | Plan-based obstacles (deficit, debt, emergency, investing, lifestyle) don't fire without a salary; obstacle `unplanned` (engine extension) |
| WS1-12 | "Provisional" for an unsupported city | Provisional, as the site engine says. Note: the site's UI hides this flag for "Other city", so the app will show "provisional" where the site doesn't |
| WS1-13 | Which entries move a balance the user typed in (SH §10.7 says "since that time") | Entries dated after the balance date, or the same day and logged after it was set. A backdated "kal 500 petrol" is already in the bank balance (`tracker.ts`) |
| WS1-14 | A goal reward reversed after its coins were spent (SH §13.4) | **Decided by the owner, 2026-12-06** (conflict log 34): only the reward's unspent coins are taken back; the balance never goes below zero (`coins.ts`) |
| WS1-15 | Habit coins at the 200-a-day cap | The last grant is partial, up to the cap (`coins.ts`) |
| WS1-16 | "Per month" coin limits (no-spend 8, referral 5, goal reward 1) | Calendar month of the earn date; cycle rewards are once per cycle (`coins.ts`) |
| WS1-17 | "4 separate deposits" (SH §13.4) | Deposits on 4 different days (`goals.ts`) |
| WS1-18 | "Balance updated in the last 7 days" (SH §13.4) | At most 7 days old (`goals.ts`) |
| WS1-19 | Goal months left and rounding (SH §10.2) | A part month counts as one; monthly target rounded up to the rupee so the goal is met; daily = monthly ÷ 30 rounded to the rupee (`goals.ts`) |
| WS1-20 | "Kal" in an expense entry (Hinglish: yesterday or tomorrow) | Yesterday: entries are for money already spent (`parser.ts`) |
| WS1-21 | Hinglish seed words | khana, sabzi, doodh → Food; dawai → Health; kiraya → Rent; bijli → Bills (`data/categories/v1`) |
| WS1-22 | vs usual with fewer than 3 past cycles | Average what exists; the result says how many cycles (`insights.ts`) |
| WS1-23 | Mid-cycle ("so far") report card and Comeback Kid | Compare with earlier cycles up to the same day of the cycle, so rent paid on day 1 compares with rent paid on day 1 (`analytics/cycle.ts`) |
| WS1-24 | Money-type strength when the denominator is zero (nothing spent in the last 7 days) | Every strength stops at 5 (`MONEY_TYPE_CONFIG.strengthCap`) |
| WS1-25 | Night Owl: "after 10 pm" | Spends from 22:00 to 23:59 by the local hour the app supplies; 00:00–04:00 doesn't count; needs at least 10 expenses with a known time |
| WS1-26 | Payday Splurger and Early Spender when tracking began after the cycle's first day | Neither qualifies: there's no data for the first days |
| WS1-27 | Weekend Spender with no weekday spend | Doesn't qualify (no ratio to show) |
| WS1-28 | On-Track Saver: "a goal deposit every week" | Full 7-day weeks from the cycle start (or tracking start), each with a deposit; strength 1 |
| WS1-29 | Goal tip details (SH §12.6) | Typical = median spend in that category this cycle; cut = 2 × typical × 52 ÷ 12 a month, rounded down to the rupee, at most what the category cost this cycle; days to the goal = left × 30 ÷ monthly saving, rounded up |
| WS1-30 | Report card details (SH §12.8) | A category with no usual spend isn't graded; no spend at all → overall A; "fix one thing" is empty when every category is A; ties go to the larger spend |
| WS1-31 | Money-type ties at equal strength in the same group | Table order (Super Saver before On-Track Saver, …) |
| WS1-32 | Auto-Pay Fan | Subscriptions are flagged by the app. Strength is count ÷ 4 as written, so a type that qualifies only on the 8% rule is weak |
| WS1-33 | An expense logged for a day already marked "No spend today" | **Decided by the owner, 2026-12-10** (conflict log 70): the mark clears, the coins are reversed under CL 34, the streak day stays (`clearNoSpendMark`) |
| WS1-34 | The lifestyle coin rule (R9) pays 50 coins to a user who logs nothing | **Question.** Proposed: also require 10 or more expenses in the cycle, the insights minimum (not built) |
| WS1-35 | Saved health early in a cycle: deposits so far vs the whole month's plan show "Low" in the first days, as in Shugyo | **Question** (product rule 5, positive language). Proposed: no Saved label until the cycle's halfway point (not built) |
| WS1-36 | Set-aside in "left until salary" when the quiz was skipped | ₹0 (nothing planned). Alternative: the custom goals' monthly targets |
| WS1-37 | Does a "No spend today" tap after the balance was set stop the balance going outdated at 8 days (SH §10.6: "you haven't logged expenses for 8 days")? | **Question.** Not built: only expenses and income count there today. The tap does count for the salary credit (CL 33) |
| WS1-38 | Foodie (R11) now that Eating out is its own category (CL 61) | **Question.** The engine still reads Food only, at 40%. Alternative: Eating out at SH's 30%, which matches SH's "food orders" |
| WS1-39 | How salary days are counted for the first grade (CL 32) | **Decided by the owner, 2026-12-10** (decision 12) |
| WS1-40 | Day-map keys | **Decided by the owner, 2026-12-10** (decision 13) |
| WS1-41 | Does a no-spend day whose coins were reversed (CL 70) still count towards the 8 a month? | **Decided by the owner, 2026-12-10** (decision 14): only when all its coins were taken back is the slot freed |

### Re-basing table R1–R13 (for business sign-off)

Shugyo's thresholds assumed a 50·30·20 split; master plan §2.3 re-bases them on PaisaRoll's buckets. The orchestrator gave the go on R1–R12 on 2026-12-06; R13 was added while building. All are `PROPOSED` in `src/analytics/config.ts`.

| # | Shugyo rule (SH-BRD) | PaisaRoll rule | Why |
|---|---|---|---|
| R1 | Budget left = 80% of salary − spent (§10.7) | Plan minus actual for each of the 5 buckets. Home & Bills = home and bills + insurance premium; Daily needs, Family, Loans & EMIs as answered; Lifestyle = the plan's Lifestyle line. An unknown answer leaves that bucket without a plan | The 80% was "everything except saving"; PaisaRoll's spending lines are essentials and lifestyle |
| R2 | Left until salary = balance − bills due − goal money not yet deposited (§10.7) | Money set aside = the plan's Emergency and Investing amounts not yet deposited this cycle; custom-goal deposits count against Investing; the Roll stays in "left until salary" | Shugyo's set-aside was the 20% saving; ₹ a day must not include money meant for investing |
| R3 | Needs and Wants: within the ideal Healthy, up to 10% over Okay, more Low (§12.1) | Each essentials bucket against its own plan, same bands. Lifestyle: within plan Healthy; over but covered by the Roll Okay; beyond the Roll Low | D5, and the BRD's lifestyle score (5 within, 3 via the Roll, 1 excess) |
| R4 | Saved: 20%+ Healthy, 15–19% Okay, under 15% Low (§12.1) | Goal deposits against planned saving (R2): 100%+ Healthy, 75%+ Okay, less Low; no label when nothing is planned | 15 ÷ 20 = 75%; unknown is not zero |
| R5 | Super Saver: saved 20%+ of salary; strength saved% ÷ 20% (§12.7) | Deposits at least the planned saving; strength deposits ÷ planned | The same idea against the user's own plan |
| R6 | Payday Splurger: 40%+ of Wants spend in the first 5 days (§12.7) | 40%+ of Lifestyle-bucket spend in the first 5 days | Wants corresponds to Lifestyle |
| R7 | Steady Planner: all 3 buckets Healthy (§12.7) | Every bucket with a plan Healthy, and Saved Healthy (or nothing planned) | |
| R8 | Goal tip: the top Wants category (§12.6) | The top Lifestyle-bucket category; the rest unchanged (WS1-29) | |
| R9 | Coins: Wants within 30% at cycle end (§13.3) | Lifestyle within plan at cycle end, without the Roll; never on an unknown plan (see WS1-34) | Master plan §2.3 |
| R10 | Day map: under ₹300 light, ₹300–799 gold, ₹800+ dark (§12.5) | The day's Daily needs + Lifestyle spend against the daily plan ((Daily needs + Lifestyle plan) ÷ days in the cycle): under 1× light, to 2.5× gold, 2.5×+ dark. Grey only with no spend; a rent-only day is light | ₹300 ≈ Wants a day on Shugyo's ₹32,000 example and ₹800 ≈ 2.5× that; fixed rupee bands would be dark every day for a ₹1 lakh earner |
| R11 | Foodie: Food 30%+ of spend (§12.7) | Food 40%+ of spend. Alternative: keep 30% and count only food-ordering words, which needs a sub-tag in the dictionary | PaisaRoll's Food includes groceries ("kirana", "vegetables") |
| R12 | Big-Ticket: one expense 25%+ of cycle spend (§12.7) | One expense 25%+ of variable spend (R13): Home & Bills and Loans & EMIs left out of both the expense and the total | Otherwise rent qualifies every month |
| R13 *(new)* | Weekend Spender, Early Spender and Big-Ticket look at all spend (§12.7) | They look at variable spend: Home & Bills and Loans & EMIs left out | Rent and EMIs paid in the first days would make nearly everyone an Early Spender, and a weekend rent day a Weekend Spender |

Unchanged from SH-BRD (they don't depend on 50·30·20): days of work, vs usual, Comeback Kid 15%, Weekend Spender 1.5×, Night Owl 30% after 10 pm, Early Spender 40%, Shopaholic 25%, Traveller 20%, Auto-Pay Fan 4 or 8%, Little-by-Little 40 under ₹200, grade bands +5/+15/+30%, insights at 10+ expenses, money type at 10+ expenses and 15+ days, the selection steps, the goal reward's ₹2,000 minimum.

## Requests (contract-change, for the orchestrator)

Requests 1–5 (root devDependencies, `.prettierignore`, CI `export.py --check`, conflict-log rows) are done on `main` (orchestrator, 2026-12-05). The engine's `eslint.config.mjs` is now a re-export of the root config plus one ignore for the vendored site files.

6. **Conflict log / open questions:** rows for WS1-13 … WS1-22 are on `main` (2026-12-06). Still to add: WS1-23 … WS1-41 and the R1–R13 table (status: sign-off). WS1-34, WS1-35, WS1-37 and WS1-38 are real questions for the business, not just sign-off. WS1-33 and WS1-39 … WS1-41 are decided by the owner.
7. Withdrawn: the owner chose the fixed bands over an `unavailable` key, so no contract change.
8. **Engine-spec §2.3 and §13.4 (doc):** `dayBand`'s keys and its `{ noSpend, future }` argument; the fixed bands use all of the day's spend, while R10 uses Daily needs + Lifestyle. Also add `entryDateStatus`'s constant `LATE_ENTRY_DAYS`, `currentBalance`'s `salaryChanges` and `noSpendLoggedOn`, `milestoneRewards`, `clearNoSpendMark` and `ENGINE_VERSION`. `reverse` returns `{ coins, entry | null }`, not a bare entry.
9. **Done** (`22d417a`, orchestrator): engine-spec §17.8's second S-9 and S-10 rows are S-16 and S-17; S-11 says the caller turns the save time into an IST date; MT-1 and MT-2 note the same result under R11's proposed 40% (WS1-38 stays open); §13.7 rule 5 and T-16 give the monthly read and `lateEntries` to the api (WS6), and the engine returns the recomputed facts.

## Batch 3, lane E (2026-12-20, branch `ws5/parser-contract-and-dictionary`)

Requests 6 and 8 above are **done** on this branch, waiting for the orchestrator's merge.

- **Request 6** (`6d24163`): conflict log 81 (WS1-13 … WS1-41) and 82 (R1–R13), both `Sign-off (Q9)`. `open-questions.md` Q9 now also lists WS1-33 and WS1-39 … 41 as owner decisions (CL 70, 73–75), with a state line. WS1-34, 35, 37 and 38 are now owner questions Q29 … Q32 in the main table. The WS1-23 … 38 rows and the R table were already there (moved 2026-12-14).
- **Request 8** (`bb43413`): engine-spec §2.3 gains `dayBand` (keys and `{ noSpend, future }`), `LATE_ENTRY_DAYS`, `BalanceInput.salaryChanges` and `noSpendLoggedOn`, `milestoneRewards`, `clearNoSpendMark` and `ENGINE_VERSION`. `reverse` returns `{ coins, entry | null }`. §13.4 says the fixed bands read all of the day's spend and R10 reads Daily needs + Lifestyle; §11.7 names the constant.
- **WS5's dictionary words** (`c976add`): they were already in `categories.json` (`2ce0cdb`). A new test in `test/parser.test.ts` checks that typed entry finds each word's category. No engine code changed.
