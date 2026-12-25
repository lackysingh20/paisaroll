"""From PDF bytes to the /v1/parse result. Everything stays in memory."""

import re
from datetime import date, timedelta
from io import BytesIO

import pdfplumber

from app.banks import detect_bank
from app.categorise import Categoriser
from app.dates import DAY_NAME, parse_date
from app.detect import (
    MIN_MONTHS,
    closing_balance,
    find_bills,
    find_salary,
    months_covered,
    spending_pattern,
    trim_to_latest_months,
)
from app.errors import ParseError
from app.extract import Extraction, read_rows
from app.mask import mask_description
from app.models import Period, Row, Txn
from app.pdfio import readable_pdf

MAX_MONTHS = 6
# A printed period can be some weeks out of date. A wrong year is 6 months away from it or more.
_PERIOD_MARGIN = timedelta(days=92)

_DATE = r"\d{1,2}[\s/.-](?:\d{1,2}|[A-Za-z]{3,9})[\s/.-]\d{2,4}|\d{4}-\d{2}-\d{2}"
_PERIOD = re.compile(
    rf"(?:period|from)\D{{0,40}}?({_DATE})(?:[\s,(]+{DAY_NAME}\)?)?\s*(?:to|-|–|till)\s*:?\s*(?:{DAY_NAME},?\s*)?({_DATE})",
    re.IGNORECASE,
)

_categoriser: Categoriser | None = None


def categoriser() -> Categoriser:
    global _categoriser
    if _categoriser is None:
        _categoriser = Categoriser.from_default_dictionary()
    return _categoriser


def statement_period(text: str) -> Period | None:
    if match := _PERIOD.search(text):
        start, end = parse_date(match[1]), parse_date(match[2])
        if start and end and start <= end:
            return Period(start, end)
    return None


def _covering(period: Period, rows: list[Row]) -> Period:
    dates = [r.date for r in rows]
    return Period(min(period.start, *dates), max(period.end, *dates))


def _without_misdated(rows: list[Row], printed: Period | None, today: date) -> list[Row]:
    """One wrong year on a row would move the 6-month window and lose the rest. So where rows make the
    statement longer than its period and than 6 months, those far outside the period (or after today)
    are left out. If they are half the rows or more, it's the period that was misread."""
    period = printed or Period(min(today, *(r.date for r in rows)), today)
    if months_covered(_covering(period, rows)) <= MAX_MONTHS or months_covered(period) > MAX_MONTHS:
        return rows
    margin = _PERIOD_MARGIN if printed else timedelta(0)
    dated = [r for r in rows if period.start - margin <= r.date <= period.end + margin]
    return dated if 2 * len(dated) > len(rows) else rows


def analyse(extraction: Extraction, bank: str, today: date) -> dict:
    if not extraction.rows:
        raise ParseError("no_transactions")
    warnings = list(extraction.warnings)
    printed = statement_period(extraction.preamble)
    rows = _without_misdated(extraction.rows, printed, today)
    if len(rows) < len(extraction.rows) and "rows_skipped" not in warnings:
        warnings.append("rows_skipped")
    period = _covering(printed or Period(rows[0].date, rows[-1].date), rows)

    cat = categoriser()
    txns = []
    for r in rows:
        direction = "debit" if r.debit else "credit"
        c = cat.classify(r.description, direction)
        txns.append(Txn(r.date, r.description, r.debit or r.credit, direction, r.balance, c.category, c.kind, c.merchant, c.payee_key))

    txns, period, trimmed = trim_to_latest_months(txns, period, MAX_MONTHS)
    if trimmed:
        warnings.append("trimmed_to_6_months")
    months = months_covered(period)
    if months < MIN_MONTHS:
        raise ParseError("too_short")

    salary = find_salary(txns)
    bills = find_bills(txns)
    return {
        "bank": bank,
        "period": {"from": period.start.isoformat(), "to": period.end.isoformat()},
        "months_covered": months,
        "transactions": [
            {
                "date": t.date.isoformat(),
                "description_masked": mask_description(t.description),
                "amount_paise": t.amount_paise,
                "direction": t.direction,
                "balance_paise": t.balance_paise,
                "category": t.category,
                "kind": t.kind,
                "is_salary": t.is_salary,
                "bill_key": t.bill_key,
            }
            for t in txns
        ],
        "salary": salary,
        "bills": bills,
        "pattern": spending_pattern(txns, period),
        "closing_balance_paise": closing_balance(txns, period.end, today),
        "warnings": warnings,
    }


def parse_document(data: bytes, password: str | None, today: date) -> dict:
    """The whole parse, in memory. Runs inside the sandbox process (app/sandbox.py)."""
    clear = readable_pdf(data, password)
    try:
        with pdfplumber.open(BytesIO(clear)) as pdf:
            extraction = read_rows(pdf.pages)
    except ParseError:
        raise
    except Exception:
        raise ParseError("unreadable") from None  # pdfminer on a damaged file; never pass its message on
    return analyse(extraction, detect_bank(extraction.preamble), today)
