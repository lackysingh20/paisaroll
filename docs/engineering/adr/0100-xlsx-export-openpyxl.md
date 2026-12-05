# ADR 0100: Export the benchmark workbook with Python + openpyxl via uv

- **Status:** Accepted (owner, 2026-12-05)
- **Workstream:** WS1

**Decision:** `scripts/xlsx-export/export.py` reads `PaisaRoll_V1_Master_and_Tests.xlsx` with **openpyxl 3.1.5**, run through **uv** with PEP 723 inline, pinned dependencies (`uv run scripts/xlsx-export/export.py`).

**Why:** uv is already in the stack (statement parser), so the monorepo gains no Node dependency. openpyxl reads both Excel's cached values and the formulas, so the export can cross-check the formulas it can recompute. Rejected: exceljs (adds a Node dependency); SheetJS (current versions ship only from SheetJS's own CDN, not npm).

**Consequence:** The exporter is reproducible (no timestamps; `--check` fails on stale JSON) and records the workbook's sha256 and `benchmark_version` in every file. City anchors use the exact formula, not the workbook's float-rounded cache (owner decision 2026-12-05; 20 rows keep `workbook_cached_inr`).
