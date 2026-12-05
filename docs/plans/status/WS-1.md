# WS-1 status: Financial engine (`@paisaroll/engine`)

_Branch `ws1/engine` · worktree `../paisaroll-ws1` · last updated 2026-12-05_

## Milestone

**M2: Assessment — done.** M1 done. M3 (tracker, habits, goals, insights, parser) next.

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

Thresholds in `vitest.config.ts` fail the run if allocation, score or identity drop below 100%.

### Notes for downstream sessions (WS6, WS7)

- `assess(answers, opts)` returns `{ result, internal }`. Return or sync only `result`. Store `internal` (score, caps, components) server-side for audit; never send it.
- The engine returns keys and amounts, not English copy (D10: strings externalised). The live site's wording in `levelquiz.js` / `identity-engine.js` is the reference for the i18n strings.
- Identity names and lines: `IDENTITIES` (config, D11). Plank counts: `@paisaroll/engine/bridge-scene`, for the scene renderer only.
- Unlike the site, the public result has no numeric `identity.level`, no salary-band anchors and no reference essentials (thresholds).

## Next

M3: tracker (balance, salary credit SH §10.7, left until salary, ₹ a day, category → bucket roll-up with remaps), habits and coins (D6 streak freeze, earn rules, 200/day cap, 12-month FIFO expiry, ledger balance, referral predicate), goals (targets, SH §13.4 anti-fraud), insights (days of work, vs usual, 15 money types, grade A–D, day-map bands, recomputed on PaisaRoll buckets), Hinglish/English text parser with the `data/categories/v1` dictionary.

## Blocked

Nothing.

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

## Requests (contract-change, for the orchestrator)

1. **Root dev dependencies.** The committed root `package.json` has no devDependencies, so `eslint.config.mjs` can't resolve `@eslint/js`, `typescript-eslint` or `globals`, and `pnpm turbo …` has no `turbo`. Until they're added, the engine uses a package-local `packages/engine/eslint.config.mjs` that mirrors the root rules. Once they land, I'll reduce it to a re-export.
2. **`.prettierignore`:** add `packages/engine/test/parity/site/`. The vendored site engine must stay byte-identical (its sha256 is the parity reference), so it can't be reformatted. Until then `pnpm format:check` flags that one file.
3. **CI (WS4):** run `uv run scripts/xlsx-export/export.py --check` so the benchmark JSON can't drift from the workbook.
4. **Conflict log:** add a row for decision 6 (workbook cached anchors vs the formula; resolution: exact formula; status: sign-off), and rows for WS1-2 … WS1-12 (docs silent → live site's rule, or engine extension; status: sign-off).
5. **`.prettierignore` (extends request 2):** `packages/engine/test/parity/site/` now also holds `levelquiz.js` and the recorded `quiz-results.json`. One ignore line covers all three.
