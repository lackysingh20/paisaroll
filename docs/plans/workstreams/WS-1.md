# WS1: Financial engine (`@paisaroll/engine`)

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 1 | `ws1/engine` | `docs/plans/status/WS-1.md` | 0100–0199 |

## Goal

Build `@paisaroll/engine`: pure, deterministic TypeScript that turns quiz answers into a plan, an identity, the bridge state and next steps. It also powers the tracker, habits, goals, insights and the text parser.

The app runs this code offline and the API runs the same code. Every rule traces to a source section and has a test.

## Read first

1. `CLAUDE.md`, especially the product rules in §6, and `docs/plans/workstreams/README.md`.
2. Master plan:
   - §2.2–2.3: D4 category map, D5 Monthly Roll draw-down, D6 streak freeze, derived rules
   - §3
   - §6, "Engine"
3. Sources. These are the truth; when they disagree, the newest wins (master plan C2).

   | Source | What it covers |
   |---|---|
   | `docs/business/source/PaisaRoll_V1_BRD.docx` | Screens, salary anchors, allocation, Monthly Roll, paise precision, score and partial credit, recommendations, recalculation triggers, acceptance tests (§08) |
   | `docs/business/source/PaisaRoll_V1_Financial_Identity.md` | Identities and eligibility caps |
   | `docs/business/source/PaisaRoll_Bridge_Story_Logic.docx` | 20 planks, obstacle priority |
   | `docs/business/source/PaisaRoll_V1_Master_and_Tests.xlsx` | Sheets: Read me, Rules, City factors, Mumbai profiles, City salary master (405 rows), Scenario tests (16) |
   | `docs/business/source/Shugyo-BRD.pdf` | Tracker §10 (salary credit §10.7), text parsing §11.3, statement rules §11.6, insights §12.5–12.8, coins and streaks §13, EMI §9 |

4. `docs/engineering/engine-spec.md` is the orchestrator's reading of the same sources and is being written now. When it reaches `main`, merge `main` and reconcile. If the spec and your reading differ, log the difference in your status file and ask. Don't pick one silently.

## You own (exclusive)

- `packages/engine/**`
- `data/benchmarks/**`
- `data/categories/**`: the orchestrator seeded it from Shugyo §11.3 and D4. You curate it, and WS5 reads it.
- `scripts/xlsx-export/**`
- `docs/engineering/adr/0100-…` to `0199-…`

