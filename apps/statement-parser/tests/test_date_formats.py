"""Every date format the support matrix lists (docs/engineering/statement-parser.md), read end to end
in every bank's layout, with and without day names, on statements that run from one year into the
next."""

from dataclasses import replace
from datetime import date, timedelta

import pytest
from reportlab.pdfbase.pdfmetrics import stringWidth

from app.dates import parse_date
from app.pipeline import parse_document, statement_period
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import Col, Layout, generic_layout, render
from tests.support.scenarios import salaried_user

# The format each bank prints (the support matrix), then the others any statement may use.
BANK_FORMATS = {"HDFC": "%d/%m/%y", "SBI": "%d %b %Y", "ICICI": "%d/%m/%Y", "AXIS": "%d-%m-%Y", "KOTAK": "%d-%b-%Y"}
FORMATS = ("%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y", "%d.%m.%Y", "%d.%m.%y", "%d %b %Y", "%d-%b-%Y",
           "%d/%b/%Y", "%d %b %y", "%d-%b-%y", "%d/%b/%y", "%d %B %Y", "%d-%B-%Y", "%Y-%m-%d")
DAY_NAMES = ("%a {}", "%a, {}", "%A, {}", "{} %a", "{} (%a)", "{}, %A")

START, END, TODAY = date(2025, 9, 5), date(2026, 2, 4), date(2026, 2, 6)
STORY = salaried_user(start=START, end=END, salary_jitter=False)


def dated(layout: Layout, date_format: str) -> Layout:
    """The layout with this date format in its rows and period line, its date columns made wide enough
    and the columns after them moved along."""
    widest = max(stringWidth(date(2025, 9, d).strftime(date_format), "Helvetica", layout.font_size) for d in range(1, 31))
    shift, columns = 0.0, []
    for col in layout.columns:
        width = max(col.width, widest + 4) if col.kind in ("date", "value_date") else col.width
        columns.append(Col(col.kind, col.title, col.x + shift, width))
        shift += width - col.width
    info = [line for line in layout.info_lines if not any(w in line.lower() for w in ("period", "from"))]
    period = f"Statement period: {START.strftime(date_format)} to {END.strftime(date_format)}"
    # Narrower print where the wider dates would push the balance off the page
    edge = columns[-1].x + columns[-1].width
    scale = min(1.0, 580 / edge)
    columns = [Col(c.kind, c.title, c.x * scale, c.width * scale) for c in columns]
    return replace(layout, info_lines=[*info, period], columns=columns, date_format=date_format,
                   font_size=layout.font_size * scale)


def assert_read(layout: Layout, date_format: str) -> dict:
    result = parse_document(render(dated(layout, date_format), STORY.entries), None, TODAY)
    got = [(t["date"], t["amount_paise"], t["direction"], t["balance_paise"]) for t in result["transactions"]]
    assert got == [(e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit", e.balance) for e in STORY.entries]
    assert result["period"] == {"from": "2025-09-05", "to": "2026-02-04"}
    assert result["warnings"] == []
    return result


def test_each_banks_layout_prints_the_format_the_support_matrix_lists():
    assert {bank: layout.date_format for bank, layout in LAYOUTS.items()} == BANK_FORMATS


@pytest.mark.parametrize("day_name", DAY_NAMES)
@pytest.mark.parametrize("date_format", FORMATS)
def test_a_day_name_never_changes_the_date(date_format, day_name):
    for d in (date(2025, 12, 31), date(2026, 1, 1), date(2026, 2, 28), date(2028, 2, 29)):
        assert parse_date(d.strftime(date_format)) == d
        assert parse_date(d.strftime(day_name.format(date_format))) == d
        assert parse_date(d.strftime(day_name.format(date_format)).upper()) == d


@pytest.mark.parametrize("text", ["Fri", "Friday,", "MONEY 05 Jun 2026", "Sunrise 05/06/2026", "Fri 32/01/2026", "Sat 1,234.00"])
def test_a_day_name_alone_or_another_word_is_not_a_date(text):
    assert parse_date(text) is None


@pytest.mark.parametrize("day_name", DAY_NAMES)
def test_a_period_line_with_day_names_is_read(day_name):
    fmt = day_name.format("%d-%b-%Y")
    period = statement_period(f"Statement period: {START.strftime(fmt)} to {END.strftime(fmt)}")
    assert period and (period.start, period.end) == (START, END)


@pytest.mark.parametrize("newest_first", [False, True], ids=["oldest-first", "newest-first"])
@pytest.mark.parametrize("bank", LAYOUTS)
def test_each_bank_from_one_year_into_the_next(bank, newest_first):
    result = assert_read(replace(LAYOUTS[bank], newest_first=newest_first), BANK_FORMATS[bank])
    assert result["bank"] == bank
    assert result["months_covered"] == 5
    months = [(m["month"], m["partial"]) for m in result["pattern"]["monthly_totals"]]
    assert months == [("2025-09", True), ("2025-10", False), ("2025-11", False), ("2025-12", False),
                      ("2026-01", False), ("2026-02", True)]
    assert result["salary"] == {"amount_paise": STORY.salary_amount, "day_of_month": 1}
    assert {b["name"] for b in result["bills"]} == STORY.bill_names
    assert result["closing_balance_paise"] == STORY.entries[-1].balance


@pytest.mark.parametrize("day_name", ["%a, {}", "{} (%a)"])
@pytest.mark.parametrize("bank", LAYOUTS)
def test_each_bank_with_day_names(bank, day_name):
    assert_read(LAYOUTS[bank], day_name.format(BANK_FORMATS[bank]))


@pytest.mark.parametrize("date_format", FORMATS)
def test_every_format_in_a_general_layout(date_format):
    assert_read(generic_layout(), date_format)


def test_a_statement_over_six_months_is_trimmed_across_the_year_end():
    start = date(2025, 6, 5)
    story = salaried_user(start=start, end=END)
    layout = replace(LAYOUTS["HDFC"], info_lines=["Statement From : 05/06/2025 To : 04/02/2026"])
    result = parse_document(render(layout, story.entries), None, TODAY)
    assert result["warnings"] == ["trimmed_to_6_months"]
    assert result["period"] == {"from": "2025-08-05", "to": "2026-02-04"}
    assert START - timedelta(days=31) <= date.fromisoformat(result["transactions"][0]["date"])
