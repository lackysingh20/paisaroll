"""The same statement read twice, and two statements that overlap in dates. The parser keeps nothing
between requests, so it never drops a row it read before: the api marks likely duplicates and the
user picks (PRD §6.15; apps/api/src/modules/statements). For that to work, a row must come out the
same in every statement it appears in."""

from dataclasses import replace
from datetime import date

import pytest

from app.pipeline import parse_document
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user

TODAY = date(2026, 12, 6)
STORY = salaried_user().entries  # 5 Jun to 4 Dec 2026
EARLIER = [e for e in STORY if e.date <= date(2026, 10, 20)]
LATER = [e for e in STORY if e.date >= date(2026, 8, 25)]
# `is_salary` and `bill_key` are about the whole statement, so they may differ between two.
ROW = ("date", "description_masked", "amount_paise", "direction", "balance_paise", "category", "kind")


def parsed(layout, entries) -> dict:
    start, end = entries[0].date, entries[-1].date
    info = [f"Statement period: {start:%d/%m/%Y} to {end:%d/%m/%Y}"]
    return parse_document(render(replace(layout, info_lines=info), entries), None, TODAY)


def rows(result: dict, start: date = date.min, end: date = date.max) -> list[tuple]:
    return [
        tuple(t[key] for key in ROW)
        for t in result["transactions"]
        if start <= date.fromisoformat(t["date"]) <= end
    ]


@pytest.mark.parametrize("bank", LAYOUTS)
def test_the_same_statement_twice_gives_the_same_answer(bank):
    pdf = render(LAYOUTS[bank], STORY)
    assert parse_document(pdf, None, TODAY) == parse_document(pdf, None, TODAY)


@pytest.mark.parametrize("newest_first", [False, True], ids=["oldest-first", "newest-first"])
@pytest.mark.parametrize("bank", LAYOUTS)
def test_rows_in_both_of_two_overlapping_statements_are_the_same(bank, newest_first):
    earlier = parsed(LAYOUTS[bank], EARLIER)
    later = parsed(replace(LAYOUTS[bank], newest_first=newest_first), LATER)
    assert earlier["warnings"] == later["warnings"] == []
    start, end = LATER[0].date, EARLIER[-1].date
    shared = rows(earlier, start, end)
    assert len(shared) > 20
    assert shared == rows(later, start, end)
    # Nothing is lost at either end of the overlap: together they are the whole story.
    together = rows(earlier) + rows(later, start=date(2026, 10, 21))
    assert [r[2] for r in together] == [e.debit or e.credit for e in STORY]
