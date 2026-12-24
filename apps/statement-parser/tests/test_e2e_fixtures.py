"""The synthetic statements the e2e flows upload (e2e/fixtures/), read by the real parser: each gives
the outcome its flow waits for."""

import importlib.util
from datetime import date, timedelta
from pathlib import Path

import pytest

from app.errors import ParseError
from app.pipeline import parse_document

FIXTURES = Path(__file__).resolve().parents[3] / "e2e" / "fixtures"
TODAY = date(2026, 12, 23)


def load(name: str):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), FIXTURES / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def prd_gap():
    return load("make-prd-gap-statements")


def test_the_unreadable_statement_is_refused_with_a_422_code(prd_gap):
    # prd-gap 07 (C4): any parser 422 reaches the app as 422 and brings "Add your spends by hand".
    with pytest.raises(ParseError) as error:
        parse_document(prd_gap.unreadable(), None, TODAY)
    assert error.value.code == "unsupported_layout" and error.value.status == 422


def test_the_second_statement_finds_a_salary_other_than_j1s(prd_gap):
    # prd-gap 08 (C3): J1's saved salary is ₹50,000 (common/quiz.yaml); the found one must differ.
    result = parse_document(prd_gap.second(TODAY - timedelta(days=1)), None, TODAY)
    assert result["bank"] == "SBI"
    assert result["salary"] is not None and result["salary"]["amount_paise"] != 50_000_00
    assert result["closing_balance_paise"] is not None  # ended yesterday: the review offers it
