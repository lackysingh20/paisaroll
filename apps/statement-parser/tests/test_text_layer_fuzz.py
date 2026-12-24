"""Text-layer fuzzing: rows lost, columns swapped, odd spacing, broken dates and broken amounts, made
in the PDF's own text (tests/support/textlayer.py). Standard library only, from fixed seeds.

The parser never crashes, and never returns wrong totals in silence: it refuses with a documented code,
or its result carries a warning that sends the user to the rows (`balance_mismatch`, `rows_skipped`).

A gap shows only against something printed. So a statement that prints no balance after its last row
can lose that row unseen, and the damage that can lose a row keeps off the first and last ones. PARSER_TEXT_FUZZ_CASES raises the
number of cases per kind of damage (default 6).
"""

import os
import random
from collections.abc import Callable
from copy import copy
from datetime import date
from functools import cache

import pytest

from app.errors import ERRORS, ParseError
from app.pipeline import parse_document
from tests.support import textlayer
from tests.support.pdfgen import NUMERIC
from tests.support.statements import BANKS, build
from tests.support.textlayer import Cell, Row

TODAY = date(2026, 12, 6)
CASES = int(os.environ.get("PARSER_TEXT_FUZZ_CASES", "6"))
FLAGS = {"balance_mismatch", "rows_skipped"}

Pages = list[list[Cell]]
Damage = Callable[[random.Random, Pages, list[Row]], None]


def remove(pages: Pages, cells: list[Cell]) -> None:
    gone = {id(c) for c in cells}
    for page in pages:
        page[:] = [c for c in page if id(c) not in gone]


def spaced(rng: random.Random, text: str) -> str:
    i = rng.randrange(1, len(text))
    return text[:i] + " " * rng.randrange(1, 4) + text[i:]


def an_amount(rng: random.Random, row: Row) -> Cell:
    return row[rng.choice([k for k in NUMERIC if k in row])]


def lost_rows(rng, pages, rows):
    for row in rng.sample(rows[1:-1], rng.randrange(1, 9)):
        remove(pages, list(row.values()))


def lost_cell(rng, pages, rows):
    remove(pages, [rng.choice(list(rng.choice(rows[1:-1]).values()))])


def doubled_row(rng, pages, rows):
    row = rng.choice(rows)
    page = next(p for p in pages if any(c is row["date"] for c in p))
    for cell in row.values():
        again = copy(cell)
        again.y -= 4.8
        page.append(again)


def swapped_columns(rng, pages, rows):
    """Two columns change places, in one row or in every row."""
    a, b = rng.sample(sorted({kind for row in rows for kind in row}), 2)
    for row in rng.choice((rows, [rng.choice(rows[1:-1])])):
        if a in row and b in row:
            row[a].text, row[b].text = row[b].text, row[a].text


def swapped_rows(rng, pages, rows):
    one, other = rng.sample(rows, 2)
    for kind in one.keys() & other.keys():
        one[kind].text, other[kind].text = other[kind].text, one[kind].text


def shifted_row(rng, pages, rows):
    by = rng.uniform(-60, 60)
    for cell in rng.choice(rows[1:-1]).values():
        cell.x += by


def uneven_lines(rng, pages, rows):
    for row in rows:
        for cell in row.values():
            cell.y += rng.uniform(-2.5, 2.5)


def spaces_in_amounts(rng, pages, rows):
    for row in rng.sample(rows, rng.randrange(1, 6)):
        cell = an_amount(rng, row)
        cell.write(spaced(rng, cell.text))


def spaces_in_dates(rng, pages, rows):
    for row in rng.sample(rows[1:-1], 3):
        row["date"].text = spaced(rng, row["date"].text)


def broken_dates(rng, pages, rows):
    for row in rng.sample(rows[1:-1], rng.randrange(1, 7)):
        text = row["date"].text
        row["date"].text = rng.choice(
            ("", "--", "31/02/2026", "45/13/2026", text[1:], text[:-2], text.replace("0", "O"),
             text.replace("26", "62"), text.replace("26", "24"))
        )


def broken_amounts(rng, pages, rows):
    for row in rng.sample(rows, rng.randrange(1, 4)):
        cell = an_amount(rng, row)
        text = cell.text
        cell.write(rng.choice(
            (text.replace("0", "O"), text.replace(".", ""), text.replace(".", ","), text.replace(",", "."),
             text + "*", "#" + text, text[:-1], text[1:], "********")
        ))


def no_balances_and_a_broken_amount(rng, pages, rows):
    cell = next(c for kind, c in rng.choice(rows).items() if kind in NUMERIC and kind != "balance")
    cell.write(cell.text.replace(".", "#"))
    remove(pages, [row["balance"] for row in rows])


DAMAGE: list[Damage] = [
    lost_rows, lost_cell, doubled_row, swapped_columns, swapped_rows, shifted_row, uneven_lines,
    spaces_in_amounts, spaces_in_dates, broken_dates, broken_amounts, no_balances_and_a_broken_amount,
]


@cache
def outcome(damage: Damage, case: int) -> tuple[str | None, bool, frozenset[str]]:
    """What the parser makes of one damaged statement: its refusal code, or None with whether every
    rupee is right and the warnings."""
    rng = random.Random(f"{damage.__name__} {case}")
    statement = build(case, bank=BANKS[case % len(BANKS)], months=3, password=False)
    pages = textlayer.read(statement)
    damage(rng, pages, textlayer.rows(statement, pages))
    try:
        result = parse_document(textlayer.write(pages), None, TODAY)
    except ParseError as error:
        return error.code, False, frozenset()
    total = {"debit": 0, "credit": 0}
    for t in result["transactions"]:
        total[t["direction"]] += t["amount_paise"]
    printed = {k: sum(getattr(e, k) for e in statement.entries) for k in total}
    return None, total == printed, frozenset(result["warnings"])


@pytest.mark.parametrize("damage", DAMAGE, ids=lambda d: d.__name__)
@pytest.mark.parametrize("case", range(CASES))
def test_damaged_text_is_refused_or_flagged_or_harmless(damage, case):
    code, right, warnings = outcome(damage, case)
    assert code in ERRORS or right or FLAGS & warnings, f"wrong totals in silence: {damage.__name__}, case {case}"


@pytest.mark.parametrize("bank", BANKS)
def test_the_text_layer_survives_the_round_trip(bank):
    """The damage is the only change: an undamaged statement written again reads the same."""
    statement = build(20 + BANKS.index(bank), bank=bank, months=3, password=False)
    pages = textlayer.read(statement)
    assert len(textlayer.rows(statement, pages)) == len(statement.entries)
    assert parse_document(textlayer.write(pages), None, TODAY) == parse_document(statement.pdf, None, TODAY)
