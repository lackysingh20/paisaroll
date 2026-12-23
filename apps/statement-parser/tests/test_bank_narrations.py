"""The categoriser on synthetic narrations in the main banks' line shapes
(tests/support/bank_narrations.py): today's answers are pinned, and every miss is listed with who it
waits on."""

import pytest

from app.categorise import Categoriser
from tests.support.bank_narrations import LINES, MISSES


@pytest.fixture(scope="module")
def cat():
    return Categoriser.from_default_dictionary()


@pytest.mark.parametrize("line", LINES, ids=lambda line: f"{line.bank}-{line.description[:40]}")
def test_todays_answer_is_pinned(cat, line):
    result = cat.classify(line.description, line.direction)
    assert (result.category, result.kind) == line.today


def test_the_lines_cover_the_main_banks_and_rails():
    for bank in ("HDFC", "SBI", "ICICI", "AXIS", "KOTAK"):
        rails = {line.rail for line in LINES if line.bank == bank}
        assert {"upi", "card", "atm"} <= rails, bank
        assert rails & {"imps", "neft"}, bank  # a bank transfer, one way or the other
    assert {line.direction for line in LINES} == {"debit", "credit"}


def test_every_miss_is_listed_with_who_it_waits_on():
    misses = {line.description for line in LINES if line.today != line.expected}
    assert misses == set(MISSES)
