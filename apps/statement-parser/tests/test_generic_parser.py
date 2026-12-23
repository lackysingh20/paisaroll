"""End-to-end: synthetic PDF → generic table parser → detection rules."""

import re
from datetime import date
from io import BytesIO

import pdfplumber
import pytest
from reportlab.pdfgen import canvas

from app.errors import ParseError
from app.extract import read_rows
from app.pipeline import analyse
from tests.support.pdfgen import generic_layout, render
from tests.support.scenarios import salaried_user

TODAY = date(2026, 12, 6)


def parse(pdf: bytes, today: date = TODAY) -> dict:
    with pdfplumber.open(BytesIO(pdf)) as doc:
        extraction = read_rows(doc.pages)
    return analyse(extraction, "OTHER", today)


def assert_matches(result: dict, entries) -> None:
    got = [(t["date"], t["amount_paise"], t["direction"], t["balance_paise"]) for t in result["transactions"]]
    want = [(e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit", e.balance) for e in entries]
    assert got == want


@pytest.fixture(scope="module")
def story():
    return salaried_user()


@pytest.mark.parametrize("style", ["split", "signed", "drcr_column", "suffix"])
def test_clean_six_months_in_every_amount_style(story, style):
    result = parse(render(generic_layout(style), story.entries))
    assert_matches(result, story.entries)
    assert result["bank"] == "OTHER"
    assert result["period"] == {"from": "2026-06-05", "to": "2026-12-04"}
    assert result["months_covered"] == 6
    assert result["salary"] == {"amount_paise": story.salary_amount, "day_of_month": story.salary_day}
    assert {b["name"] for b in result["bills"]} == story.bill_names
    assert result["closing_balance_paise"] == story.entries[-1].balance
    assert result["warnings"] == []


def test_detected_bills_carry_amount_day_and_category(story):
    result = parse(render(generic_layout(), story.entries))
    bills = {b["name"]: (b["amount_paise"], b["day_of_month"], b["category"]) for b in result["bills"]}
    assert bills == {
        "Ramesh Kumar House": (2_200_000, 5, "rent"),
        "Bajaj Finance Ltd": (1_245_000, 7, "emis"),
        "Airtel": (99_900, 12, "bills"),
        "Netflix": (64_900, 18, "fun"),
    }
    keyed = {t["bill_key"] for t in result["transactions"]} - {None}
    assert keyed == {b["key"] for b in result["bills"]}


def test_non_spend_debits_are_flagged_and_left_out_of_the_pattern(story):
    result = parse(render(generic_layout(), story.entries))
    kinds = {t["kind"] for t in result["transactions"] if t["direction"] == "debit"}
    assert kinds == {"spend", "savings", "cash", "card_payment"}
    spend = sum(t["amount_paise"] for t in result["transactions"] if t["kind"] == "spend")
    assert sum(m["debit_paise"] for m in result["pattern"]["monthly_totals"]) == spend
    assert {c["category"] for c in result["pattern"]["average_by_category"]} <= {
        "food", "eating_out", "travel", "shopping", "bills", "rent", "emis", "fun", "other"}
    assert all(c["amount_paise"] % 50_000 == 0 for c in result["pattern"]["average_by_category"])


def test_salary_credits_are_marked(story):
    result = parse(render(generic_layout(), story.entries))
    marked = [t for t in result["transactions"] if t["is_salary"]]
    assert len(marked) == 6 and all("SALARY" in t["description_masked"] for t in marked)


def test_no_account_numbers_or_upi_handles_leave_unmasked(story):
    result = parse(render(generic_layout(wrap=18), story.entries))
    for t in result["transactions"]:
        text = re.sub(r"\b[A-Z]{4}0[A-Z0-9]{6}\b", "", t["description_masked"])  # IFSC is a public branch code
        assert not re.search(r"\d{5,}", text), text
        assert not re.search(r"[a-z0-9.]{2,}@", text.replace("XXXX", ""), re.IGNORECASE), text


def test_wrapped_descriptions_multi_page_without_repeated_header(story):
    layout = generic_layout(wrap=16, rows_per_page=25, header_every_page=False)
    result = parse(render(layout, story.entries))
    assert_matches(result, story.entries)
    swiggy = [t for t in result["transactions"] if "SWIGGY" in t["description_masked"].replace(" ", "")]
    assert swiggy and all(t["category"] == "eating_out" for t in swiggy)  # conflict-log 86


def test_newest_first_statements_are_put_in_date_order(story):
    result = parse(render(generic_layout(newest_first=True), story.entries))
    assert_matches(result, story.entries)
    assert result["warnings"] == []


def test_footer_text_is_not_glued_to_the_last_description(story):
    layout = generic_layout(footer_lines=["Total withdrawals and deposits as above", "End of statement"])
    result = parse(render(layout, story.entries))
    assert "Total" not in result["transactions"][-1]["description_masked"]


def test_two_months_is_too_short():
    short = salaried_user(start=date(2026, 10, 5), end=date(2026, 12, 4))
    with pytest.raises(ParseError) as err:
        parse(render(generic_layout(info_lines=["Period: 05/10/2026 to 04/12/2026"]), short.entries))
    assert err.value.code == "too_short" and err.value.status == 422
    assert err.value.message == "Upload at least 3 months."


def test_longer_than_six_months_keeps_the_latest_six():
    long = salaried_user(start=date(2026, 1, 5), end=date(2026, 12, 4))
    result = parse(render(generic_layout(info_lines=["Statement period: 05/01/2026 to 04/12/2026"]), long.entries))
    assert result["warnings"] == ["trimmed_to_6_months"]
    assert result["months_covered"] == 6
    assert result["period"] == {"from": "2026-06-05", "to": "2026-12-04"}
    assert result["transactions"][0]["date"] >= "2026-06-05"


def test_closing_balance_is_null_for_an_old_statement(story):
    result = parse(render(generic_layout(), story.entries), today=date(2026, 12, 20))
    assert result["closing_balance_paise"] is None


def test_salary_without_jitter():
    flat = salaried_user(salary_jitter=False)
    result = parse(render(generic_layout(), flat.entries))
    assert result["salary"] == {"amount_paise": 8_500_000, "day_of_month": 1}


def _text_pdf(lines: list[str]) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf)
    for i, text in enumerate(lines):
        c.drawString(40, 800 - 14 * i, text)
    c.save()
    return buf.getvalue()


def test_a_pdf_that_is_not_a_statement_is_unsupported():
    with pytest.raises(ParseError) as err:
        parse(_text_pdf(["Dear customer,", "Your fixed deposit has matured."]))
    assert err.value.code == "unsupported_layout"


def test_a_statement_with_no_rows_has_no_transactions():
    with pytest.raises(ParseError) as err:
        parse(render(generic_layout(), []))
    assert err.value.code == "no_transactions"


@pytest.mark.parametrize("seed", [0, 1, 2])
@pytest.mark.parametrize("style", ["split", "signed", "drcr_column", "suffix"])
@pytest.mark.parametrize("wrap", [34, 14])
def test_robust_across_stories_layouts_and_wrap_widths(seed, style, wrap):
    s = salaried_user(seed=seed)
    result = parse(render(generic_layout(style, wrap=wrap), s.entries))
    assert_matches(result, s.entries)
    assert result["salary"] == {"amount_paise": s.salary_amount, "day_of_month": 1}
    bills = sorted((b["amount_paise"], b["day_of_month"], b["category"]) for b in result["bills"])
    assert bills == [(64_900, 18, "fun"), (99_900, 12, "bills"), (1_245_000, 7, "emis"), (2_200_000, 5, "rent")]
    if wrap >= 34:  # a mid-word wrap can split a payee's name ("Ramesh Kum Ar"); the bill is still found
        assert {b["name"] for b in result["bills"]} == s.bill_names
    assert result["warnings"] == []


def test_signed_layout_reads_an_unsigned_first_row_as_a_credit(story):
    # Minus marks the debits and a credit has no sign. The first row has no earlier balance to compare
    # with, so the layout's convention decides it rather than dropping the row (found by build(103)).
    first_credit = next(i for i, e in enumerate(story.entries) if e.credit)
    entries = story.entries[first_credit:]
    result = parse(render(generic_layout("signed", info_lines=[]), entries))
    assert_matches(result, entries)
    assert result["warnings"] == []
