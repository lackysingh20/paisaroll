"""Today's category for every line of the synthetic narration corpus, frozen in
`tests/fixtures/category-snapshot.json`. A change to the dictionary, the merchant list or the rules
fails here with exactly the lines that moved, so the change can be read line by line.

A deliberate change: check the list in the failure, then regenerate the file and commit both:
uv run python -m tests.test_category_snapshot
"""

import json
from pathlib import Path

from app.categorise import Categoriser
from tests.support.bank_narrations import LINES
from tests.support.narrations import AMBIGUOUS, CORPUS, DICTIONARY_GAPS, PAYMENT_GATEWAY_PG

SNAPSHOT = Path(__file__).resolve().parent / "fixtures" / "category-snapshot.json"


def corpus() -> list[tuple[str, str]]:
    """(direction, narration) of every corpus line, once each, in the corpus's own order."""
    lines = [
        *((c.direction, c.description) for c in (*CORPUS, *DICTIONARY_GAPS)),
        *(("debit", description) for description, _ in PAYMENT_GATEWAY_PG),
        *(("debit", a.description) for a in AMBIGUOUS),
        *((line.direction, line.description) for line in LINES),
    ]
    return list(dict.fromkeys(lines))


def answer(cat: Categoriser, direction: str, description: str) -> str:
    """The category of a spend; "(kind)" for a non-spend debit; "(credit)" for a credit."""
    result = cat.classify(description, direction)
    return result.category or f"({result.kind or 'credit'})"


def current(cat: Categoriser) -> dict[str, str]:
    return {f"{direction}: {text}": answer(cat, direction, text) for direction, text in corpus()}


def moved(before: dict[str, str], after: dict[str, str]) -> list[str]:
    """One readable line for each narration whose answer changed, or that was added or removed."""
    keys = list(dict.fromkeys([*before, *after]))
    return [
        f"{key}: {before.get(key, 'not in the snapshot')} -> {after.get(key, 'not in the corpus')}"
        for key in keys
        if before.get(key) != after.get(key)
    ]


def test_no_corpus_line_changed_category():
    snapshot = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    changes = moved(snapshot, current(Categoriser.from_default_dictionary()))
    assert not changes, "lines that moved:\n" + "\n".join(changes)


def test_a_dictionary_change_names_exactly_the_lines_that_moved():
    path = Path(__file__).resolve().parents[3] / "data" / "categories" / "v1" / "categories.json"
    dictionary = json.loads(path.read_text(encoding="utf-8"))
    before = current(Categoriser(dictionary))
    for category in dictionary["categories"]:
        category["keywords"] = [word for word in category["keywords"] if word != "coffee"]
    assert moved(before, current(Categoriser(dictionary))) == [
        "debit: UPI/DR/412345678901/BLUE TOKAI/bluetokai@ybl/coffee: food -> other",
        "debit: UPI/BREW HOUSE/412345678901/coffee: food -> other",
    ]


if __name__ == "__main__":
    SNAPSHOT.write_text(
        json.dumps(current(Categoriser.from_default_dictionary()), indent=1, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {SNAPSHOT}")
