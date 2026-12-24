"""A dated row whose amount can't be read is never dropped in silence: the running balance shows the
gap where there is one, and `rows_skipped` says so where there isn't."""

from dataclasses import replace
from datetime import date

import pytest

from app.pipeline import parse_document
from tests.support import textlayer
from tests.support.pdfgen import render
from tests.support.statements import BANKS, build

TODAY = date(2026, 12, 6)
STATEMENT = build(11, bank="HDFC", months=3, password=False)


def parse(edit) -> dict:
    pages = textlayer.read(STATEMENT)
    edit(textlayer.rows(STATEMENT, pages))
    return parse_document(textlayer.write(pages), None, TODAY)


def money(row: textlayer.Row) -> textlayer.Cell:
    return row.get("debit") or row["credit"]


def without_balances(rows: list[textlayer.Row]) -> None:
    for row in rows:
        row["balance"].text = ""


def test_an_unreadable_amount_on_a_statement_with_no_balances_is_reported():
    def edit(rows):
        without_balances(rows)
        money(rows[10]).write("1,2#4.00")

    result = parse(edit)
    assert len(result["transactions"]) == len(STATEMENT.entries) - 1
    assert "rows_skipped" in result["warnings"]


def test_money_in_both_columns_with_no_balance_to_decide_is_reported_not_guessed():
    def edit(rows):
        without_balances(rows)
        row = next(r for r in rows if "debit" in r)
        column = {c.kind: c for c in STATEMENT.layout.columns}
        gap = column["credit"].x + column["credit"].width - row["debit"].right
        row["balance"].x, row["balance"].text = row["debit"].x + gap, row["debit"].text

    result = parse(edit)
    assert len(result["transactions"]) == len(STATEMENT.entries) - 1
    assert "rows_skipped" in result["warnings"]


@pytest.mark.parametrize("text", ["-", "0.00", "NIL"])
def test_a_row_with_no_money_is_still_left_out_without_a_warning(text):
    def edit(rows):
        without_balances(rows)
        money(rows[10]).text = text

    assert parse(edit)["warnings"] == []


def test_an_unreadable_first_amount_is_reported_when_no_opening_balance_is_printed():
    statement = replace(STATEMENT, pdf=render(replace(STATEMENT.layout, opening_balance=None), STATEMENT.entries))
    pages = textlayer.read(statement)
    money(textlayer.rows(statement, pages)[-1 if statement.layout.newest_first else 0]).write("1,2#4.00")
    assert "rows_skipped" in parse_document(textlayer.write(pages), None, TODAY)["warnings"]


@pytest.mark.parametrize("bank", BANKS)
def test_a_garbled_amount_that_starts_left_of_its_column_is_still_seen(bank):
    """A garbled amount isn't placed as money, so it lands in the column on its left."""
    statement = build(30 + BANKS.index(bank), bank=bank, months=3, password=False)
    pages = textlayer.read(statement)
    rows = textlayer.rows(statement, pages)
    without_balances(rows)
    assert parse_document(textlayer.write(pages), None, TODAY)["warnings"] == []
    cell = next(r.get("debit") or r.get("amount") for r in rows if r.keys() & {"debit", "amount"})
    cell.write("12,763#00")
    result = parse_document(textlayer.write(pages), None, TODAY)
    assert len(result["transactions"]) < len(statement.entries) and "rows_skipped" in result["warnings"]
