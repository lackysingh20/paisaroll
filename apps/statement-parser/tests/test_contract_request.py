"""The request half of the contract with the api: the path, form fields, header and size limits that
`POST /v1/parse` reads. They are kept in `tests/fixtures/parse-request.json`; the api's test
(apps/api/test/unit/statement-parser-contract.test.ts) checks the request it really sends against
the same file, so a change on one side fails there or here. The response half is in test_contract.py
and test_contract_outputs.py.

Regenerate after a deliberate change: uv run python -m tests.test_contract_request
"""

import json
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import MAX_UPLOAD_BYTES
from app.main import _REQUEST_ID, app
from app.upload import FORM_OVERHEAD_BYTES
from tests.support.statements import build

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "parse-request.json"


def request_contract() -> dict:
    """What the published OpenAPI and the limits say a request is."""
    (path, operation), = ((p, ops["post"]) for p, ops in app.openapi()["paths"].items() if "post" in ops)
    (content_type, body), = operation["requestBody"]["content"].items()
    fields = body["schema"]["properties"]
    return {
        "method": "POST",
        "path": path,
        "contentType": content_type,
        "fields": {
            name: {"required": name in body["schema"]["required"], "format": field.get("format", "text")}
            for name, field in fields.items()
        },
        "requestId": {"header": "x-request-id", "pattern": _REQUEST_ID.pattern},
        "maxFileBytes": MAX_UPLOAD_BYTES,
        "maxRequestBytes": MAX_UPLOAD_BYTES + FORM_OVERHEAD_BYTES,
    }


def test_the_request_fixture_is_what_the_parser_reads():
    assert json.loads(FIXTURE.read_text()) == request_contract(), "request changed: update apps/api, then regenerate"


@pytest.fixture(scope="module")
def send():
    contract = json.loads(FIXTURE.read_text())
    client = TestClient(app)
    statement = build(11, bank="OTHER", months=3, password=True)

    def post(**fields):
        """A request built only from the fixture's names."""
        sent = {"file": statement.pdf, "password": statement.password, "today": "2026-12-06"} | fields
        names = {name for name in contract["fields"] if sent.get(name) is not None}
        return client.post(
            contract["path"],
            files={"file": ("statement.pdf", sent["file"], "application/pdf")} if "file" in names else {"other": b"x"},
            data={name: sent[name] for name in names - {"file"}},
            headers={contract["requestId"]["header"]: "req-12345678"},
        )

    return statement, post


def test_a_request_built_from_the_fixture_is_parsed(send):
    statement, post = send
    response = post()
    assert response.status_code == 200
    assert len(response.json()["transactions"]) == len(statement.entries)
    assert response.headers["x-request-id"] == "req-12345678"


def test_every_field_in_the_fixture_is_really_read(send):
    statement, post = send
    assert post(file=None).json()["code"] == "invalid_request"
    assert post(password=None).json()["code"] == "password_required"
    assert post(password="wrong").json()["code"] == "password_incorrect"
    ends = statement.entries[-1]
    on_the_day = post(today=ends.date.isoformat())
    a_month_on = post(today=(date.fromisoformat(on_the_day.json()["period"]["to"]) + timedelta(days=30)).isoformat())
    assert a_month_on.json()["closing_balance_paise"] is None
    recent = post(today=on_the_day.json()["period"]["to"])
    assert recent.json()["closing_balance_paise"] == ends.balance


if __name__ == "__main__":
    FIXTURE.write_text(json.dumps(request_contract(), indent=1) + "\n")
    print(f"wrote {FIXTURE}")
