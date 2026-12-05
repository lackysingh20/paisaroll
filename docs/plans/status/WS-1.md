# WS-1 status: Financial engine (`@paisaroll/engine`)

_Branch `ws1/engine` · worktree `../paisaroll-ws1` · last updated 2026-12-05_

## Milestone

**M3: in progress.** M1 and M2 done and merged into `main` (e58da0c). M3's unblocked parts are built. The 50·30·20 re-based rules and two product gaps wait for the orchestrator's go (see Blocked).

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


### M3 (in progress)

| Deliverable | Where | Evidence |
|---|---|---|
| Category → bucket roll-up with user remaps (D4, master plan §2.3); WS5's words and Hinglish seed words in the dictionary | `src/categories.ts`, `data/categories/v1/categories.json` | `test/categories.test.ts`: the data file has exactly the 10 categories and 5 buckets; no keyword is in two categories |
| Text parser, rules only (D7), English and Hinglish | `src/parser.ts` | `test/parser.test.ts`: "Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol"; grouping, ₹/Rs/k; date words carry forward; unparsed parts returned; property: never throws, amounts within ₹1–₹10,00,000 |
| Tracker: cycle (salary day 29–31 clamps), balance, 5-day salary-credit rule, outdated state, left until salary, ₹ a day (SH §10.7) | `src/tracker.ts`, `src/dates.ts` | `test/tracker.test.ts`, `test/dates.test.ts`; property: every day is in exactly one cycle |
| Streak and freeze (D6) | `src/habits/streak.ts` | `test/golden/streak.golden.test.ts`: 50 coins, at most 2, auto-used, no repair, weekly reward skips frozen days; properties |
| Coins: V1 earn table, 200-a-day habit cap, 12-month FIFO expiry, ledger-only balance, reversal (SH §13) | `src/habits/coins.ts` | `test/coins.test.ts`; property: balance = ledger sum, lots never negative, spends never overdraw |
| Referral eligibility (master plan §2.3) | `src/habits/referral.ts` | `test/goals.test.ts` golden |
| Goals: monthly and daily targets, 25/50/75/100% milestones, reward anti-fraud and 30-day reversal (SH §10.2, §13.4) | `src/goals.ts` | `test/goals.test.ts`: each §13.4 check at its edge; property: the monthly target meets the goal by its date and is the smallest whole-rupee amount that does |
| Insights: days of work, vs usual (SH §12.6) | `src/insights.ts` | `test/insights.test.ts` |

Mutation-checked: planted bugs in the salary-credit window, freeze use, expired-lot skipping and goal age are each caught.

Commands run after the last change:

```
$ uv run scripts/xlsx-export/export.py --check                  → data/benchmarks up to date
$ pnpm turbo run lint typecheck test --filter=@paisaroll/engine → 3 successful, 3 total
 Test Files  18 passed (18)
      Tests  285 passed (285)
allocation.ts / assessment/score.ts / assessment/identity.ts   branches 100 statements 100
categories, parser, tracker, dates, goals, insights, streak, referral   100
coins.ts   statements 100, branches 98.3
All files  statements 99.55, branches 99.64
```

Thresholds in `vitest.config.ts` fail the run if allocation, score or identity drop below 100%.

### Notes for downstream sessions (WS6, WS7)

- `assess(answers, opts)` returns `{ result, internal }`. Return or sync only `result`. Store `internal` (score, caps, components) server-side for audit; never send it.
- The engine returns keys and amounts, not English copy (D10: strings externalised). The live site's wording in `levelquiz.js` / `identity-engine.js` is the reference for the i18n strings.
- Identity names and lines: `IDENTITIES` (config, D11). Plank counts: `@paisaroll/engine/bridge-scene`, for the scene renderer only.
- Unlike the site, the public result has no numeric `identity.level`, no salary-band anchors and no reference essentials (thresholds).

## Next

1. After the orchestrator's go on the re-basing table (R1–R12, below): bucket plan vs actual and health, set-aside for left until salary, money type (15 types + §12.7 selection), day-map bands, goal tip, the lifestyle-within-plan coin predicate.
2. After answers on the two gaps: no-spend days (coins, badge, day map) and the report-card grade.
3. When `docs/engineering/engine-spec.md` is on `main`: merge and work through its "Differences to reconcile".

