"""Statement lines at the edges, in every bank's layout: a narration over two lines, a reversed or
refunded debit, a zero-amount line, whole-rupee amounts with a comma, dates at a month boundary and
the same line twice. Narrations come from the bank's own shapes in tests/support/bank_narrations.py.
All statements are synthetic."""

import textwrap
from dataclasses import replace
from datetime import date
from functools import reduce

import pytest

from app.extract import join_wrapped
from app.mask import mask_description
from app.pipeline import parse_document
from tests.support.bank_narrations import LINES
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import Entry, generic_layout, render
from tests.support.scenarios import salaried_user

TODAY = date(2026, 12, 6)
BANKS = sorted(LAYOUTS)
STYLES = ("split", "signed", "drcr_column", "suffix")
ALL_LAYOUTS = {**LAYOUTS, **{f"OTHER-{style}": generic_layout(style) for style in STYLES}}
OPENING = 15_000_000
STORY = salaried_user().entries


def with_lines(*lines: tuple[date, str, int, int], story=STORY) -> list[Entry]:
    """The story with extra (date, narration, debit, credit) lines, in date order, balances redone.
    An extra line comes after the story's lines of the same day, in the order given."""
    entries = [*story, *(Entry(d, text, debit, credit, 0, ref="41234567") for d, text, debit, credit in lines)]
    entries.sort(key=lambda e: e.date)
    balance, result = OPENING, []
    for e in entries:
        balance += e.credit - e.debit
        result.append(replace(e, balance=balance))
    return result


def parsed(layout, entries) -> dict:
    return parse_document(render(layout, entries), None, TODAY)


def got(result: dict) -> list[tuple]:
    return [(t["date"], t["amount_paise"], t["direction"], t["balance_paise"]) for t in result["transactions"]]


