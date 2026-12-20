"""Writes a synthetic bank statement PDF for J10 (no real statement or person; testing.md §6).

Uses the statement parser's own test generator: six months of an invented salaried user in the
HDFC layout, ending yesterday so the review screen offers today's balance (it does when the
statement ended within 7 days, J10 step 6). Run from apps/statement-parser, so that its test
helpers and libraries are importable:
    uv run python ../../e2e/fixtures/make-statement.py <out.pdf>
"""

import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path.cwd()))

from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user

out = Path(sys.argv[1])
# Yesterday in India: the app's today is IST.
end = datetime.now(ZoneInfo("Asia/Kolkata")).date() - timedelta(days=1)
start = end - timedelta(days=182)
out.write_bytes(render(LAYOUTS["HDFC"], salaried_user(start=start, end=end).entries))
print(f"{out}: {out.stat().st_size} bytes")
