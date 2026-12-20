"""The shared dictionary's words reach statements (data/categories/v1/categories.json).

WS5 asked WS1 for generic words that a statement narration carries but the merchant list
shouldn't (health, bills, EMIs, fun, food). The engine's text entry reads the same file; its tests
are in packages/engine/test/parser.test.ts.
"""

from dataclasses import replace
from typing import get_args

import pytest
from fastapi.testclient import TestClient

from app.categorise import Categoriser
from app.main import app
from app.schemas import Category
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user


@pytest.fixture(scope="module")
def cat():
    return Categoriser.from_default_dictionary()


@pytest.mark.parametrize(
    "word, category",
    [
        *[(w, "health") for w in ("hospital", "clinic", "pharmacy", "medical", "doctor", "diagnostic")],
        *[(w, "bills") for w in ("broadband", "wifi", "water", "gas", "insurance", "dth")],
        *[(w, "emis") for w in ("emi", "loan")],
        *[(w, "fun") for w in ("movie", "cinema")],
        *[(w, "food") for w in ("grocery", "groceries", "kirana", "vegetables")],
    ],
)
def test_requested_words_categorise_a_statement_debit(cat, word, category):
    # A payee that no merchant rule knows, so only the dictionary can place it.
    result = cat.classify(f"UPI-SHREE SAI {word.upper()}-shreesai@ybl-412345678901", "debit")
    assert (result.kind, result.category) == ("spend", category)


def test_an_eating_out_word_parses_end_to_end():
    # Eating out (CL 61) comes from the dictionary; the response must carry it, not fail.
    story = salaried_user()
    entries = [
        replace(e, description=e.description.replace("CHAI CORNER", "SAGAR RESTAURANT"))
        for e in story.entries
    ]
    pdf = render(LAYOUTS["HDFC"], entries)
    response = TestClient(app).post(
        "/v1/parse",
        files={"file": ("s.pdf", pdf, "application/pdf")},
        data={"today": "2026-12-06"},
    )
    assert response.status_code == 200, response.text
    rows = [t for t in response.json()["transactions"] if "RESTAURANT" in t["description_masked"]]
    assert rows and {t["category"] for t in rows} == {"eating_out"}


def test_response_categories_are_the_dictionarys_ids(cat):
    assert list(get_args(Category)) == cat.category_ids
