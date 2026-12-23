"""The categoriser measured against docs/product/categories.md on a synthetic narration corpus
(tests/support/narrations.py): UPI, IMPS, NEFT, card, ATM, EMI, salary, refunds and the CL 86
merchants."""

import pytest

from app.categorise import Categoriser
from tests.support.narrations import AMBIGUOUS, CORPUS, DICTIONARY_GAPS, PAYMENT_GATEWAY_PG


@pytest.fixture(scope="module")
def cat():
    return Categoriser.from_default_dictionary()


@pytest.mark.parametrize("case", CORPUS, ids=lambda c: c.description[:48])
def test_corpus_narration_gets_its_documented_category(cat, case):
    result = cat.classify(case.description, case.direction)
    assert (result.category, result.kind) == (case.category, case.kind), case.source


def test_the_corpus_covers_every_rail_and_category():
    assert {c.rail for c in CORPUS} >= {"upi", "imps", "neft", "card", "atm", "emi", "salary", "refund"}
    spend = {c.category for c in CORPUS if c.kind == "spend"} | {c.category for c in DICTIONARY_GAPS}
    assert spend == {"food", "eating_out", "travel", "shopping", "bills", "rent", "family", "emis",
                     "health", "fun", "other"}
    assert {c.kind for c in CORPUS} == {None, "spend", "savings", "card_payment", "cash", "self_transfer"}


@pytest.mark.parametrize("case", DICTIONARY_GAPS, ids=lambda c: c.source)
def test_dictionary_gaps_are_still_gaps(cat, case):
    # These wait on WS1's dictionary. When WS1 adds the word, this fails: move the case into CORPUS.
    assert cat.classify(case.description, case.direction).category != case.category


def test_ambiguous_narrations_stay_out_of_the_measured_corpus():
    measured = {c.description for c in (*CORPUS, *DICTIONARY_GAPS)}
    assert not measured & {a.description for a in AMBIGUOUS}


@pytest.mark.parametrize("description, today", PAYMENT_GATEWAY_PG, ids=lambda v: str(v)[:40])
def test_payment_gateway_pg_narrations_keep_todays_answer(cat, description, today):
    # The owner's answer to M-Q7 (conflict-log 107, J2): see PAYMENT_GATEWAY_PG.
    assert cat.classify(description, "debit").category == today


def test_a_payee_keeps_its_own_name(cat):
    # Owner, 2026-12-24 (conflict-log 107, D6): we never add insurer names to our lists; a user's
    # own payee stays as the narration names it, on its bill too.
    assert cat.classify("ACH D- HDFC LIFE-412345678901", "debit").merchant == "Hdfc Life"
    assert cat.classify("ACH D- LIC OF INDIA-412345678901", "debit").merchant == "LIC"
