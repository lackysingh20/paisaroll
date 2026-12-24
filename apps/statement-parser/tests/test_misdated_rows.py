"""One wrong year on the first or last row must not move the 6-month window: that kept one row of a
whole statement with only `trimmed_to_6_months`. The rows dated outside the statement's own period are
left out, with `rows_skipped`."""

from datetime import date, timedelta

import pytest

from app.pipeline import parse_document
from tests.support import textlayer
from tests.support.statements import BANKS, build

TODAY = date(2026, 12, 6)


def parse(bank: str, position: int, year: int, no_period: bool = False) -> tuple[dict, int]:
    statement = build(11 + BANKS.index(bank), bank=bank, months=3, password=False)
    pages = textlayer.read(statement)
    cell = textlayer.rows(statement, pages)[position]["date"]
    entry = next(e for e in statement.entries if e.date.strftime(statement.layout.date_format) == cell.text)
    cell.text = entry.date.replace(year=year).strftime(statement.layout.date_format)
    if no_period:
        for c in pages[0]:
            c.text = c.text.replace("Statement period", "Printed on")
    return parse_document(textlayer.write(pages), None, TODAY), len(statement.entries)


@pytest.mark.parametrize("bank", BANKS)
@pytest.mark.parametrize("position", [0, -1])
@pytest.mark.parametrize("year", [2024, 2027])
def test_a_wrong_year_costs_that_row_and_says_so(bank, position, year):
    result, printed = parse(bank, position, year)
    assert len(result["transactions"]) == printed - 1
    assert "rows_skipped" in result["warnings"] and "trimmed_to_6_months" not in result["warnings"]


@pytest.mark.parametrize("position", [0, -1])
def test_with_no_period_printed_a_row_dated_after_today_is_left_out(position):
    result, printed = parse("HDFC", position, 2027, no_period=True)
    assert len(result["transactions"]) == printed - 1
    assert "rows_skipped" in result["warnings"]


@pytest.mark.parametrize("days", [18, 60])
def test_rows_a_little_outside_the_printed_period_all_stay(days):
    """The period line can be out of date. Only a row far from it, as a wrong year is, was misdated."""
    statement = build(3, bank="HDFC", months=6, password=False)
    last = max(e.date for e in statement.entries)
    fmt = statement.layout.date_format
    pages = textlayer.read(statement)
    line = next(c for c in pages[0] if c.text.startswith("Statement period"))
    start = last - timedelta(days=175 + days)
    line.text = f"Statement period: {start.strftime(fmt)} to {(last - timedelta(days=days)).strftime(fmt)}"
    result = parse_document(textlayer.write(pages), None, TODAY)
    assert "rows_skipped" not in result["warnings"]
    assert result["transactions"][-1]["date"] == last.isoformat()
