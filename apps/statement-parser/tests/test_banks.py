"""The five PROVISIONAL bank templates, on synthetic statements."""

from datetime import date
from io import BytesIO

import pdfplumber
import pytest

from app.banks import detect_bank
from app.extract import read_rows
from app.pipeline import analyse
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import render
from tests.support.scenarios import salaried_user


def parse(pdf: bytes) -> dict:
    with pdfplumber.open(BytesIO(pdf)) as doc:
        extraction = read_rows(doc.pages)
    return analyse(extraction, detect_bank(extraction.preamble), date(2026, 12, 6))


@pytest.fixture(scope="module")
def story():
    return salaried_user()


@pytest.mark.parametrize("bank", sorted(LAYOUTS))
def test_template_bank_is_detected_and_fully_read(bank, story):
    result = parse(render(LAYOUTS[bank], story.entries))
    assert result["bank"] == bank
    got = [(t["date"], t["amount_paise"], t["direction"], t["balance_paise"]) for t in result["transactions"]]
    want = [(e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit", e.balance) for e in story.entries]
    assert got == want
    assert result["period"] == {"from": "2026-06-05", "to": "2026-12-04"}
    assert result["salary"] == {"amount_paise": story.salary_amount, "day_of_month": 1}
    assert {b["name"] for b in result["bills"]} == story.bill_names
    assert result["closing_balance_paise"] == story.entries[-1].balance
    assert result["warnings"] == []


@pytest.mark.parametrize("bank", sorted(LAYOUTS))
def test_template_handles_multi_page_wrapped_statements(bank, story):
    layout = LAYOUTS[bank]
    narrow = type(layout)(**{**layout.__dict__, "wrap": 18, "rows_per_page": 20})
    result = parse(render(narrow, story.entries))
    assert result["bank"] == bank
    assert len(result["transactions"]) == len(story.entries)
    assert result["warnings"] == []


def test_bank_comes_from_the_preamble_not_from_narrations():
    # A salary NEFT from an ICICI IFSC appears in every story's narrations.
    assert detect_bank("Sample Co-operative Bank\nIFSC : SCOB0000001") == "OTHER"
    assert detect_bank("Account details\nIFSC : KKBK0000958") == "KOTAK"
    assert detect_bank("HDFC BANK Ltd.\nPayee bank ICIC0000104") == "HDFC"
