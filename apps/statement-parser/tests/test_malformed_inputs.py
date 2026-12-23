"""Fuzz-style tests: damaged PDFs fail with a documented error code, never a crash or a silent
partial result. Standard library only (random mutations from fixed seeds).

A damaged file that still parses must give every row, or carry a warning that tells the user to
check the rows (`balance_mismatch`, `rows_skipped`). PARSER_FUZZ_CASES raises the number of
mutations (default 150).

Known limit: at PARSER_FUZZ_CASES=600, cases 153 and 530 cut or overwrite the bytes of the last
pages' objects. qpdf rebuilds a consistent, shorter file and no later row shows the gap, so the
result is short with no warning. Only "the file needed repair" tells them apart, and most harmless
damage needs repair too; see the lane M status file (owner question) before rejecting those files.
"""

import os
import random
from datetime import date

import pytest

from app.errors import ERRORS, ParseError
from app.pipeline import parse_document
from tests.support.statements import build

TODAY = date(2026, 12, 6)
CASES = int(os.environ.get("PARSER_FUZZ_CASES", "150"))
BASE = build(3, bank="OTHER", months=4, password=False)
FLAGS = {"balance_mismatch", "rows_skipped"}


def mutate(pdf: bytes, rng: random.Random) -> bytes:
    data = bytearray(pdf)
    match rng.randrange(6):
        case 0:  # truncated download
            return bytes(data[: rng.randrange(len(data))])
        case 1:  # flipped bytes
            for _ in range(rng.randrange(1, 50)):
                data[rng.randrange(len(data))] = rng.randrange(256)
            return bytes(data)
        case 2:  # inserted garbage
            i = rng.randrange(len(data))
            return bytes(data[:i] + rng.randbytes(rng.randrange(1, 500)) + data[i:])
        case 3:  # a cut-out chunk
            i = rng.randrange(len(data))
            return bytes(data[:i] + data[i + rng.randrange(1, 5000) :])
        case 4:  # a broken cross-reference table
            return bytes(data).replace(b"xref", b"xreF", 1)
        case _:  # a repeated chunk
            i = rng.randrange(len(data))
            return bytes(data[:i] + data[i : i + 2000] * rng.randrange(2, 5) + data[i:])


def outcome(pdf: bytes) -> str:
    try:
        result = parse_document(pdf, None, TODAY)
    except ParseError as error:
        assert error.code in ERRORS
        return error.code
    complete = len(result["transactions"]) == len(BASE.entries)
    assert complete or FLAGS & set(result["warnings"]), "a silent partial result"
    return "parsed"


@pytest.mark.parametrize("case", range(CASES))
def test_a_damaged_pdf_fails_cleanly_or_is_complete(case):
    outcome(mutate(BASE.pdf, random.Random(case)))


@pytest.mark.parametrize(
    "pdf",
    [
        b"%PDF-1.7\n",
        b"%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF",
        b"%PDF-" + bytes(range(256)) * 10,
        BASE.pdf[: len(BASE.pdf) // 2],
        BASE.pdf.replace(b"/Contents", b"/Kontents"),
        BASE.pdf.replace(b"/Font", b"/Fnot"),
    ],
    ids=["header-only", "no-pages", "binary", "half", "no-contents", "no-fonts"],
)
def test_hand_made_broken_pdfs_fail_with_a_documented_code(pdf):
    assert outcome(pdf) in ERRORS
