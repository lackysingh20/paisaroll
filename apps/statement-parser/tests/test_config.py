"""Parser limits: PROPOSED defaults (50 pages, 20 s, 1 GiB), each overridable by env (statement-parser.md)."""

import json
import os
import subprocess
import sys
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[1]
NAMES = ("MAX_UPLOAD_BYTES", "MAX_PAGES", "PARSE_TIMEOUT_SECONDS", "MAX_MEMORY_BYTES")


def limits(**env: str) -> dict:
    # A fresh interpreter: the limits are read once, at import.
    code = f"import json, app.config as c; print(json.dumps({{n: getattr(c, n) for n in {NAMES!r}}}))"
    clean = {k: v for k, v in os.environ.items() if not k.startswith("PARSER_")}
    out = subprocess.run([sys.executable, "-c", code], cwd=APP_ROOT, env={**clean, **env},
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def test_defaults_are_the_proposed_limits():
    assert limits() == {
        "MAX_UPLOAD_BYTES": 10 * 1024 * 1024,
        "MAX_PAGES": 50,
        "PARSE_TIMEOUT_SECONDS": 20,
        "MAX_MEMORY_BYTES": 1024 * 1024 * 1024,
    }


def test_each_limit_comes_from_its_env_var():
    assert limits(
        PARSER_MAX_UPLOAD_BYTES="1048576",
        PARSER_MAX_PAGES="80",
        PARSER_TIMEOUT_SECONDS="25",
        PARSER_MAX_MEMORY_BYTES="536870912",
    ) == {
        "MAX_UPLOAD_BYTES": 1048576,
        "MAX_PAGES": 80,
        "PARSE_TIMEOUT_SECONDS": 25,
        "MAX_MEMORY_BYTES": 536870912,
    }
