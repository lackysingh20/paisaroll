"""POST /v1/parse end to end, through the sandboxed parse process."""

import json
import logging
import tempfile
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from tests.support.banks import LAYOUTS
from tests.support.pdfgen import generic_layout, render
from tests.support.scenarios import salaried_user

client = TestClient(app)
STORY = salaried_user()
PDF = render(LAYOUTS["HDFC"], STORY.entries)
LOCKED = render(LAYOUTS["SBI"], STORY.entries, password="DOB01011995")


def post(pdf: bytes | None = PDF, **fields):
    files = {"file": ("statement.pdf", pdf, "application/pdf")} if pdf is not None else None
    return client.post("/v1/parse", files=files, data={"today": "2026-12-06", **fields})


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    body = response.json()
    assert body["code"] == code and body["message"]


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_parse_returns_the_contract():
    response = post()
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["bank"] == "HDFC"
    assert body["period"] == {"from": "2026-06-05", "to": "2026-12-04"}
    assert body["months_covered"] == 6
    assert body["salary"] == {"amount_paise": STORY.salary_amount, "day_of_month": 1}
    assert len(body["transactions"]) == len(STORY.entries)
    assert set(body["transactions"][0]) == {"date", "description_masked", "amount_paise", "direction",
                                            "balance_paise", "category", "kind", "is_salary", "bill_key"}
    assert set(body["pattern"]) == {"average_monthly_debit_paise", "monthly_totals", "average_by_category", "top_categories"}
    assert body["closing_balance_paise"] == STORY.entries[-1].balance
    assert body["warnings"] == []
    assert "score" not in response.text


def test_today_defaults_to_india_date():
    files = {"file": ("s.pdf", PDF, "application/pdf")}
    assert client.post("/v1/parse", files=files).status_code == 200


def test_password_protected_statement_with_the_right_password():
    response = post(LOCKED, password="DOB01011995")
    assert response.status_code == 200, response.text
    assert response.json()["bank"] == "SBI"


def test_password_required_and_incorrect():
    assert_error(post(LOCKED), 401, "password_required")
    response = post(LOCKED, password="wrong")
    assert_error(response, 401, "password_incorrect")
    assert response.json()["message"] == "That password didn't work."


def test_not_a_pdf_is_rejected_by_content_not_name():
    assert_error(post(b"PK\x03\x04 a zip renamed to .pdf"), 400, "not_pdf")
    assert_error(post(b""), 400, "not_pdf")


def test_broken_pdf_is_unreadable():
    assert_error(post(b"%PDF-1.7\n this is not really a pdf"), 400, "unreadable")


def test_too_large_is_checked_before_parsing():
    big = b"%PDF-1.7\n" + b"0" * (config.MAX_UPLOAD_BYTES + 1)
    assert_error(post(big), 413, "too_large")


def test_too_many_pages(monkeypatch):
    # The page check runs in the parse process, which reads config from the environment.
    monkeypatch.setenv("PARSER_MAX_PAGES", "2")
    assert_error(post(), 413, "too_large")


def test_too_short():
    short = salaried_user(start=date(2026, 10, 5), end=date(2026, 12, 4))
    pdf = render(generic_layout(info_lines=["Period: 05/10/2026 to 04/12/2026"]), short.entries)
    response = post(pdf)
    assert_error(response, 422, "too_short")
    assert response.json()["message"] == "Upload at least 3 months."


def test_no_transactions_and_unsupported_layout():
    assert_error(post(render(generic_layout(), [])), 422, "no_transactions")
    from tests.test_generic_parser import _text_pdf

    assert_error(post(_text_pdf(["Dear customer, your card is on its way."])), 422, "unsupported_layout")


def test_missing_file_or_bad_today_is_invalid_request():
    assert_error(post(None), 400, "invalid_request")
    assert_error(post(today="06/12/2026"), 400, "invalid_request")
    assert_error(client.post("/v1/parse", json={"file": "x"}), 400, "invalid_request")


def test_parse_timeout_kills_the_parse_process(monkeypatch):
    monkeypatch.setattr("app.sandbox.PARSE_TIMEOUT_SECONDS", 0)
    assert_error(post(), 400, "unreadable")


def test_upload_never_touches_disk(monkeypatch):
    def no_disk(*args, **kwargs):
        raise AssertionError("a temporary file was created")

    for name in ("TemporaryFile", "NamedTemporaryFile", "mkstemp", "mkdtemp"):
        monkeypatch.setattr(tempfile, name, no_disk)
    padded = PDF + b"\n%" + b"0" * (5 * 1024 * 1024)  # 5 MB: above Starlette's 1 MB spool threshold
    assert post(padded).status_code == 200


def test_logs_are_json_with_request_id_and_no_content(caplog):
    caplog.set_level(logging.INFO, logger="statement_parser")
    response = client.post(
        "/v1/parse",
        files={"file": ("my-hdfc-statement.pdf", LOCKED, "application/pdf")},
        data={"password": "DOB01011995", "today": "2026-12-06"},
        headers={"X-Request-Id": "req-12345678"},
    )
    assert response.headers["X-Request-Id"] == "req-12345678"
    records = [r for r in caplog.records if r.name == "statement_parser"]
    assert records and records[-1].fields["request_id"] == "req-12345678"
    from app.logs import JsonFormatter

    line = JsonFormatter().format(records[-1])
    assert json.loads(line)["status"] == 200
    for secret in ("DOB01011995", "my-hdfc-statement", "SWIGGY", "RAMESH", "8500000"):
        assert secret not in caplog.text and secret not in line


def test_openapi_documents_the_multipart_body_and_errors():
    spec = client.get("/openapi.json").json()["paths"]["/v1/parse"]["post"]
    body = spec["requestBody"]["content"]["multipart/form-data"]["schema"]
    assert set(body["properties"]) == {"file", "password", "today"} and body["required"] == ["file"]
    assert {"200", "400", "401", "413", "422"} <= set(spec["responses"])
