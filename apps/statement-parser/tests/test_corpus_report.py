"""One table of what the parser reads from a fixed set of synthetic statements: three per bank layout.

It is committed as `tests/fixtures/corpus-report.md`, and the test below fails when it is out of date,
so a change to the parser shows its effect as a diff of the table.

Regenerate after a deliberate change: uv run python -m tests.test_corpus_report
"""

from collections import Counter
from datetime import date
from pathlib import Path
from typing import get_args

from app.pipeline import parse_document
from app.schemas import Category
from tests.support.statements import BANKS, build

REPORT = Path(__file__).resolve().parent / "fixtures" / "corpus-report.md"
TODAY = date(2026, 12, 6)
PER_BANK = 3

_INTRO = f"""# Regression corpus

What the parser reads from {PER_BANK} synthetic statements per bank layout (`tests/support/statements.py`, `build(seed, bank)`), on {TODAY.isoformat()}. Written by `uv run python -m tests.test_corpus_report`; don't edit it by hand.

**Rows** are read / printed. **Not spend** counts the money moved that is never a spend: savings, card payments, cash and own transfers. **Categories** count spends only.

"""


def report() -> str:
    # Every category of the contract, so a new one gets a column of its own.
    ids = get_args(Category)
    head = ["Bank", "Seed", "Months", "Rows", "Warnings", "Salary", "Bills", "Not spend", *ids]
    lines = [head, ["---", *["--:"] * 3, "---", *["--:"] * (len(head) - 5)]]
    totals: Counter = Counter()
    for b, bank in enumerate(BANKS):
        for n in range(PER_BANK):
            seed = 100 * b + n
            statement = build(seed, bank=bank)
            result = parse_document(statement.pdf, statement.password, TODAY)
            transactions = result["transactions"]
            count = Counter(t["category"] for t in transactions if t["kind"] == "spend")
            count["read"], count["printed"] = len(transactions), len(statement.entries)
            count["bills_found"] = len(result["bills"])
            count["not_spend"] = sum(t["kind"] not in (None, "spend") for t in transactions)
            totals += count
            salary = result["salary"]
            lines.append([
                bank, seed, result["months_covered"], f"{count['read']} / {count['printed']}",
                ", ".join(f"`{w}`" for w in result["warnings"]) or "none",
                f"day {salary['day_of_month']}" if salary else "none",
                count["bills_found"], count["not_spend"], *(count[c] for c in ids),
            ])
    lines.append([
        "**All**", "", "", f"{totals['read']} / {totals['printed']}", "", "",
        totals["bills_found"], totals["not_spend"], *(totals[c] for c in ids),
    ])
    return _INTRO + "\n".join("| " + " | ".join(map(str, line)) + " |" for line in lines) + "\n"


def test_the_corpus_report_is_current():
    assert REPORT.read_text() == report(), "run: uv run python -m tests.test_corpus_report, and check the diff"


if __name__ == "__main__":
    REPORT.write_text(report())
    print(f"wrote {REPORT}")