def rows(entries) -> list[tuple]:
    """What the parser must return: every line that moved money."""
    return [
        (e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit", e.balance)
        for e in entries
        if e.debit or e.credit
    ]


def lines_of(bank: str, direction: str = "debit") -> list:
    return [line for line in LINES if line.bank == bank and line.direction == direction]


def find(result: dict, narration: str, wrap: int) -> list[dict]:
    """The rows with this narration, as the parser rejoins and masks what the layout wrapped."""
    printed = textwrap.wrap(narration, wrap, break_on_hyphens=False)
    want = mask_description(reduce(join_wrapped, printed))
    return [t for t in result["transactions"] if t["description_masked"] == want]


# A narration over two lines -----------------------------------------------------------------------


@pytest.mark.parametrize("bank", BANKS)
def test_a_narration_over_two_lines_is_one_row_with_its_category(bank):
    layout = LAYOUTS[bank]
    two_lines = [
        line for line in lines_of(bank)
        if len(textwrap.wrap(line.description, layout.wrap, break_on_hyphens=False)) == 2
    ]
    assert two_lines, "the corpus has a two-line narration for this bank"
    entries = with_lines(*((date(2026, 9, 3), line.description, 12_345, 0) for line in two_lines))
    result = parsed(layout, entries)
    assert got(result) == rows(entries)
    assert result["warnings"] == []
    for line in two_lines:
        found = find(result, line.description, layout.wrap)
        assert len(found) == 1, line.description
        assert (found[0]["category"], found[0]["kind"]) == line.today, line.description


# A reversed or refunded debit ---------------------------------------------------------------------


@pytest.mark.parametrize("bank", BANKS)
@pytest.mark.parametrize("word", ["REV", "REFUND"])
def test_a_reversed_debit_is_two_rows_and_the_credit_is_never_a_spend(bank, word):
    original = next(line for line in lines_of(bank) if line.today[1] == "spend").description
    reversal = f"{word}-{original}"
    entries = with_lines((date(2026, 9, 3), original, 77_700, 0), (date(2026, 9, 3), reversal, 0, 77_700))
    result = parsed(LAYOUTS[bank], entries)
    assert got(result) == rows(entries)
    assert result["warnings"] == []
    wrap = LAYOUTS[bank].wrap
    (debit,), (credit,) = find(result, original, wrap), find(result, reversal, wrap)
    assert debit["direction"] == "debit" and credit["direction"] == "credit"
    assert credit["category"] is None and credit["kind"] is None and not credit["is_salary"]
    assert credit["balance_paise"] == debit["balance_paise"] + 77_700


# A zero-amount line -------------------------------------------------------------------------------


@pytest.mark.parametrize("zeros", [False, True], ids=["blank", "0.00"])
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_a_zero_amount_line_is_left_out_and_changes_nothing_else(name, zeros):
    # Its narration wraps, so its second line must not join the row above either.
    narration = "ANNUAL CARD FEE WAIVED FOR THIS YEAR AS PER YOUR OFFER"
    entries = with_lines((date(2026, 9, 3), narration, 0, 0))
    result = parsed(replace(ALL_LAYOUTS[name], zero_cells=zeros), entries)
    assert got(result) == rows(entries)
    assert result["warnings"] == []
    assert not any("WAIVED" in t["description_masked"] or "OFFER" in t["description_masked"]
                   for t in result["transactions"])


# Whole-rupee amounts: "1,00,000" with no decimals -------------------------------------------------


@pytest.mark.parametrize("grouping", ["indian", "western"])
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_amounts_with_a_comma_and_no_decimals_are_read_in_their_own_column(name, grouping):
    whole = [replace(e, debit=e.debit // 100 * 100, credit=e.credit // 100 * 100) for e in STORY]
    entries = with_lines(
        (date(2026, 9, 3), "SMALL", 1_000_00, 0),
        (date(2026, 9, 3), "LAKH OUT", 1_00_000_00, 0),
        (date(2026, 9, 3), "CRORE IN", 0, 1_25_00_000_00),
        (date(2026, 9, 3), "CRORE OUT", 1_24_99_999_00, 0),
        story=whole,
    )
    result = parsed(replace(ALL_LAYOUTS[name], decimals=False, grouping=grouping), entries)
    assert got(result) == rows(entries)
    assert result["warnings"] == []


# Dates at a month boundary ------------------------------------------------------------------------


@pytest.mark.parametrize("bank", BANKS)
def test_lines_on_the_last_and_first_day_of_a_month_stay_in_their_own_month(bank):
    text = lines_of(bank)[0].description
    days = [date(2026, 6, 30), date(2026, 7, 1), date(2026, 8, 31), date(2026, 9, 1), date(2026, 9, 30),
            date(2026, 10, 1), date(2026, 10, 31), date(2026, 11, 1)]
    before = parsed(LAYOUTS[bank], with_lines())
    entries = with_lines(*((d, text, (i + 1) * 1_000_00, 0) for i, d in enumerate(days)))
    result = parsed(LAYOUTS[bank], entries)
    assert got(result) == rows(entries)
    added = {
        m["month"]: m["debit_paise"] - b["debit_paise"]
        for m, b in zip(result["pattern"]["monthly_totals"], before["pattern"]["monthly_totals"], strict=True)
    }
    assert added == {"2026-06": 1_000_00, "2026-07": 2_000_00, "2026-08": 3_000_00, "2026-09": 9_000_00,
                     "2026-10": 13_000_00, "2026-11": 8_000_00, "2026-12": 0}


@pytest.mark.parametrize("bank", BANKS)
def test_the_last_day_of_february_in_a_leap_year(bank):
    story = salaried_user(start=date(2027, 12, 5), end=date(2028, 4, 4)).entries
    period = {"HDFC": "Statement From : 05/12/2027 To : 04/04/2028",
              "SBI": "Account Statement from 5 Dec 2027 to 4 Apr 2028",
              "ICICI": "Transaction period from 05/12/2027 to 04/04/2028",
              "AXIS": "Statement of Account for the period (From : 05-12-2027 To : 04-04-2028)",
              "KOTAK": "Period 05-Dec-2027 to 04-Apr-2028"}[bank]
    entries = with_lines((date(2028, 2, 29), "LEAP DAY", 2_900, 0), (date(2028, 3, 1), "MARCH", 100, 0), story=story)
    result = parse_document(render(replace(LAYOUTS[bank], info_lines=[period]), entries), None, date(2028, 4, 5))
    assert got(result) == rows(entries)
    assert [t["date"] for t in result["transactions"] if t["description_masked"] == "LEAP DAY"] == ["2028-02-29"]


# The same line twice ------------------------------------------------------------------------------


@pytest.mark.parametrize("newest_first", [False, True])
@pytest.mark.parametrize("bank", BANKS)
def test_two_identical_lines_are_two_rows(bank, newest_first):
    # Two equal payments on one day are both real: the parser never drops one as a duplicate.
    text = lines_of(bank)[0].description
    entries = with_lines((date(2026, 9, 3), text, 4_000, 0), (date(2026, 9, 3), text, 4_000, 0))
    result = parsed(replace(LAYOUTS[bank], newest_first=newest_first), entries)
    assert got(result) == rows(entries)
    assert result["warnings"] == []
    assert len(find(result, text, LAYOUTS[bank].wrap)) == 2
