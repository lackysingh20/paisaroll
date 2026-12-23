"""Real parser outputs against the published contract, not just the schemas (test_contract.py).

Every generated statement's result must validate as the response model and come back from it
unchanged: no field missing, extra or of another type. One result is kept as a fixture,
`tests/fixtures/parse-result.json`, and the error table as `tests/fixtures/parse-errors.json`; the
api's unit test reads both with the zod mirror in
packages/contracts (apps/api/test/unit/statement-parser-contract.test.ts). These tests fail when a
fixture is out of date.

Regenerate after a deliberate change: uv run python -m tests.test_contract_outputs
"""

import json
from datetime import date
from pathlib import Path

import pytest

from app.errors import ERRORS
from app.pipeline import parse_document
from app.schemas import ParseResult
from tests.support.statements import build
from tests.test_synthetic_statements import SEEDS, parsed

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "parse-result.json"
ERRORS_FIXTURE = FIXTURE.parent / "parse-errors.json"  # every error code's status and message
FIXTURE_SEED = 11  # a 3-month OTHER statement; see fixture_result()


def published(result: dict) -> dict:
    """The result as FastAPI sends it: validated by the response model, then serialised."""
    return json.loads(ParseResult.model_validate(result).model_dump_json(by_alias=True))


@pytest.mark.parametrize("seed", SEEDS)
def test_every_output_is_exactly_the_published_shape(seed):
    _, result = parsed(seed)
    as_json = json.loads(json.dumps(result))  # dates were already ISO strings
    assert published(result) == as_json


def fixture_result() -> dict:
    statement = build(FIXTURE_SEED, bank="OTHER", months=3, password=False)
    return published(parse_document(statement.pdf, None, date(2026, 12, 6)))


def test_the_api_fixture_is_a_current_parser_output():
    assert FIXTURE.exists(), "run: uv run python -m tests.test_contract_outputs"
    assert json.loads(FIXTURE.read_text()) == fixture_result(), "parser output changed: regenerate the fixture"


def error_table() -> dict:
    return {code: {"status": status, "message": message} for code, (status, message) in ERRORS.items()}


def test_the_api_error_fixture_is_the_current_error_table():
    assert json.loads(ERRORS_FIXTURE.read_text()) == error_table(), "error codes changed: regenerate the fixture"


if __name__ == "__main__":
    FIXTURE.parent.mkdir(exist_ok=True)
    FIXTURE.write_text(json.dumps(fixture_result(), indent=1, ensure_ascii=False) + "\n")
    ERRORS_FIXTURE.write_text(json.dumps(error_table(), indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {FIXTURE} and {ERRORS_FIXTURE}")
