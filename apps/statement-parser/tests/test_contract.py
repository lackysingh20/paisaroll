"""The parser's response schemas, as FastAPI publishes them, against the snapshot in packages/contracts.

packages/contracts mirrors /v1/parse in zod (src/internal/parser.ts), and its test compares that
mirror with the same snapshot. A change on either side fails one of the two tests until both agree.

Regenerate after a deliberate schema change: uv run python -m tests.test_contract
"""

import json
from pathlib import Path
from typing import get_args

from app.errors import ERRORS
from app.main import app
from app.schemas import ErrorCode

SNAPSHOT = Path(__file__).resolve().parents[3] / "packages/contracts/openapi/statement-parser.json"


def published() -> dict:
    return {"components": {"schemas": app.openapi()["components"]["schemas"]}}


def test_response_schemas_match_the_contracts_snapshot():
    assert SNAPSHOT.exists(), "run: uv run python -m tests.test_contract"
    assert json.loads(SNAPSHOT.read_text()) == published(), "schemas changed: update packages/contracts too"


def test_error_codes_are_one_closed_list():
    assert set(get_args(ErrorCode)) == set(ERRORS)
    schema = app.openapi()["components"]["schemas"]["ErrorBody"]["properties"]["code"]
    assert set(schema["enum"]) == set(ERRORS)


if __name__ == "__main__":
    SNAPSHOT.write_text(json.dumps(published(), indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {SNAPSHOT}")
