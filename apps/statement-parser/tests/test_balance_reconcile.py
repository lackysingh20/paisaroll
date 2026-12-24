"""The running balance is checked on every row: a row whose balance isn't the previous balance plus or
minus its amount means something was dropped or misread, so the result carries `balance_mismatch`
(docs/engineering/statement-parser.md, `warnings[]`).

Each fault is drawn into a synthetic statement: the amounts or rows change, the printed balances stay
true. A fault in the last row, or a dropped first or last row, needs the statement's opening and
closing balances and isn't covered here."""

from dataclasses import replace
from datetime import date, timedelta

import pytest

from app.pipeline import parse_document
from tests.support import pdfgen
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import Entry, generic_layout, render
from tests.support.scenarios import salaried_user
from tests.test_e2e_fixtures import TODAY as E2E_TODAY
from tests.test_e2e_fixtures import load
from tests.test_synthetic_statements import SEEDS, parsed

TODAY = date(2026, 12, 6)
STYLES = ("split", "signed", "drcr_column", "suffix")
ALL_LAYOUTS = {**LAYOUTS, **{f"OTHER-{style}": generic_layout(style) for style in STYLES}}
STORY = salaried_user().entries


def dropped(entries: list[Entry], i: int) -> list[Entry]:
    return entries[:i] + entries[i + 1 :]


def swapped(entries: list[Entry], i: int) -> list[Entry]:
    e = entries[i]
    return [*entries[:i], replace(e, debit=e.credit, credit=e.debit), *entries[i + 1 :]]


def misread(entries: list[Entry], i: int) -> list[Entry]:
    """One paisa out, the smallest misread there is."""
    e = entries[i]
    wrong = replace(e, debit=e.debit + 1) if e.debit else replace(e, credit=e.credit + 1)
    return [*entries[:i], wrong, *entries[i + 1 :]]


FAULTS = {"dropped": dropped, "swapped": swapped, "misread": misread}


def rows(entries) -> list[tuple]:
    return [(e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit") for e in entries]


def got(result: dict) -> list[tuple]:
    return [(t["date"], t["amount_paise"], t["direction"]) for t in result["transactions"]]


def assert_never_silent(result: dict, truth: list[Entry], replay: str) -> None:
    """Either the warning, or rows that are right after all: where only debits are marked, the balance
    settles the direction of an unmarked row, which undoes a lost minus sign."""
    if "balance_mismatch" not in result["warnings"]:
        assert got(result) == rows(truth), replay


@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_a_statement_that_adds_up_has_no_warning(name):
    assert parse_document(render(ALL_LAYOUTS[name], STORY), None, TODAY)["warnings"] == []


@pytest.mark.parametrize("fault", FAULTS)
@pytest.mark.parametrize("name", ALL_LAYOUTS)
@pytest.mark.parametrize("newest_first", [False, True], ids=["oldest-first", "newest-first"])
def test_a_fault_in_any_layout_is_warned_about(name, fault, newest_first):
    layout = replace(ALL_LAYOUTS[name], newest_first=newest_first)
    debit = next(i for i, e in enumerate(STORY) if i > 20 and e.debit)
    credit = next(i for i, e in enumerate(STORY) if i > 20 and e.credit)
    for i in (1, debit, credit, len(STORY) - 2):
        result = parse_document(render(layout, FAULTS[fault](STORY, i)), None, TODAY)
        if (name, fault) == ("OTHER-signed", "swapped"):
            assert_never_silent(result, STORY, f"row {i}")
        else:
            assert result["warnings"] == ["balance_mismatch"], f"row {i}"


@pytest.mark.parametrize("fault", FAULTS)
@pytest.mark.parametrize("seed", SEEDS)
def test_a_fault_in_a_generated_statement_is_never_silent(seed, fault):
    statement, _ = parsed(seed)
    entries = statement.entries
    faulty = FAULTS[fault](entries, 1 + seed * 7 % (len(entries) - 2))
    assert_never_silent(parse_document(render(statement.layout, faulty), None, TODAY), entries, f"build({seed})")


@pytest.mark.parametrize("fault", FAULTS)
def test_a_fault_in_the_e2e_statement_is_warned_about(fault, monkeypatch):
    fixture = load("make-prd-gap-statements")
    drawn = fixture.render
    monkeypatch.setattr(fixture, "render", lambda layout, entries, *a, **k: drawn(layout, FAULTS[fault](entries, 5), *a, **k))
    result = parse_document(fixture.second(E2E_TODAY - timedelta(days=1)), None, E2E_TODAY)
    assert "balance_mismatch" in result["warnings"]


# Rows that print no balance, or no readable amount ------------------------------------------------


def drawn_with(monkeypatch, layout, entries, change) -> dict:
    """Parses the statement with `change(cells, entry)` applied to the cells of each row it prints."""
    cells_of = pdfgen._cells

    def cells(layout_, entry):
        printed = cells_of(layout_, entry)
        change(printed, entry)
        return printed

    monkeypatch.setattr(pdfgen, "_cells", cells)
    return parse_document(render(layout, entries), None, TODAY)


def _only_last_of_day(entries):
    """Some statements print the balance once a day, on its last row."""
    last = {e.date: id(e) for e in entries}

    def change(cells, entry):
        if last[entry.date] != id(entry):
            cells["balance"] = ""

    return change


@pytest.mark.parametrize("name", LAYOUTS)
def test_a_balance_printed_once_a_day_still_reconciles(name, monkeypatch):
    result = drawn_with(monkeypatch, LAYOUTS[name], STORY, _only_last_of_day(STORY))
    assert got(result) == rows(STORY)
    assert result["warnings"] == []


@pytest.mark.parametrize("fault", FAULTS)
@pytest.mark.parametrize("name", LAYOUTS)
def test_a_fault_between_two_printed_balances_is_warned_about(name, fault, monkeypatch):
    i = next(i for i in range(20, len(STORY)) if STORY[i].date == STORY[i + 1].date)  # prints no balance
    faulty = FAULTS[fault](STORY, i)
    result = drawn_with(monkeypatch, LAYOUTS[name], faulty, _only_last_of_day(faulty))
    assert result["warnings"] == ["balance_mismatch"]


@pytest.mark.parametrize("row", [30, len(STORY) - 1], ids=["middle", "last"])
@pytest.mark.parametrize("name", ALL_LAYOUTS)
def test_a_row_whose_amount_cannot_be_read_is_warned_about(name, row, monkeypatch):
    # The row is left out, but its balance moved. In the last row, no later balance shows the gap.
    def unreadable(cells, entry):
        if entry is STORY[row]:
            for kind in ("debit", "credit", "amount"):
                if cells.get(kind):
                    cells[kind] = "1?5.00"

    result = drawn_with(monkeypatch, ALL_LAYOUTS[name], STORY, unreadable)
    assert got(result) == rows(dropped(STORY, row))
    assert result["warnings"] == ["balance_mismatch"]
