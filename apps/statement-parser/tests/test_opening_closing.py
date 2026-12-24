"""Where a statement prints its opening and closing balances, the rows must lead from one to the
other. This is what catches a fault in the first or last row, which no earlier or later balance
shows. The warning is the same one, `balance_mismatch` (docs/engineering/statement-parser.md)."""

from dataclasses import replace
from datetime import date

import pytest

from app.pipeline import parse_document
from tests.support import pdfgen
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import Entry, Layout, balance_text, generic_layout, render
from tests.support.scenarios import salaried_user

TODAY = date(2026, 12, 6)
STYLES = ("split", "signed", "drcr_column", "suffix")
ALL_LAYOUTS = {**LAYOUTS, **{f"OTHER-{style}": generic_layout(style) for style in STYLES}}
STORY = salaried_user().entries
OPENING, CLOSING = 15_000_000, STORY[-1].balance
FIRST, LAST = 0, len(STORY) - 1


def opening_row(layout: Layout) -> Layout:
    return replace(layout, opening_balance=OPENING)


def summary_line(layout: Layout) -> Layout:
    """`Opening Balance 1,50,000.00 … Closing Bal 2,34,567.00` under the table."""
    lines = pdfgen._summary(replace(layout, opening_balance=OPENING), STORY)
    return replace(layout, footer_lines=[*layout.footer_lines, *lines])


def header_lines(layout: Layout) -> Layout:
    """Above the table, one to a line, as an account summary."""
    printed = [f"Opening Balance as on 05/06/2026 : Rs. {balance_text(layout, OPENING)}",
               f"Closing Balance (INR) : {balance_text(layout, CLOSING)}"]
    return replace(layout, info_lines=[*layout.info_lines, *printed])


BOTH_ENDS = {"summary": summary_line, "header": header_lines}
PRINTED = {"row": opening_row, **BOTH_ENDS}


def dropped(entries: list[Entry], i: int) -> list[Entry]:
    return entries[:i] + entries[i + 1 :]


def swapped(entries: list[Entry], i: int) -> list[Entry]:
    e = entries[i]
    return [*entries[:i], replace(e, debit=e.credit, credit=e.debit), *entries[i + 1 :]]


def misread(entries: list[Entry], i: int) -> list[Entry]:
    e = entries[i]
    wrong = replace(e, debit=e.debit + 1) if e.debit else replace(e, credit=e.credit + 1)
    return [*entries[:i], wrong, *entries[i + 1 :]]


FAULTS = {"dropped": dropped, "swapped": swapped, "misread": misread}


def warnings(layout: Layout, entries: list[Entry]) -> list[str]:
    return parse_document(render(layout, entries), None, TODAY)["warnings"]


@pytest.mark.parametrize("newest_first", [False, True], ids=["oldest-first", "newest-first"])
@pytest.mark.parametrize("printed", PRINTED)
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_rows_that_lead_from_opening_to_closing_have_no_warning(name, printed, newest_first):
    layout = replace(PRINTED[printed](ALL_LAYOUTS[name]), newest_first=newest_first)
    assert warnings(layout, STORY) == []


@pytest.mark.parametrize("fault", FAULTS)
@pytest.mark.parametrize("printed", PRINTED)
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_a_fault_in_the_first_row_is_warned_about(name, printed, fault):
    layout = PRINTED[printed](ALL_LAYOUTS[name])
    assert warnings(layout, FAULTS[fault](STORY, FIRST)) == ["balance_mismatch"]


@pytest.mark.parametrize("printed", BOTH_ENDS)
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_a_dropped_last_row_is_warned_about(name, printed):
    layout = BOTH_ENDS[printed](ALL_LAYOUTS[name])
    assert warnings(layout, dropped(STORY, LAST)) == ["balance_mismatch"]


@pytest.mark.parametrize("fault", FAULTS)
@pytest.mark.parametrize("i", [FIRST, 40, LAST])
def test_with_no_balance_on_any_row_the_two_ends_are_the_check(i, fault, monkeypatch):
    cells_of = pdfgen._cells
    monkeypatch.setattr(pdfgen, "_cells", lambda layout, e: {**cells_of(layout, e), "balance": ""})
    layout = summary_line(LAYOUTS["HDFC"])
    assert warnings(layout, STORY) == []
    assert warnings(layout, FAULTS[fault](STORY, i)) == ["balance_mismatch"]


def test_labels_over_their_amounts_are_read(monkeypatch):
    # The names on one line and the amounts under them, as an HDFC-style statement summary.
    texts = pdfgen._summary(replace(LAYOUTS["HDFC"], opening_balance=OPENING), STORY)
    assert texts[1].startswith("Opening Balance")
    names = "Opening Balance          Dr Count      Closing Bal"
    amounts = f"{balance_text(LAYOUTS['HDFC'], OPENING)}                100                {balance_text(LAYOUTS['HDFC'], CLOSING)}"
    layout = replace(LAYOUTS["HDFC"], footer_lines=["STATEMENT SUMMARY :-", names, amounts])
    assert warnings(layout, STORY) == []
    assert warnings(layout, dropped(STORY, FIRST)) == ["balance_mismatch"]
    assert warnings(layout, dropped(STORY, LAST)) == ["balance_mismatch"]


def test_an_overdrawn_opening_balance_keeps_its_sign():
    overdrawn = [replace(e, balance=e.balance - OPENING - 1_000_000) for e in STORY]
    for name in ("HDFC", "KOTAK"):  # "-10,000.00" and "10,000.00(Dr)"
        layout = replace(LAYOUTS[name], opening_balance=-1_000_000)
        assert warnings(layout, overdrawn) == []
        assert warnings(layout, dropped(overdrawn, FIRST)) == ["balance_mismatch"]


@pytest.mark.parametrize("text", ["Closing Balance as on 31 Dec 2026", "Opening Balance", "Closing balance 12 months"])
def test_a_label_with_no_amount_is_ignored(text):
    layout = replace(LAYOUTS["SBI"], info_lines=[*LAYOUTS["SBI"].info_lines, text], footer_lines=[text, "Page total 5,000.00"])
    assert warnings(layout, STORY) == []
