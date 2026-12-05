from datetime import date

import pytest

from app.dates import parse_date


@pytest.mark.parametrize(
    "text",
    ["05/06/2026", "05/06/26", "05-06-2026", "05-06-26", "05.06.2026", "05 Jun 2026", "05-Jun-2026",
     "05-Jun-26", "05 JUN 26", "5 June 2026", "05/Jun/2026", "2026-06-05"],
)
def test_parse_date_reads_bank_formats(text):
    assert parse_date(text) == date(2026, 6, 5)


@pytest.mark.parametrize("text", ["", "Opening Balance", "1,234.00", "32/01/2026", "UPI/123"])
def test_parse_date_rejects_non_dates(text):
    assert parse_date(text) is None
