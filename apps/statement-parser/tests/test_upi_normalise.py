"""Merchant names read out of UPI narrations (tests/support/upi_lines.py). Only the way a narration
is normalised is tested here; the merchant list and data/categories stay as they are.

How often lines read Other, before and after a change:
uv run python -m tests.test_upi_normalise
"""

import pytest

from app.categorise import Categoriser
from tests.support.upi_lines import CUT_SHORT, UPI_LINES
from tests.test_category_snapshot import answer, corpus


@pytest.fixture(scope="module")
def cat():
    return Categoriser.from_default_dictionary()


@pytest.mark.parametrize("narration, expected", UPI_LINES)
def test_a_upi_line_gets_its_merchants_category(cat, narration, expected):
    assert answer(cat, "debit", narration) == expected


def test_a_name_cut_short_counts_as_the_same_payee(cat):
    # Bills group by payee, so a cut name must not start a payee of its own.
    whole = cat.classify("UPI/DR/412345678901/BUNDL TECHNOLOGIES/swiggy@icici/order", "debit")
    cut = cat.classify(CUT_SHORT[0][0], "debit")
    assert (cut.merchant, cut.payee_key) == (whole.merchant, whole.payee_key) == ("Swiggy", "SWIGGY")


def test_people_on_the_same_payment_app_are_different_payees(cat):
    keys = {cat.classify(f"UPI-{name}-{name.lower()}@airtel-412345678901-UPI", "debit").payee_key
            for name in ("RAVI", "MEENA")}
    assert len(keys) == 2


@pytest.mark.parametrize("narration", ["BIL/ONL/412345678/JIO PREPAID/9812345678", "UPI-JIO-jio@ybl-412345678901-UPI",
                                       "UPI/DR/412345678901/AIRTEL/airtel.payu@hdfcbank/recharge"])
def test_a_phone_bill_is_still_a_bill(cat, narration):
    assert answer(cat, "debit", narration) == "bills"


if __name__ == "__main__":
    categoriser = Categoriser.from_default_dictionary()
    everything = [text for direction, text in corpus() if direction == "debit"]
    for label, lines in (("corpus debits", everything), ("corpus UPI debits", [t for t in everything if "UPI" in t]),
                         ("UPI lines", [text for text, _ in UPI_LINES])):
        other = sum(answer(categoriser, "debit", text) == "other" for text in lines)
        print(f"{label}: {other} of {len(lines)} read Other")
    right = sum(answer(categoriser, "debit", text) == expected for text, expected in UPI_LINES)
    print(f"UPI lines with the right category: {right} of {len(UPI_LINES)}")
