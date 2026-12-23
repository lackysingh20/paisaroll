"""Property tests on generated statements (tests/support/statements.py): every bank layout, with
random page breaks, wraps, amount styles, number and date formats, balances and passwords.

Standard library only. Each case is a seed, so a failure names the statement to replay:
`build(seed)`. PARSER_PROPERTY_SEEDS raises the number of seeds (default 40) for a longer run.
"""

import os
from datetime import date
from functools import cache
from io import BytesIO

import pikepdf
import pytest

from app.errors import ParseError
from app.mask import mask_description
from app.pipeline import parse_document
from tests.support.statements import BANKS, build, rotated, scanned

TODAY = date(2026, 12, 6)
SEEDS = range(int(os.environ.get("PARSER_PROPERTY_SEEDS", "40")))


@cache
def parsed(seed: int) -> tuple:
    statement = build(seed)
    return statement, parse_document(statement.pdf, statement.password, TODAY)


def rows(entries) -> list[tuple]:
    return [(e.date.isoformat(), e.debit or e.credit, "debit" if e.debit else "credit", e.balance) for e in entries]


def got(result: dict) -> list[tuple]:
    return [(t["date"], t["amount_paise"], t["direction"], t["balance_paise"]) for t in result["transactions"]]


def test_the_seeds_cover_every_bank_and_variant():
    statements = [parsed(seed)[0] for seed in SEEDS]
    assert {s.bank for s in statements} == set(BANKS)
    layouts = [s.layout for s in statements]
    assert {layout.grouping for layout in layouts} == {"indian", "western", "plain"}
    assert {layout.amount_style for layout in layouts} == {"split", "signed", "drcr_column", "suffix"}
    assert len({layout.date_format for layout in layouts}) >= 5
    for flag in ("newest_first", "header_every_page", "summary", "split_rows"):
        assert {getattr(layout, flag) for layout in layouts} == {True, False}, flag
    assert {layout.opening_balance is None for layout in layouts} == {True, False}
    assert any(s.password for s in statements) and any(not s.password for s in statements)
    assert any(min(e.balance for e in s.entries) < 0 for s in statements), "an overdrawn statement"
    assert any(max(e.debit or e.credit for e in s.entries) >= 10**9 for s in statements), "a crore-sized amount"
    assert any(s.layout.rows_per_page < len(s.entries) for s in statements), "a multi-page statement"


@pytest.mark.parametrize("seed", SEEDS)
def test_every_row_is_read_once_across_pages(seed):
    statement, result = parsed(seed)
    assert result["bank"] == statement.bank
    assert got(result) == rows(statement.entries), f"replay with build({seed})"


@pytest.mark.parametrize("seed", SEEDS)
def test_totals_reconcile_with_the_balances(seed):
    statement, result = parsed(seed)
    assert "balance_mismatch" not in result["warnings"] and "rows_skipped" not in result["warnings"]
    txns = result["transactions"]
    signed = [t["amount_paise"] * (1 if t["direction"] == "credit" else -1) for t in txns]
    for previous, t, amount in zip(txns, txns[1:], signed[1:]):
        assert previous["balance_paise"] + amount == t["balance_paise"]
    opening = txns[0]["balance_paise"] - signed[0]
    assert opening == statement.opening_balance
    assert opening + sum(signed) == txns[-1]["balance_paise"] == statement.entries[-1].balance


def _paise_values(node, path=""):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from _paise_values(value, f"{path}.{key}")
            if key.endswith("_paise") or key == "debit_paise":
                yield f"{path}.{key}", value
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from _paise_values(value, f"{path}[{i}]")


@pytest.mark.parametrize("seed", SEEDS)
def test_every_amount_is_integer_paise(seed):
    _, result = parsed(seed)
    values = list(_paise_values(result))
    assert values
    for path, value in values:
        assert value is None or (type(value) is int), f"{path} = {value!r}"
    for t in result["transactions"]:
        assert t["amount_paise"] > 0


@pytest.mark.parametrize("seed", [s for s in SEEDS if build(s).password][:4])
def test_password_variants(seed):
    statement = build(seed)
    with pytest.raises(ParseError) as missing:
        parse_document(statement.pdf, None, TODAY)
    assert missing.value.code == "password_required"
    with pytest.raises(ParseError) as wrong:
        parse_document(statement.pdf, statement.password + "x", TODAY)
    assert wrong.value.code == "password_incorrect"


@pytest.mark.parametrize("r", [3, 4, 6])  # RC4-128, AES-128, AES-256
def test_every_encryption_kind_opens_with_its_password(r):
    statement = next(s for s in (build(seed, password=True) for seed in range(100)) if s.encryption_r == r)
    result = parse_document(statement.pdf, statement.password, TODAY)
    assert got(result) == rows(statement.entries)


def page_count(pdf: bytes) -> int:
    with pikepdf.open(BytesIO(pdf)) as doc:
        return len(doc.pages)


def _fails_with(pdf: bytes, code: str) -> None:
    with pytest.raises(ParseError) as error:
        parse_document(pdf, None, TODAY)
    assert error.value.code == code


@pytest.fixture(scope="module")
def statement():
    return build(1, bank="HDFC", months=6, password=False)


@pytest.mark.parametrize("angle", [90, 180, 270])
def test_a_rotated_statement_is_an_unsupported_layout(statement, angle):
    _fails_with(rotated(statement.pdf, angle), "unsupported_layout")


@pytest.mark.parametrize("page", [0, 1, "last"])
def test_one_rotated_page_fails_rather_than_giving_part_of_the_statement(statement, page):
    index = page_count(statement.pdf) - 1 if page == "last" else page
    _fails_with(rotated(statement.pdf, 90, {index}), "unsupported_layout")


def test_a_scanned_statement_is_an_unsupported_layout(statement):
    _fails_with(scanned(statement.pdf), "unsupported_layout")


@pytest.mark.parametrize("page", [0, 1, "last"])
def test_one_scanned_page_fails_rather_than_giving_part_of_the_statement(statement, page):
    index = page_count(statement.pdf) - 1 if page == "last" else page
    _fails_with(scanned(statement.pdf, {index}), "unsupported_layout")


@pytest.mark.parametrize("seed", SEEDS)
def test_narrations_survive_wrapping_and_page_breaks(seed):
    # Spaces are left out: a wrap inside a word is rejoined with a space (app/extract.py join_wrapped).
    statement, result = parsed(seed)
    want = [mask_description(e.description).replace(" ", "") for e in statement.entries]
    got = [t["description_masked"].replace(" ", "") for t in result["transactions"]]
    assert got == want, f"replay with build({seed})"
