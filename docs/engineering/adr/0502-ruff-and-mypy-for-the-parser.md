# 0502: ruff and mypy for the statement parser (dev only)

- **Status:** Proposed
- **Date:** 2026-12-26
- **Owner:** WS5

**Context.** `apps/statement-parser` has no linter or type checker: `pyproject.toml` lists only httpx, pytest and reportlab as dev dependencies, and CI runs only `uv run pytest`. The TypeScript packages all run ESLint and `tsc`.

**Decision.** Add `ruff` 0.16.9 (MIT) and `mypy` 2.5.0 (MIT) as **dev-only** dependencies of `apps/statement-parser`, configured in its `pyproject.toml`, and run both in the CI job that runs the parser's tests. Neither is in the runtime image.

```toml
[tool.ruff]
line-length = 120

[tool.ruff.lint]
select = ["E4", "E7", "E9", "F", "I", "B", "UP", "ISC"]

[tool.mypy]
files = ["app"]
ignore_missing_imports = true
```

**What they report today** (each run once with `uvx` and `uv run --with`, nothing installed in the project):

| Check | Result |
|---|---|
| ruff with the rules above | 5: an unused import (`tests/test_api.py`), one import order (`tests/test_money.py`), an unbracketed joined string (`tests/support/pdfgen.py`) and two `zip()` calls without `strict=` (`app/extract.py`, `tests/test_synthetic_statements.py`) |
| mypy on `app` | 3: two regex or row values that mypy can't see are never empty (`app/extract.py`), and a spend's category typed as possibly empty (`app/detect.py`). None is a fault a user could meet |
| mypy `--strict` on `app` | 16 |
| `ruff format` | Would rewrite 24 of 48 files |

**Consequences.** Eight small fixes, none of which changes behaviour, go in the same change as the tools. The orchestrator adds two CI steps, `uv run ruff check` and `uv run mypy`, since workflows are its files.

**Not proposed.** `ruff format`: it would rewrite half the files and hide the history. `mypy --strict`: its extra 13 reports are missing annotations, not faults. Security rules (`S`): 254 of their reports are the `assert` statements every pytest test uses.

**Turned down.** pylint and flake8 (slower, and ruff covers the rules we want); pyright (needs Node in the parser's Python-only job).
