# WS-1 status: Financial engine (`@paisaroll/engine`)

_Branch `ws1/engine` · worktree `../paisaroll-ws1` · last updated 2026-12-05_

## Milestone

**M1: Foundation and data — done.** M2 (assessment) next.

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

## Next

M2: allocation + deficit, Monthly Roll lifecycle with D5 attribution, score (N/A normalisation, partial credit, provisional/unassessable), identity caps, top-3 recommendations, bridge stage + obstacle, next milestone + ETA, public vs internal result types. Golden tests: 16 workbook scenarios, BRD §08, identity criteria, bridge rules, D5. Parity: ≥10 fixtures + property test against the vendored site engine. 100% branch coverage on allocation, score and identity.

## Blocked

Nothing.

## Decisions recorded (owner, 2026-12-05)

1. **Gap rules follow the live site.** Where the PaisaRoll docs are silent, the engine follows paisaroll.com's `identity-engine.js` / `levelquiz.js`. Each such rule is config labelled `PROPOSED` and listed below for business sign-off.
2. **Bridge exposes a stage key only.** Public results carry `no_quiz | rookie | … | high_roller`; plank counts live in a separate table only the scene renderer imports.
3. **Site engine vendored for parity** at `packages/engine/test/parity/site/identity-engine.cjs` (sha256 `65f29c58…`, see `SOURCE.md`).
4. **xlsx reader:** Python + openpyxl via uv (ADR 0100).
5. **City anchors use the exact formula.** The workbook's cached values were calculated in floating point, so on 20 of 405 rows (Kolkata, Jaipur, Nagpur, Surat; factor 0.7; exact halves) they are ₹1,000 lower than `ROUND(Mumbai × factor / 1000) × 1000`. Example: Mumbai ₹45,000 × 0.7 = ₹31,500 → ₹32,000, but the workbook stores ₹31,000. The engine uses the exact value, which matches the live site; the export keeps `workbook_cached_inr` on those rows.

## Open questions

For the orchestrator to move into `docs/business/open-questions.md`. All are built as config labelled `PROPOSED`.

| # | Question | Proposed (from the live site unless noted) |
|---|---|---|
| WS1-1 | Workbook anchor rounding (decision 5): the business should correct the 20 cached values in the next workbook version | Exact formula (owner-approved; needs business confirmation) |
| WS1-2 | Gap rules adopted from the site (decision 1), needing financial-professional sign-off with Q2/Q5 | Listed in full at M2 as each is implemented |

## Requests (contract-change, for the orchestrator)

1. **Root dev dependencies.** The committed root `package.json` has no devDependencies, so `eslint.config.mjs` can't resolve `@eslint/js`, `typescript-eslint` or `globals`, and `pnpm turbo …` has no `turbo`. Until they're added, the engine uses a package-local `packages/engine/eslint.config.mjs` that mirrors the root rules. Once they land, I'll reduce it to a re-export.
2. **`.prettierignore`:** add `packages/engine/test/parity/site/`. The vendored site engine must stay byte-identical (its sha256 is the parity reference), so it can't be reformatted. Until then `pnpm format:check` flags that one file.
3. **CI (WS4):** run `uv run scripts/xlsx-export/export.py --check` so the benchmark JSON can't drift from the workbook.
4. **Conflict log:** add a row for decision 5 (workbook cached anchors vs the formula; resolution: exact formula; status: sign-off).
