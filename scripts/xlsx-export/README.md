# xlsx-export

Exports `docs/business/source/PaisaRoll_V1_Master_and_Tests.xlsx` to `data/benchmarks/v1/*.json`. Owned by WS1. See ADR 0100.

The workbook is in the private `paisaroll-business` repo, at that same path. The script looks for a sibling folder named `paisaroll-business`, or the folder in `PAISAROLL_BUSINESS_REPO`. Without it, `--check` prints `skipped` and exits 0, which is what public CI does; run the check locally after any workbook change.

```bash
uv run scripts/xlsx-export/export.py          # regenerate
uv run scripts/xlsx-export/export.py --check  # CI: fail if the committed JSON is stale
```

| Output | Sheet | Contents |
|---|---|---|
| `rules.json` | Rules | The 7 allocation parameters, keyed |
| `city-factors.json` | City factors | 15 cities and salary factors |
| `mumbai-profiles.json` | Mumbai profiles | 27 profiles: input shares, plus the workbook's computed columns (rounded to 10 dp) |
| `city-salary-master.json` | City salary master | 405 anchors. `city_benchmark_inr` is the exact `ROUND(Mumbai × factor / 1000) × 1000`; `workbook_cached_inr` appears on the 20 rows where the workbook's float-rounded cache differs |
| `scenario-tests.json` | Scenario tests | 16 scenarios: inputs, expected values, and the workbook's computed columns |

Every file carries `benchmark_version` and the workbook's `sha256`. The exporter fails on header changes, missing cached values, cross-check mismatches, or unexpected row counts. A new workbook version means a new `BENCHMARK_VERSION` and a new `data/benchmarks/<version>/` folder; never overwrite a released version.