Touch nothing else. Changes to root config (`turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, root `package.json`) go through the orchestrator.

## Deliverables

Work in this order and report at each milestone.

### M1: Foundation and data

1. **Package.** `@paisaroll/engine`, ESM, extending `tsconfig.base.json`, with Vitest and fast-check.
   - It is a source-only internal package: `exports` points at `src/index.ts` (see `packages/engine/CLAUDE.md`).
   - Scripts `lint`, `typecheck` and `test`; Turborepo runs them from the root.
2. **Pure functions.** No I/O, clock or randomness. Callers pass in `today` (an Asia/Kolkata calendar date) and config. The same input always gives the same output.
3. **Money.**
   - A branded integer `Paise` type.
   - ₹ formatting with Indian grouping (₹1,00,000) and a compact form (1.2L, 2.5Cr).
   - Rounding exactly as the BRD states.
   - Amount-to-words for screen readers ("one lakh rupees").
   - Don't rely on `Intl` compact notation; Hermes on iOS lacks it.
4. **Workbook export.** `scripts/xlsx-export` reproducibly exports the workbook to `data/benchmarks/v1/*.json`: rules, city factors, Mumbai profiles, the 405-row salary master and the 16 scenario tests.
   - Each file records the source file's sha256 and a `benchmark_version`.
   - Your choice of reader library needs an ADR in your range.
5. **Benchmarks.** Lookup, linear interpolation, extrapolation and "unsupported reference" flags, as the BRD defines them.
6. **EMI calculator** (Shugyo §9).

### M2: Assessment

7. **Allocation and Roll.** Allocation and deficit, plus the Monthly Roll lifecycle with D5 attribution:
   - Lifestyle overspend draws down the Roll.
   - Essentials overspend is reported separately.
   - Anything beyond the Roll balance is recorded as excess.
   - The Roll never goes negative.
   - Emergency and investment money are never touched.
8. **Score.** N/A normalisation, the partial-credit table, and the provisional and unassessable states.
   - **Unknown is never zero.** Model every answer as `known | unknown | not_applicable`.
9. **Identity.** Apply the caps:
   - The most restrictive cap wins.
   - Income alone never decides identity.
   - Classify on the unrounded score.
10. **Next steps and bridge.**
    - Top-3 recommendations.
    - Bridge planks and the highest-priority obstacle. This includes the no-quiz state: 8 planks, obstacle "Spends money without a clear monthly plan".
    - Next milestone and its ETA.
11. **Score stays internal.** Public result types never carry the score, weights, thresholds or a numeric level. Keep internals in a separate type, so a leak shows up as a type error.

### M3: Tracker, habits, goals, insights, parser

12. **Tracker.** Balance, the salary-credit rule (Shugyo §10.7), left until salary, ₹ a day. Category → bucket roll-up (D4), honouring user remaps.
13. **Habits and coins.**
    - Streak and freeze (D6): 50 coins, hold at most 2, applied automatically, no repair.
    - Coins: earn rules, 200/day cap, 12-month FIFO expiry, balance derived from the ledger.
    - Referral eligibility predicate (master plan §2.3).
14. **Goals.** Monthly and daily saving targets; reward anti-fraud checks (Shugyo §13.4).
15. **Insights.**
    - Days of work and "vs usual".
    - Money type: 15 types plus the selection steps (§12.7).
    - Grade A–D against the user's own 3-cycle average (§12.8).
    - Day-map bands (§12.5).

    Where Shugyo thresholds assume 50·30·20, recompute them on PaisaRoll buckets (master plan §2.3) and keep them in config.
16. **Text parser.** Rules only (D7), English and Hinglish. "Aaj 240 ka lunch", "Lunch 250, auto 80" and "kal 500 petrol" each become items with amount, category and date offset. The dictionary lives in `data/categories/v1/`.

## Tests (non-negotiable)

- **Golden tests:** all 16 workbook scenarios, BRD §08 acceptance tests, the identity criteria, the bridge rules, and the D5 and D6 cases.
- **Parity:** at least 10 paisaroll.com quiz results. Read the live site's public JS and record inputs and outputs as fixtures. Include master plan §11's example:

  | | Value |
  |---|---|
  | Inputs | Age 25, Mumbai, ₹50,000 salary, ₹23,500 essentials, health insured, no dependants, ₹0 emergency fund, ₹0 investments |
  | Identity | The Grinder |
  | Plan | Essentials 23,500 / Emergency 7,500 / Lifestyle 5,000 / Roll 2,500 / Investing 11,500 |
  | Next milestone | ₹50,000 emergency fund → The Strategist, ~7 months |

- **fast-check properties:**
  - Amounts are never negative.
  - Allocations sum to salary, or a deficit is reported.
  - Caps are never exceeded.
  - The Roll never goes negative.
- **Coverage:** 100% branch coverage on allocation, score and identity.
- **Red/green:** write the failing test first. Never edit a golden value to make a test pass; ask instead.

## Known gaps (don't guess)

- **Undefined thresholds**, for example the "high debt" and "lifestyle overspending" bridge obstacles:
  1. Check paisaroll.com's JS first.
  2. If still undefined, make it config with a `PROPOSED` value and list it under Open questions.
- **Insurance adequacy:** V1 asks Yes / No / Not sure. The proposed rule, "a self-reported Yes counts as covered", is waiting on the business (open question 1).

## Done when

- M1–M3 are delivered with the tests above green. Paste the output of:

  ```bash
  pnpm turbo run lint typecheck test --filter=@paisaroll/engine
  ```
- The coverage report is attached and your status file is current.
- You've reported `STATUS: DONE`.