## Blocked

Waiting on the orchestrator (asked 2026-12-05):

- **Re-basing table R1–R12** (posted in the session; to be copied into Open questions once approved): Shugyo's 50·30·20 thresholds re-based on PaisaRoll buckets. Rules waiting: bucket plan per bucket, left-until-salary set-aside, bucket health, Saved health, Super Saver, Payday Splurger, Steady Planner, goal tip, the lifestyle coin rule, day-map bands, Foodie with groceries, Big-Ticket excluding rent and EMIs.
- **No-spend day:** how one is recorded. Proposed: the user taps "No spend today", which also counts as an entry for the streak.
- **Report-card grade:** the letter mapping and short history. Proposed: A=4…D=1 weighted by spend share; A ≥3.75, A− ≥3.5, B+ ≥3.25, B ≥2.75, B− ≥2.5, C+ ≥2.25, C ≥1.75, else D; fewer than 3 past cycles → average what exists and mark provisional; a category with no history isn't graded.

## Decisions recorded (owner, 2026-12-05)

1. **Gap rules follow the live site.** Where the PaisaRoll docs are silent, the engine follows paisaroll.com's `identity-engine.js` / `levelquiz.js`. Each such rule is config labelled `PROPOSED` and listed below for business sign-off.
2. **Bridge exposes a stage key only.** Public results carry `no_quiz | rookie | … | high_roller`; plank counts live in a separate table only the scene renderer imports.
3. **Site engine vendored for parity** at `packages/engine/test/parity/site/identity-engine.cjs` (sha256 `65f29c58…`, see `SOURCE.md`).
4. **xlsx reader:** Python + openpyxl via uv (ADR 0100).
5. **Levelquiz vendored too** (owner approval 2026-12-05): `test/parity/site/levelquiz.js` (sha256 `591d57ca…`), so obstacle parity runs the site's real code.
6. **City anchors use the exact formula.** The workbook's cached values were calculated in floating point, so on 20 of 405 rows (Kolkata, Jaipur, Nagpur, Surat; factor 0.7; exact halves) they are ₹1,000 lower than `ROUND(Mumbai × factor / 1000) × 1000`. Example: Mumbai ₹45,000 × 0.7 = ₹31,500 → ₹32,000, but the workbook stores ₹31,000. The engine uses the exact value, which matches the live site; the export keeps `workbook_cached_inr` on those rows.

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
| WS1-14 | A goal reward reversed after its coins were spent (SH §13.4) | The whole reward is reversed; the balance can go below zero, nothing can be spent until later earnings pay it off (`coins.ts`) |
| WS1-15 | Habit coins at the 200-a-day cap | The last grant is partial, up to the cap (`coins.ts`) |
| WS1-16 | "Per month" coin limits (no-spend 8, referral 5, goal reward 1) | Calendar month of the earn date; cycle rewards are once per cycle (`coins.ts`) |
| WS1-17 | "4 separate deposits" (SH §13.4) | Deposits on 4 different days (`goals.ts`) |
| WS1-18 | "Balance updated in the last 7 days" (SH §13.4) | At most 7 days old (`goals.ts`) |
| WS1-19 | Goal months left and rounding (SH §10.2) | A part month counts as one; monthly target rounded up to the rupee so the goal is met; daily = monthly ÷ 30 rounded to the rupee (`goals.ts`) |
| WS1-20 | "Kal" in an expense entry (Hinglish: yesterday or tomorrow) | Yesterday: entries are for money already spent (`parser.ts`) |
| WS1-21 | Hinglish seed words | khana, sabzi, doodh → Food; dawai → Health; kiraya → Rent; bijli → Bills (`data/categories/v1`) |
| WS1-22 | vs usual with fewer than 3 past cycles | Average what exists; the result says how many cycles (`insights.ts`) |

## Requests (contract-change, for the orchestrator)

Requests 1–5 (root devDependencies, `.prettierignore`, CI `export.py --check`, conflict-log rows) are done on `main` (orchestrator, 2026-12-05). The engine's `eslint.config.mjs` is now a re-export of the root config plus one ignore for the vendored site files.

6. **Conflict log / open questions:** rows for WS1-13 … WS1-22 (status: sign-off), and R1–R12 once approved.
