"""Money is integer paise in every synthetic statement the tests have, and the rows add up to the
statement's own totals: the "Debits" and "Credits" printed under the table where the statement has
them, and the generator's entries for every statement."""

import json
import re
from datetime import date, timedelta
from io import BytesIO
from pathlib import Path

import pdfplumber
import pytest

from app.money import parse_amount
from app.pipeline import parse_document
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import generic_layout, render
from tests.support.scenarios import salaried_user
from tests.test_e2e_fixtures import TODAY as E2E_TODAY
from tests.test_e2e_fixtures import load
from tests.test_synthetic_statements import SEEDS, parsed

TODAY = date(2026, 12, 6)
STYLES = ("split", "signed", "drcr_column", "suffix")
STORY_LAYOUTS = {**LAYOUTS, **{f"OTHER-{style}": generic_layout(style) for style in STYLES}}
_PRINTED = re.compile(r"\bDebits ([\d,.]+)\s+Credits ([\d,.]+)")


def paise_fields(node) -> list[tuple[str, object]]:
    """Every money field in a response, at any depth."""
    found = []
    if isinstance(node, dict):
        for key, value in node.items():
            if key.endswith("_paise"):
                found.append((key, value))
            found += paise_fields(value)
    elif isinstance(node, list):
        for value in node:
            found += paise_fields(value)
    return found


def assert_integer_paise(result: dict) -> None:
    fields = paise_fields(result)
    assert {"amount_paise", "balance_paise", "debit_paise", "average_monthly_debit_paise",
            "closing_balance_paise"} <= {key for key, _ in fields}
    for key, value in fields:
        if key in ("balance_paise", "closing_balance_paise"):
            assert value is None or type(value) is int, f"{key} = {value!r}"
        else:
            assert type(value) is int and value >= 0, f"{key} = {value!r}"  # a bool is not an int here


def totals(result: dict) -> tuple[int, int]:
    """(debits, credits) over the rows."""
    return tuple(
        sum(t["amount_paise"] for t in result["transactions"] if t["direction"] == direction)
        for direction in ("debit", "credit")
    )


def entry_totals(entries) -> tuple[int, int]:
    return sum(e.debit for e in entries), sum(e.credit for e in entries)


def printed_totals(pdf: bytes, password: str | None) -> tuple[int, int] | None:
    """The totals the statement itself prints under its table, read from the page text."""
    with pdfplumber.open(BytesIO(pdf), password=password or "") as doc:
        text = "\n".join(page.extract_text() for page in doc.pages)
    match = _PRINTED.search(text)
    return (parse_amount(match[1])[0], parse_amount(match[2])[0]) if match else None


@pytest.mark.parametrize("seed", SEEDS)
def test_a_generated_statement_adds_up_to_its_own_totals(seed):
    statement, result = parsed(seed)
    assert_integer_paise(result)
    assert totals(result) == entry_totals(statement.entries), f"replay with build({seed})"
    printed = printed_totals(statement.pdf, statement.password)
    assert (printed is not None) == statement.layout.summary
    if printed:
        assert totals(result) == printed, f"replay with build({seed})"


def test_some_generated_statements_print_their_totals():
    assert sum(parsed(seed)[0].layout.summary for seed in SEEDS) >= 5


@pytest.mark.parametrize("name", STORY_LAYOUTS)
def test_every_layout_adds_up_to_the_paisa(name):
    entries = salaried_user().entries
    result = parse_document(render(STORY_LAYOUTS[name], entries), None, TODAY)
    assert_integer_paise(result)
    assert totals(result) == entry_totals(entries)


def test_the_e2e_statement_is_integer_paise_and_reconciles():
    pdf = load("make-prd-gap-statements").second(E2E_TODAY - timedelta(days=1))
    result = parse_document(pdf, None, E2E_TODAY)
    assert_integer_paise(result)
    txns = result["transactions"]
    debits, credits = totals({"transactions": txns[1:]})
    assert txns[0]["balance_paise"] - debits + credits == txns[-1]["balance_paise"]


def test_the_api_fixture_is_integer_paise():
    fixture = Path(__file__).resolve().parent / "fixtures" / "parse-result.json"
    assert_integer_paise(json.loads(fixture.read_text(encoding="utf-8")))
