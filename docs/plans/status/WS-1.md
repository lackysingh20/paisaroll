# WS-1 status: Financial engine (`@paisaroll/engine`)

_Branch `ws1/engine` · worktree `../paisaroll-ws1` · last updated 2026-12-06_

## Milestone

**M3: done.** M1 and M2 are merged into `main` (e58da0c). Every M3 deliverable is built and tested. The re-based Shugyo thresholds (R1–R13) and the smaller rules WS1-23 … WS1-36 are config labelled `PROPOSED`, waiting for business sign-off. Next: `engine-spec.md`'s "Differences to reconcile" once it is on `main`.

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

1. When `docs/engineering/engine-spec.md` is on `main`: merge and work through its "Differences to reconcile" with the orchestrator.
2. Business sign-off on R1–R13 and WS1-13 … WS1-36; change config values as decided.

## Blocked

Nothing. Waiting for `engine-spec.md` to land on `main`.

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
| WS1-33 | An expense logged for a day already marked "No spend today" | **Question.** Proposed: remove the mark and take back its 5 coins (not built) |
| WS1-34 | The lifestyle coin rule (R9) pays 50 coins to a user who logs nothing | **Question.** Proposed: also require 10 or more expenses in the cycle, the insights minimum (not built) |
| WS1-35 | Saved health early in a cycle: deposits so far vs the whole month's plan show "Low" in the first days, as in Shugyo | **Question** (product rule 5, positive language). Proposed: no Saved label until the cycle's halfway point (not built) |
| WS1-36 | Set-aside in "left until salary" when the quiz was skipped | ₹0 (nothing planned). Alternative: the custom goals' monthly targets |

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

6. **Conflict log / open questions:** rows for WS1-13 … WS1-22 are on `main` (2026-12-06). Still to add: WS1-23 … WS1-36 and the R1–R13 table (status: sign-off). WS1-33, WS1-34 and WS1-35 are real questions for the business, not just sign-off.
