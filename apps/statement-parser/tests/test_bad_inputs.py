"""Bad input never crashes the parser: each kind of bad file gives its documented error code
(docs/engineering/statement-parser.md, "Errors") through the real endpoint, never a 500.

The api passes the 422 codes on as `statement_<code>`. All files are synthetic."""

from io import BytesIO

import pikepdf
import pytest
from fastapi.testclient import TestClient

from app.config import MAX_UPLOAD_BYTES
from app.errors import ERRORS
from app.main import app
from tests.support.pdfgen import generic_layout, render
from tests.support.statements import build, scanned

# The TestClient re-raises an exception the app didn't handle; here it must come back as a response.
client = TestClient(app, raise_server_exceptions=False)
STATEMENT = build(1, bank="HDFC", months=6, password=False).pdf
LOCKED = build(5, bank="KOTAK", months=4, password=True).pdf


def _no_pages() -> bytes:
    out = BytesIO()
    with pikepdf.new() as doc:
        doc.save(out)
    return out.getvalue()


def _blank_page() -> bytes:
    out = BytesIO()
    with pikepdf.new() as doc:
        doc.add_blank_page()
        doc.save(out)
    return out.getvalue()


def _odd_rotation() -> bytes:
    out = BytesIO()
    with pikepdf.open(BytesIO(STATEMENT)) as doc:
        doc.pages[0].obj.Rotate = pikepdf.Name.Sideways  # not a number
        doc.save(out)
    return out.getvalue()


def _cut_statement(kept: float) -> bytes:
    return STATEMENT[: int(len(STATEMENT) * kept)]


CASES = {
    "empty file": (b"", "not_pdf"),
    "one byte": (b"%", "not_pdf"),
    "text renamed .pdf": (b"Date,Narration,Amount\n01/06/2026,UPI,240.00\n", "not_pdf"),
    "image renamed .pdf": (b"\x89PNG\r\n\x1a\n" + bytes(2000), "not_pdf"),
    "zip renamed .pdf": (b"PK\x03\x04" + bytes(2000), "not_pdf"),
    "%PDF- after the first 1024 bytes": (b" " * 1024 + STATEMENT, "not_pdf"),
    "header only": (b"%PDF-1.7", "unreadable"),
    "cut at a tenth": (_cut_statement(0.1), "unreadable"),
    "cut at half": (_cut_statement(0.5), "unreadable"),
    "password-protected": (LOCKED, "password_required"),
    "no pages": (_no_pages(), "unreadable"),
    "a blank page": (_blank_page(), "unreadable"),
    "a page turned by a non-number": (_odd_rotation(), "unreadable"),
    "images only": (scanned(STATEMENT), "unsupported_layout"),
    "a statement table with no rows": (render(generic_layout(), []), "no_transactions"),
    "over the size limit": (b"%PDF-1.7\n" + b"0" * MAX_UPLOAD_BYTES, "too_large"),
}


def post(pdf: bytes, name: str = "statement.pdf", **fields):
    files = {"file": (name, pdf, "application/pdf")}
    return client.post("/v1/parse", files=files, data={"today": "2026-12-06", **fields})


def assert_error(response, code: str) -> None:
    status, message = ERRORS[code]
    assert (response.status_code, response.json()) == (status, {"code": code, "message": message})


@pytest.mark.parametrize("case", CASES)
def test_a_bad_file_gives_its_documented_code(case):
    pdf, code = CASES[case]
    assert_error(post(pdf), code)


@pytest.mark.parametrize("password", ["", "wrong", "पासवर्ड", "x" * 5000])
def test_any_wrong_password_is_a_password_error(password):
    assert_error(post(LOCKED, password=password), "password_incorrect" if password else "password_required")


@pytest.mark.parametrize(
    "content_type, body",
    [
        ("", b"x"),
        ("application/pdf", STATEMENT[:100]),
        ("multipart/form-data", b"x"),
        ("multipart/form-data; boundary=abc", b""),
        ("multipart/form-data; boundary=abc", b"not multipart at all"),
        ("multipart/form-data; boundary=" + "a" * 257, b"x"),  # python-multipart refuses it on creation
    ],
    ids=["no-type", "bare-pdf", "no-boundary", "empty-body", "not-multipart", "long-boundary"],
)
def test_a_request_that_is_not_a_form_is_invalid(content_type, body):
    response = client.post("/v1/parse", content=body, headers={"content-type": content_type})
    assert_error(response, "invalid_request")
