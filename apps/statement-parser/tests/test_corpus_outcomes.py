"""What each bank's statements come out as: read, read with a warning, or refused.

Undamaged, unusual and damaged statements, one of each per bank layout. The table is committed as
`tests/fixtures/corpus-outcomes.md`, next to `corpus-report.md`, which shows what the undamaged ones
read as. The test fails when the table is out of date. The damaged ones are the first six cases of
tests/test_text_layer_fuzz.py, parsed once for both.

Regenerate after a deliberate change: uv run python -m tests.test_corpus_outcomes
"""

from collections.abc import Callable
from pathlib import Path

from app.errors import ParseError
from app.pipeline import parse_document
from tests.support.statements import BANKS, Statement, build, rotated, scanned
from tests.test_text_layer_fuzz import DAMAGE, TODAY, outcome

REPORT = Path(__file__).resolve().parent / "fixtures" / "corpus-outcomes.md"

_INTRO = f"""# What each bank's statements come out as

One synthetic statement per bank layout and row (`tests/support/statements.py`), on {TODAY.isoformat()}. Written by `uv run python -m tests.test_corpus_outcomes`; don't edit it by hand.

- **read**: every rupee is right, with no warning.
- **warned**: read, with these warnings. "Right" means the totals are still right.
- **refused**: nothing is returned but this error code.
- **WRONG**: a wrong total with no warning. There must be none.

"""


def _whole(seed: int, bank: str, months: int = 3) -> Statement:
    return build(seed, bank=bank, months=months, password=False)


def _locked(seed: int, bank: str) -> Statement:
    return build(seed, bank=bank, months=3, password=True)


# Each gives the PDF and the password sent with it.
KINDS: dict[str, Callable[[int, str], tuple[bytes, str | None]]] = {
    "3 months": lambda n, bank: (_whole(n, bank).pdf, None),
    "6 months": lambda n, bank: (_whole(n, bank, 6).pdf, None),
    "2 months": lambda n, bank: (_whole(n, bank, 2).pdf, None),
    "8 months": lambda n, bank: (_whole(n, bank, 8).pdf, None),
    "password sent": lambda n, bank: ((s := _locked(n, bank)).pdf, s.password),
    "password missing": lambda n, bank: (_locked(n, bank).pdf, None),
    "wrong password": lambda n, bank: (_locked(n, bank).pdf, "wrong"),
    "one page scanned": lambda n, bank: (scanned(_whole(n, bank).pdf, {0}), None),
    "one page turned": lambda n, bank: (rotated(_whole(n, bank).pdf, 90, {0}), None),
}


def _cell(code: str | None, right: bool, warnings: frozenset[str] | set[str]) -> str:
    if code:
        return f"refused `{code}`"
    if not warnings:
        return "read" if right else "WRONG"
    return f"warned {', '.join(f'`{w}`' for w in sorted(warnings))}{', right' if right else ''}"


def _undamaged(kind: str, n: int, bank: str) -> str:
    pdf, password = KINDS[kind](n, bank)
    try:
        result = parse_document(pdf, password, TODAY)
    except ParseError as error:
        return _cell(error.code, False, frozenset())
    # A trimmed statement is right when every row in the 6 months kept is there.
    since = result["period"]["from"]
    months = {"6 months": 6, "8 months": 8}.get(kind, 3)
    entries = [e for e in build(n, bank=bank, months=months, password=password is not None).entries if e.date.isoformat() >= since]
    read = sum(t["amount_paise"] for t in result["transactions"])
    return _cell(None, read == sum(e.debit + e.credit for e in entries), set(result["warnings"]))


def report() -> str:
    head = "| Statement | " + " | ".join(BANKS) + " |\n|---|" + "---|" * len(BANKS) + "\n"
    kinds = [[k, *(_undamaged(k, n, bank) for n, bank in enumerate(BANKS))] for k in KINDS]
    # Fuzz case n is a statement of bank n.
    damaged = [[d.__name__.replace("_", " "), *(_cell(*outcome(d, n)) for n in range(len(BANKS)))] for d in DAMAGE]
    tables = [head + "".join("| " + " | ".join(row) + " |\n" for row in rows) for rows in (kinds, damaged)]
    return f"{_INTRO}## Undamaged\n\n{tables[0]}\n## Damaged text\n\n{tables[1]}"


def test_the_outcomes_are_current_and_none_is_silently_wrong():
    now = report()
    assert "| WRONG" not in now
    assert REPORT.read_text() == now, "run: uv run python -m tests.test_corpus_outcomes, and check the diff"


if __name__ == "__main__":
    REPORT.write_text(report())
    print(f"wrote {REPORT}")
