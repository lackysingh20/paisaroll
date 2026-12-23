"""Writes the two synthetic statements lane B's PRD-gap flows need (no real statement or person;
testing.md §6). Run from apps/statement-parser, so that its test helpers and libraries import:
    uv run python ../../e2e/fixtures/make-prd-gap-statements.py <out-dir>

- paisaroll-unreadable.pdf, for prd-gap 07 (C4, PRD §6.19): a scanned statement, every page an image
  with no text layer. The parser answers 422 `unsupported_layout` (statement-parser.md "Errors"),
  which the api passes on as 422, and P-StmtUpload offers "Add your spends by hand".
- paisaroll-second-statement.pdf, for prd-gap 08 (C3, PRD §6.15 AC6): another invented salaried
  user, in the SBI layout this time, ending yesterday. Its salary (about ₹85,000) differs from J1's
  saved ₹50,000, so turning the salary on asks first with the salary-change sheet.

The parser's tests check both outcomes: tests/test_e2e_fixtures.py.
"""

import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path.cwd()))

from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user
from tests.support.statements import build, scanned

UNREADABLE = "paisaroll-unreadable.pdf"
SECOND = "paisaroll-second-statement.pdf"


def unreadable() -> bytes:
    return scanned(build(21, bank="HDFC", months=3, password=False).pdf)


def second(end: date) -> bytes:
    # A different seed from J10's statement (make-statement.py uses the default, 7).
    return render(LAYOUTS["SBI"], salaried_user(start=end - timedelta(days=182), end=end, seed=31).entries)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    # Yesterday in India: the app's today is IST.
    yesterday = datetime.now(ZoneInfo("Asia/Kolkata")).date() - timedelta(days=1)
    for name, data in ((UNREADABLE, unreadable()), (SECOND, second(yesterday))):
        (out / name).write_bytes(data)
        print(f"{out / name}: {len(data)} bytes")
