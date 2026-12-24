"""How long the largest synthetic statements take to parse, and the parse process's peak memory.

    uv run python -m tests.perf.timing [runs]

Each run goes through `parse_isolated`, as an upload does. Six months of invented entries, repeated
until the statement has the pages asked for, so the page limit (PARSER_MAX_PAGES) is the last row.
Linux only: ru_maxrss is in KB there. Not a test: it asserts nothing (docs/qa/load-and-performance.md).
"""

import resource
import statistics
import subprocess
import sys
import time
from dataclasses import replace
from datetime import date
from io import BytesIO

from pdfminer.pdfpage import PDFPage

from app.config import MAX_PAGES, PARSE_TIMEOUT_SECONDS
from app.errors import ParseError
from app.sandbox import parse_isolated
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user

TODAY = date(2026, 12, 5)
SIZES = ((38, 5), (38, 10), (38, 25), (38, MAX_PAGES), (60, MAX_PAGES))  # rows a page, pages


def statement(bank: str, rows: int, pages: int) -> tuple[bytes, int]:
    """`pages` full pages: the scenario's entries over and over in date order, balances running on."""
    once = salaried_user().entries
    wanted = rows * pages * 24 // 25  # the footer and the odd wrapped row need room
    many = sorted((once * (wanted // len(once) + 1))[:wanted], key=lambda e: e.date)
    balance, entries = 500_000_000, []
    for entry in many:
        balance += entry.credit - entry.debit
        entries.append(replace(entry, balance=balance))
    layout = replace(LAYOUTS[bank], rows_per_page=rows, wrap=60, font_size=5 if rows > 38 else 7.5)
    return render(layout, entries), wanted


def measure(bank: str, rows: int, pages: int, runs: int) -> str:
    pdf, written = statement(bank, rows, pages)
    real_pages = sum(1 for _ in PDFPage.get_pages(BytesIO(pdf)))
    times, found = [], "?"
    for _ in range(runs):
        started = time.monotonic()
        try:
            found = f"{len(parse_isolated(pdf, None, TODAY)['transactions'])} read"
        except ParseError as error:
            found = error.code
        times.append(time.monotonic() - started)
    # The largest child so far; this process parses one size only.
    peak = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024
    return (f"{bank:6} {real_pages:3} pages {written:5} rows {len(pdf) / 1024:6.0f} KB  "
            f"{statistics.median(times):5.2f} s (most {max(times):5.2f})  {peak:4.0f} MB  {found}")


if __name__ == "__main__":
    if len(sys.argv) == 5:
        bank, rows, pages, runs = sys.argv[1:]
        print(measure(bank, int(rows), int(pages), int(runs)), flush=True)
    else:
        runs = sys.argv[1] if len(sys.argv) > 1 else "3"
        print(f"time limit {PARSE_TIMEOUT_SECONDS} s, page limit {MAX_PAGES}", flush=True)
        for rows, pages in SIZES:
            # A process each, because the peak is that of the largest child ever.
            subprocess.run([sys.executable, "-m", "tests.perf.timing", "HDFC", str(rows), str(pages), runs], check=True)
