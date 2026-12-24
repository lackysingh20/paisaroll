"""Bill and salary detection on a statement at the size limit: fast, and the same answer as the plain
reading of the rule. Standard library only; each random case is a seed."""

import random
import time
from datetime import date, timedelta
from fractions import Fraction

import pytest

from app import detect
from app.models import Txn

START = date(2026, 6, 5)


def plain_recurring(txns, tolerance, key=lambda t: ""):
    """The rule as written, one transaction against every group: slow, and the reference."""
    groups = []
    for t in sorted(txns, key=lambda t: t.date):
        for group in groups:
            ref = group[-1]
            offsets = [detect._day_offset(m.date, group[0].date) for m in [*group, t]]
            if (
                key(t) == key(ref)
                and abs(t.amount_paise - ref.amount_paise) <= tolerance * ref.amount_paise
                and max(offsets) - min(offsets) <= 2 * detect.DAY_TOLERANCE
            ):
                group.append(t)
                break
        else:
            groups.append([t])
    return [g for g in groups if len({detect._month_offset(t.date, g[0].date) for t in g}) >= detect.MIN_MONTHS]


def plain_chance_match(group, spend):
    month = lambda t: (t.date.year, t.date.month)  # noqa: E731
    same = [t for t in spend if t.payee_key == group[0].payee_key and month(group[0]) <= month(t) <= month(group[-1])]
    return len(group) * 2 < len(same)


def transactions(seed: int, count: int, payees: int, low: int = 9_000, high: int = 12_000) -> list[Txn]:
    rng = random.Random(seed)
    return [
        Txn(START + timedelta(days=rng.randrange(183)), "", rng.randrange(low, high), "debit", None, "food", "spend",
            f"Payee {p}", f"payee {p}")
        for p in (rng.randrange(payees) for _ in range(count))
    ]


@pytest.mark.parametrize("seed", range(40))
def test_the_same_groups_as_the_plain_rule(seed):
    rng = random.Random(seed)
    txns = transactions(seed, rng.randrange(5, 160), rng.choice((1, 3, 10)), high=rng.choice((9_100, 12_000, 60_000)))
    ids = lambda groups: [[id(t) for t in g] for g in groups]  # noqa: E731
    for tolerance, key in ((Fraction(5, 100), lambda t: t.payee_key), (Fraction(10, 100), lambda t: "")):
        expected = plain_recurring(txns, tolerance, key)
        assert ids(detect._recurring(txns, tolerance, key)) == ids(expected)
    bills = [g for g in plain_recurring(txns, detect.BILL_AMOUNT_TOLERANCE, lambda t: t.payee_key)
             if not plain_chance_match(g, txns)]
    found = detect.find_bills(txns)
    assert len(found) == len(bills)
    assert {id(t) for t in txns if t.bill_key} == {id(t) for g in bills for t in g}


def test_month_offsets_round_the_same_way_as_exact_fractions():
    for days in range(-400, 401):
        exact = detect._round_half_up(Fraction(days) / detect.DAYS_PER_MONTH)
        assert detect._month_offset(START + timedelta(days=days), START) == exact, days


@pytest.mark.parametrize(("payees", "high"), [(1, 5_000_000), (6, 60_000), (6, 9_100)])
def test_three_thousand_payments_take_well_under_the_time_limit(payees, high):
    """50 pages of 60 rows, the most the page limit allows in practice. CPU time, so a busy machine
    doesn't matter; the limit is 20 s for the whole parse."""
    txns = transactions(1, 3_000, payees, high=high)
    started = time.process_time()
    detect.find_bills(txns)
    assert time.process_time() - started < 2
